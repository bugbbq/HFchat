// RTTY, QPSK and MT63. The first two are HFchat's own code; MT63 is Pawel Jalocha's, from fldigi.
#pragma once
#include "tones.h"
#include "mt63/dsp.h"
#include "mt63/mt63base.h"

// RTTY: two tones, the higher one being "mark", and five bits to a letter in capitals. Each letter starts with a space bit and
// ends with at least one mark bit. The receiver weighs every way of cutting the last seconds into letters and idle time, and
// takes the best, so it holds on to the rhythm through noise and fades.
class RttyModem : public Modem {
  using C = std::complex<double>;
  static constexpr int kSteps = 16, kRing = 1024;                    // moments per bit, and how many are kept
  static constexpr double kPull = 40;                                // looks for the signal this many Hz either side
  const double bit, shift, centre; double freq, nco = 0; const int dec; const double fs; std::vector<double> lp; std::vector<C> line; size_t at = 0; int count = 0;
  C turn = 1; std::vector<C> sums; long samples = 0, step = 0;        // running sums of each tone
  double level[2] = {0, 0}, floor_ = 0; std::vector<double> lean; std::vector<double> total;                 // lean: above 0 for mark
  struct Way { double score = -1e18; bool letter = false; }; std::vector<Way> ways; long done = 0; bool figures = false, wasSpace = false;
  std::vector<C> recent; size_t recentAt = 0; std::vector<double> spectrum; int looks = 0;
  Gate gate; double proof = 0;
  static constexpr const char* kLetters = "\0E\nA SIU\rDRJNFCKTZLWHYPQOBG\0MXV\0";
  static constexpr const char* kFigures = "\0" "3\n- \a87\r$4',!:(5\")2#6019?&\0./;\0";
  double sum(long a, long b) const { return total[size_t(b % kRing)] - total[size_t(a % kRing)]; }
  void say(int code, bool weak) {
    if (code == 31) { figures = false; return; } if (code == 27) { figures = true; return; }
    char c = (figures ? kFigures : kLetters)[code]; if (code == 4) figures = false;      // a space also returns to letters
    if (!c || c == '\a' || c == '\r') return;
    proof = std::clamp(proof + (gate.now() < gate.need ? -.5 : isalnum(c) || strchr(" .,?/-\n", c) ? .1 : -.4), 0.0, 3.0);
    gate.letter(std::string(1, c), weak, !(isalnum(c) || strchr(" .,?/-\n", c)));
  }
  /** Settles which letters were sent, up to a few letters ago. */
  void settle() {
    const int one = kSteps, whole = 7 * kSteps; long now = step - 1; if (now < whole * 5) return;
    std::vector<long> begins; long t = now; while (t > done && t > now - kRing + whole + 4) { if (ways[size_t(t % kRing)].letter) { begins.push_back(t - whole); t -= whole; } else t--; }
    for (size_t i = begins.size(); i-- > 0;) {
      long a = begins[i]; if (a < done || a > now - whole * 4) continue;
      int code = 0; double least = 1e9, fit = -sum(a, a + one) + sum(a + 6 * one, a + 7 * one); for (int b = 0; b < 5; b++) { double s = sum(a + (b + 1) * one, a + (b + 2) * one); code |= (s > 0) << b; least = std::min(least, std::fabs(s)); fit += std::fabs(s); }
      gate.unit(fit / whole, 1); say(code, least < .35 * one); done = a + whole;
    }
    // While no letters come, a steady mark counts as neither good nor bad, and noise as bad.
    if (now - done > whole * 5) { gate.unit(0, .4); done = now - whole * 4; }
  }
  void moment() {
    const double len = bit * fs, end = step * len / kSteps + len; const size_t keep = sums.size() / 2;
    auto near = [&](double x, int k) { long i = long(x); double u = x - i; return sums[size_t(i % long(keep)) * 2 + k] * (1 - u) + sums[size_t((i + 1) % long(keep)) * 2 + k] * u; };
    double p[2]; for (int k = 0; k < 2; k++) p[k] = std::abs(near(end, k) - near(end - len, k)) / len;
    // Each tone fades by itself, so each is judged against its own recent strength.
    for (int k = 0; k < 2; k++) level[k] += (p[k] - level[k]) * (p[k] > level[k] ? .1 : .004); double low = std::min(p[0], p[1]); floor_ += (low - floor_) * (low < floor_ ? .05 : .01);
    double m = std::max(level[0] - floor_, 1e-12), s = std::max(level[1] - floor_, 1e-12), a = std::clamp(p[0] - floor_, 0.0, m), b = std::clamp(p[1] - floor_, 0.0, s);
    double v = (a * m - b * s - .5 * (m * m - s * s)) / (.5 * (m * m + s * s) + .3 * floor_ * floor_ + 1e-30); v = std::clamp(v, -1.0, 1.0);
    // The strength over a whole bit was measured; its middle is what counts, so one moment stands for a sixteenth of a bit there.
    const long i = step; lean[size_t(i % kRing)] = v; total[size_t((i + 1) % kRing)] = total[size_t(i % kRing)] + v; step++;
    const int one = kSteps, whole = 7 * kSteps; Way w; const long n = step; w.score = ways[size_t((n - 1) % kRing)].score + v - .12;
    if (n >= whole) { long f = n - whole; double x = ways[size_t(f % kRing)].score - sum(f, f + one) + sum(f + 6 * one, n); for (int b = 1; b < 6; b++) x += std::fabs(sum(f + b * one, f + (b + 1) * one)); if (x > w.score) w = {x, true}; }
    ways[size_t(n % kRing)] = w; if (n % (kSteps * 2) == 0) { for (Way& x : ways) x.score -= w.score; settle(); }
  }
  // Finds two equal tones the right distance apart near the chosen place.
  void look(C z) {
    recent[recentAt++] = z; if (recentAt < recent.size()) return; recentAt = 0; const int n = int(recent.size()), reach = int(kPull / 2); std::vector<double> now;
    for (int k = -reach; k <= reach; k++) { double p[2]; for (int s = 0; s < 2; s++) { double f = centre + k * 2 + (s ? -shift : shift) / 2; C sum = 0, w = 1, st = std::polar(1.0, -kTwoPi * (f - centre) / fs); for (int i = 0; i < n; i++) { sum += recent[size_t(i)] * w * (.5 - .5 * std::cos(kTwoPi * i / n)); w *= st; } p[s] = std::norm(sum); } now.push_back(std::sqrt(p[0] * p[1])); now.back() += .3 * std::min(p[0], p[1]); }
    if (spectrum.empty()) spectrum = now; else for (size_t i = 0; i < now.size(); i++) spectrum[i] += (now[i] - spectrum[i]) * .12;
    if (++looks < 6) return;
    std::vector<double> soft(spectrum.size()); const int w = std::max(2, int(.35 / bit / 2)); double top = 0, mean = 0; size_t best = 0;
    for (int i = 0; i < int(soft.size()); i++) { double s = 0, c = 0; for (int j = -w; j <= w; j++) if (i + j >= 0 && i + j < int(soft.size())) { s += spectrum[size_t(i + j)]; c++; } soft[size_t(i)] = s / c; mean += soft[size_t(i)] / soft.size(); if (soft[size_t(i)] > top) { top = soft[size_t(i)]; best = size_t(i); } }
    if (top < 1.6 * mean) return; double s = 0, c = 0; for (int j = -w; j <= w; j++) { int i = int(best) + j; if (i >= 0 && i < int(soft.size())) { s += spectrum[size_t(i)]; c += spectrum[size_t(i)] * i; } }
    double f = centre + (c / s - reach) * 2; if (std::fabs(f - freq) > 25 || std::fabs(f - freq) > 2) freq += std::fabs(f - freq) > 12 ? f - freq : (f - freq) * .3;
  }
 public:
  RttyModem(double baud, double shift_, double centre_) : bit(1 / baud), shift(shift_), centre(centre_), freq(centre_), dec(8), fs(kRate / dec), sums(size_t(2 * (int(bit * fs * 1.2) + 8))), lean(kRing), total(kRing + 0), ways(kRing), recent(256), gate(6, 1) {
    const int n = 65; double all = 0; for (int i = 0; i < n; i++) { double u = i - n / 2, x = kTwoPi * 300 / kRate * u; lp.push_back((u ? std::sin(x) / x : 1) * (.54 + .46 * std::cos(kTwoPi * u / n))); all += lp.back(); } for (double& v : lp) v /= all;
    line.resize(lp.size()); for (Way& w : ways) w.score = 0; setSquelch(.4);
  }
#ifndef RX_ONLY
  std::vector<double> modulate(const std::string& text, std::vector<int>* starts = nullptr) override {
    std::vector<std::pair<int, double>> bits; double t = 0; bool fig = false; auto put = [&](int b, double n) { bits.push_back({b, t += n * bit}); };
    auto code = [&](int c) { put(0, 1); for (int i = 0; i < 5; i++) put(c >> i & 1, 1); put(1, 1.5); };
    put(1, 4); for (int i = 0; i < 6; i++) code(31);
    for (char raw : text) {
      if (starts) starts->push_back(int(std::lround(t * kRate))); char c = char(toupper(raw)); if (c == '\n') { code(8); code(2); fig = false; continue; } if (c == ' ') { code(4); fig = false; continue; }
      int l = -1, f = -1; for (int i = 0; i < 32; i++) { if (kLetters[i] == c) l = i; if (kFigures[i] == c) f = i; } if (l < 0 && f < 0) f = 25;   // a question mark for what RTTY can't say
      if ((l < 0) != fig) { fig = !fig; code(fig ? 27 : 31); } code(fig ? f : l);
    }
    code(31); put(1, 3);
    std::vector<double> x; double phase = 0, f = centre + shift / 2; size_t i = 0; const double glide = 1 - std::exp(-1 / (.0008 * kRate));       // tones change smoothly, within a millisecond or so
    for (long n = 0; n < std::lround(t * kRate); n++) { while (i + 1 < bits.size() && n >= bits[i].second * kRate) i++; f += (centre + (bits[i].first ? shift : -shift) / 2 - f) * glide; x.push_back(std::cos(phase)); phase = std::fmod(phase + kTwoPi * f / kRate, kTwoPi); }
    return x;
  }
#endif
  std::string feed(const double* x, size_t n) override {
    std::string out; doubts.clear(); const long keep = long(sums.size() / 2);
    for (size_t i = 0; i < n; i++) {
      line[at] = x[i] * std::polar(1.0, -nco); nco = std::fmod(nco + kTwoPi * centre / kRate, kTwoPi); at = (at + 1) % line.size(); if (++count < dec) continue; count = 0;
      C z = 0; size_t k = at; for (double c : lp) { z += c * line[k]; if (++k == line.size()) k = 0; } look(z);
      // The two tones are taken off by turning: one turn for the tuning error, and half the shift either way.
      const C* old = &sums[size_t(samples % keep) * 2]; samples++; C* now = &sums[size_t(samples % keep) * 2]; phase = std::fmod(phase + kTwoPi * (freq - centre) / fs, kTwoPi); half = std::fmod(half + kTwoPi * shift / 2 / fs, kTwoPi);
      now[0] = old[0] + z * std::polar(1.0, -phase - half); now[1] = old[1] + z * std::polar(1.0, -phase + half);
      while (step * bit * fs / kSteps + bit * fs + 1 <= samples) moment();
      gate.take(out, doubts);
    }
    return out;
  }
  std::string flush() override { std::string out, seen; std::vector<double> none(800); for (int i = 0; i < 50; i++) { out += feed(none.data(), none.size()); seen += doubts; } doubts = seen; return out; }
  double steady() const override { return std::clamp(.2 + .7 * (gate.now() - .46) / .5, 0.0, 1.0); }
  bool active() const override { return steady() > .4; }
  void setSquelch(double x) override { gate.need = .46 + .5 * (x - .2) / .7; }
  double tuned() const override { return freq; }
  double sure() const override { return active() ? proof : 0; }
 private:
  double phase = 0, half = 0;
};

// QPSK: like PSK, with four steps of phase in place of two. The extra ones carry a code that mends errors.
class QpskModem : public Modem {
  using C = std::complex<double>; static constexpr int kSteps = 16; const int symlen, dec; const double centre; double freq, nco = 0; std::vector<double> lp, mf; std::vector<C> d1, d2; size_t p1 = 0, p2 = 0; int count = 0;
  double sync[kSteps] = {}, clk = 0; C prev{1, 0}, drift = 0, lag = 0, last = 0; double power = 0, quality = 0; std::vector<Viterbi::Bit> got;
  // A tuning error of a quarter of the signal's speed only turns every step by 90 degrees, which looks just as steady. So all
  // four ways to turn it are read; the code shows which one is right, and the tuning is put right to match.
  struct Line { Viterbi vit{kShort}; unsigned shreg = 0; Gate gate{96, 8}; double proof = 0, sense = 0; int run = 0; }; Line lines[4]; int turned = 0, best = 0, stay = 0;
  std::vector<C> fourth; size_t fourths = 0;
  static C fir(const std::vector<double>& h, std::vector<C>& d, size_t& p, C in, bool want) { d[p] = in; p = (p + 1) % d.size(); if (!want) return 0; C s = 0; size_t k = p; for (double c : h) { s += c * d[k]; if (++k == d.size()) k = 0; } return s; }
  void symbol(C z) {
    C d = z * std::conj(prev); prev = z; double m = std::abs(d); power += (m - power) / 24; if (m > 1e-30) { C u = d / m; u *= u; u *= u; drift += (u - drift) / 48.0; } quality = std::abs(drift);
    // The fourth power takes away the data and leaves four times the tuning error.
    if (quality > .25) { double step = std::arg(drift) / 4 / 16; freq += step * kRate / (kTwoPi * symlen); drift *= std::polar(1.0, -4 * step); }
    if (std::fabs(freq - centre) > 20) { freq = centre; drift = 0; }
    // The middle of the signal's power shows at once when the tuning is off by a whole quarter.
    double quarter = kRate / symlen / 4.0, off = std::arg(lag) * kRate / dec / kTwoPi; if (quality > .45 && std::fabs(off) > .65 * quarter) turn(off > 0 ? 1 : -1);
    // Phase steps of 0, 90, 180 and 270 degrees carry the code's two bits as 2, 3, 0 and 1.
    d /= power + 1e-30; auto like = [&](int s) { C want = std::polar(1.0, kTwoPi / 4 * s); return (d * std::conj(want)).real(); };
    double of[4]; for (int code = 0; code < 4; code++) of[code] = like(code + 2);
    for (int j = 0; j < 4; j++) read(lines[j], of, (j + turned) & 3);
    // Turned by 180 degrees, every bit is the other way round and the code fits as well; only what it says tells those two apart.
    // Letters wait in line until what follows them is known, so a good line stays the chosen one until they are out.
    if (stay > 0) stay--; if (lines[best].gate.now() > gateOpen && lines[best].sense > 2) stay = 190;
    auto fits = [&](int j) { return lines[j].gate.lately(32); }; int top = best; for (int j = 0; j < 4; j++) if (fits(j) > fits(top) + .02) top = j;
    if (fits(top) < kLow + .02 || stay > 0 && stay < 190) return;                                                      // nothing clear enough to choose by
    if (fits(top ^ 2) > fits(top) - .02 && lines[top ^ 2].sense > lines[top].sense + (top == best ? .5 : 0)) top ^= 2; best = top;
    if (int by = (best + turned) & 3; by && lines[best].gate.now() > gateOpen && std::fabs(off) > .35 * quarter) turn(off > 0 ? 4 - by : -by);
  }
  /** Retunes by some quarters of the signal's speed; what is being read stays the same. */
  void turn(int by) { double hz = by * kRate / symlen / 4.0; freq += hz; turned = (turned + 8 + by) & 3; lag *= std::polar(1.0, -kTwoPi * hz * dec / kRate); }
  void read(Line& l, const double* of, int by) {
    double at[4]; for (int code = 0; code < 4; code++) at[code] = of[(code + 4 - by) & 3]; Gate& gate = l.gate; double& proof = l.proof;
    float lo = float(std::max(at[1], at[3]) - std::max(at[0], at[2])), hi = float(std::max(at[2], at[3]) - std::max(at[0], at[1]));
    got.clear(); l.vit.feed(lo, hi, got);
    for (auto& g : got) {
      gate.unit(g.match, g.whole);
      // An idle signal is all zeros, while no letter has more than ten ones in a row.
      l.run = g.one ? std::max(0, l.run) + 1 : std::min(0, l.run) - 1; const bool firm = gate.lately(32) > kLow + .02; if (firm && l.run < -8) l.sense = std::min(4.0, l.sense + .5); if (firm && l.run > 10) l.sense = std::max(-4.0, l.sense - .5);
      l.shreg = l.shreg << 1 | unsigned(g.one); if (l.shreg & 3) continue; unsigned v = l.shreg >> 2; l.shreg = 0; if (!v) continue;
      int c = psk_varicode_decode(v); bool odd = c <= 0 || c > 126 || !(isalnum(c) || strchr(" .,?/-\r\n", c)); proof = std::clamp(proof + (gate.now() < gate.need ? -.5 : odd ? -.4 : strchr("te ", c) ? .02 : .15), 0.0, 3.0);
      if (firm) l.sense = std::clamp(l.sense + (c <= 0 ? -1.5 : odd ? -.7 : strchr("te ", c) ? 0 : .15), -4.0, 4.0); if (c == '\r') c = '\n'; gate.letter(c >= 32 && c < 127 || c == '\n' ? std::string(1, char(c)) : "", gate.now() < gate.need, odd);
    }
  }
  // Looks for the signal within 20 Hz while nothing is locked.
  void search(C z) {
    if (quality > .4) { fourths = 0; return; } fourth[fourths++ % fourth.size()] = z; if (fourths < fourth.size() || fourths % (fourth.size() / 4)) return;
    std::vector<C> v(fourth.size()); double tot = 0; for (size_t i = 0; i < v.size(); i++) { C a = fourth[(fourths + i) % v.size()]; double m = std::abs(a); a = m > 0 ? a / m : 0; v[i] = a * a * a * a * m; tot += m * m; }
    double fs = kRate / dec, top = 0, at = 0; for (double f = centre - 16; f <= centre + 16; f += .5 * 31.25 / 16) { C sum = 0, w = 1, st = std::polar(1.0, -kTwoPi * 4 * (f - freq) / fs); for (C a : v) { sum += a * w; w *= st; } if (std::norm(sum) > top) { top = std::norm(sum); at = f; } }
    if (top > 14 * tot && std::fabs(at - freq) > 1.5) { freq = at; drift = 0; fourths = 0; }
  }
 public:
  QpskModem(double centre_, int rate) : symlen(256 / rate), dec(symlen / kSteps), centre(centre_), freq(centre_) {
    int n = 8 * dec + 1; double s = 0; for (int i = 0; i < n; i++) { double t = i - n / 2, x = kTwoPi * 1.6 / symlen * t; lp.push_back((t ? std::sin(x) / x : 1) * (.54 + .46 * std::cos(kTwoPi * t / n))); s += lp.back(); } for (double& v : lp) v /= s;
    int m = 21; s = 0; for (int i = 0; i < m; i++) { mf.push_back(1 + std::cos(kTwoPi * (i - m / 2) / (m + 1))); s += mf.back(); } for (double& v : mf) v /= s; d1.resize(lp.size()); d2.resize(mf.size()); fourth.resize(48 * kSteps); for (Line& l : lines) l.gate.slack = .03; setSquelch(.4);
  }
#ifndef RX_ONLY
  std::vector<double> modulate(const std::string& text, std::vector<int>* starts = nullptr) override {
    std::vector<int> steps; unsigned reg = 0; auto put = [&](int b) { reg = reg << 1 | unsigned(b); int code = oddBits(reg & 31 & kShort.poly1) | oddBits(reg & 31 & kShort.poly2) << 1; steps.push_back((code + 2) & 3); };
    for (int i = 0; i < 32 * 256 / symlen; i++) put(0); for (unsigned char c : text) { if (starts) starts->push_back(int(steps.size()) * symlen); for (const char* b = psk_varicode_encode(c); *b; b++) put(*b - '0'); put(0); put(0); } for (int i = 0; i < 80; i++) put(0);                      // pushes the last letter out of the other end's decoder
    std::vector<double> out; C a = 1; double ph = 0; for (int s : steps) { C next = a * std::polar(1.0, kTwoPi / 4 * s); for (int i = 0; i < symlen; i++) { double w = .5 + .5 * std::cos(kTwoPi / 2 * i / symlen); out.push_back(((a * w + next * (1 - w)) * std::polar(1.0, ph)).real()); ph = std::fmod(ph + kTwoPi * centre / kRate, kTwoPi); } a = next; }
    return out;
  }
#endif
  std::string feed(const double* x, size_t n) override {
    std::string out; doubts.clear();
    for (size_t i = 0; i < n; i++) {
      bool take = ++count == dec; if (take) count = 0; C z = fir(lp, d1, p1, x[i] * std::polar(1.0, -nco), take); nco = std::fmod(nco + kTwoPi * freq / kRate, kTwoPi); if (!take) continue;
      lag += z * std::conj(last) - lag / (24.0 * kSteps); last = z; search(z); z = fir(mf, d2, p2, z, true); int k = int(clk) % kSteps; sync[k] = .8 * sync[k] + .2 * std::abs(z); double t = 0; C lean = 0; for (int j = 0; j < kSteps; j++) { lean += sync[j] * std::polar(1.0, kTwoPi * (j + .5) / kSteps); t += sync[j]; }
      double s = lean.real() < 0 ? std::copysign(std::abs(lean), lean.imag()) : lean.imag();        // a clock half a symbol out has to move, too
      clk += 1 - (t > 0 ? 1.27 * s / t / 5 : 0); if (clk < 0) clk += kSteps; if (clk >= kSteps) { clk -= kSteps; symbol(z); std::string none, marks; for (int j = 0; j < 4; j++) j == best ? lines[j].gate.take(out, doubts) : lines[j].gate.take(none, marks); }
    }
    return out;
  }
  std::string flush() override { std::string out, seen; std::vector<double> none(800); for (int i = 0; i < 60; i++) { out += feed(none.data(), none.size()); seen += doubts; } doubts = seen; return out; }
  double steady() const override { return std::clamp(.2 + .7 * (lines[best].gate.now() - kLow) / (1 - kLow), 0.0, 1.0); }
  bool active() const override { return steady() > .4; }
  void setSquelch(double x) override { for (Line& l : lines) l.gate.need = kLow + (1 - kLow) * (x - .2) / .7; }
  double tuned() const override { return freq; }
  double sure() const override { return active() ? lines[best].proof : 0; }
  static constexpr double kLow = .923, gateOpen = .97;
};

// MT63: 64 tones at once, with every letter spread over all of them and several seconds.
class Mt63Modem : public Modem {
  const int width; const bool deep; const double centre; std::unique_ptr<MT63rx> rx; double shift = 0; std::deque<double> past; int same = 0, tries = 0; double proof = 0; std::string wait; bool open = false; double need = 0, quality = 0; int after = 0;   // letters still to show once the signal has gone: they come out late
 public:
  Mt63Modem(int width_, bool deep_, double centre_) : width(width_), deep(deep_), centre(centre_) { begin(); setSquelch(.4); }
#ifndef RX_ONLY
  std::vector<double> modulate(const std::string& text, std::vector<int>* starts = nullptr) override {
    // Its first Preset() uses the size of a table that it only makes at the end, so it takes two. It also fills up with rand().
    MT63tx tx; tx.Preset(centre, width, deep); srand(1); if (tx.Preset(centre, width, deep) < 0) throw std::runtime_error("modem setup failed"); std::vector<double> out; auto take = [&] { out.insert(out.end(), tx.Comb.Output.Data, tx.Comb.Output.Data + tx.Comb.Output.Len); };
    for (int i = 0; i < tx.DataInterleave; i++) tx.SendChar(0);          // clears that out, unsent
    for (int i = 0; i < 8; i++) { tx.SendChar(0); take(); }
    for (unsigned char c : text) { if (starts) starts->push_back(int(out.size())); tx.SendChar(char(c < 128 ? c : '.')); take(); }
    for (int i = 0; i < tx.DataInterleave; i++) { tx.SendChar(0); take(); } tx.SendJam(); take(); return out;
  }
#endif
  std::string feed(const double* x, size_t n) override {
    std::string out; doubts.clear(); past.insert(past.end(), x, x + n); while (past.size() > 20 * kRate) past.pop_front();
    hear(x, n, out);
    // Now and then the receiver settles between two of the right places, and then the idle signal reads as a row of "@". Start
    // again from a slightly different frequency, with the last 20 seconds.
    while (same >= 5 && tries < 6) {
      tries++; shift = (tries % 2 ? 1 : -1) * width / 64.0 * .3 * ((tries + 1) / 2); begin(); out.clear(); doubts.clear(); quality = 0; after = 0; proof = 0;
      std::vector<double> again(past.begin(), past.end()); hear(again.data(), again.size(), out);
    }
    if (proof > 2 && !same) tries = 0;
    return out;
  }
  std::string flush() override { std::string out, seen; std::vector<double> none(1024); for (int i = 0; i < 100; i++) { out += feed(none.data(), none.size()); seen += doubts; } doubts = seen; return out; }
  double steady() const override { return quality <= 0 ? 0 : std::clamp(.4 + .5 * std::log10(quality / kNeed) / std::log10(25.0), 0.0, 1.0); }
  bool active() const override { return quality >= kNeed; }
  void setSquelch(double x) override { need = kNeed * std::pow(25.0, (x - .4) / .5); }
  double tuned() const override { return centre + (rx->SYNC_LockStatus() ? shift + rx->TotalFreqOffset() : 0); }
  double sure() const override { return active() ? proof : 0; }
 private:
  void begin() { same = 0; rx = std::make_unique<MT63rx>(); rx->Preset(centre + shift, width, deep, 16); if (rx->Preset(centre + shift, width, deep, 16) < 0) throw std::runtime_error("modem setup failed"); }
  void hear(const double* x, size_t n, std::string& out) {
    for (size_t i = 0; i < n; i += 512) {
      double_buff in; int len = int(std::min<size_t>(512, n - i)); in.EnsureSpace(len); std::copy(x + i, x + i + len, in.Data); in.Len = len; rx->Process(&in); quality = rx->SYNC_LockStatus() ? rx->FEC_SNR() : 0;
      for (int j = 0; j < rx->Output.Len; j++) {
        int c = (unsigned char)rx->Output.Data[j]; if (quality >= need) after = 24; if (after <= 0) { proof = std::max(0.0, proof - .3); same = 0; continue; } if (quality < need) after--;
        if (c == '@') { same++; continue; } if (same == 1) { out += '@'; doubts += '.'; } if (c) same = 0;
        if (c == '\r') c = '\n'; if (c != '\n' && (c < 32 || c > 126)) continue;
        out += char(c); doubts += quality < need * 1.5 ? '?' : '.'; proof = std::clamp(proof + (isalnum(c) || strchr(" .,?/-\n", c) ? .12 : -.4), 0.0, 3.0);
      }
    }
  }
  static constexpr double kNeed = 4;
};
