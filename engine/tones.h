// The modes that send one tone at a time: MFSK, DominoEX, THOR, FSQ and IFKP. HFchat's own code; the letter tables are fldigi's.
#pragma once
#include <functional>
#include <set>
#include "modem.h"
#include "mfskvaricode.h"
#include "thorvaricode.h"
#include "dominovar.h"
#include "fsqcode.h"

// Half-rate convolutional code, as fldigi's encoder and viterbi classes number it: the newest bit is bit 0 of the register.
inline int oddBits(unsigned x) { return __builtin_parity(x); }
struct ConvCode { int k; unsigned poly1, poly2; };
constexpr ConvCode kNasa{7, 0x6d, 0x4f}, kLong{15, 044735, 063057}, kShort{5, 0x17, 0x19};

/** Finds the likeliest bits. Its input is one number per sent bit: above 0 for a likely 1, below 0 for a likely 0, 0 if unknown. */
class Viterbi {
  const ConvCode code; const unsigned states, half; const int depth; std::vector<float> cost, next; std::vector<uint8_t> path, out; std::vector<float> a, b; long n = 0;
  static constexpr int kRing = 512, kChunk = 8;
 public:
  struct Bit { bool one; double match, whole; };                    // match/whole: how well the sent bits behind it fit, 1 at best
  Viterbi(ConvCode c) : code(c), states(1u << (c.k - 1)), half(states >> 1), depth(c.k > 10 ? 180 : 64), cost(states), next(states), path(size_t(states) * kRing), out(states * 2), a(kRing), b(kRing) {
    for (unsigned i = 0; i < states * 2; i++) out[i] = uint8_t(oddBits(i & c.poly1) | oddBits(i & c.poly2) << 1);
  }
  int lag() const { return depth; }
  void feed(float x, float y, std::vector<Bit>& bits) {
    const long at = n % kRing; a[at] = x; b[at] = y; const float gain[4] = {-x - y, x - y, y - x, x + y}; uint8_t* from = &path[size_t(at) * states]; float top = -1e30f;
    for (unsigned s = 0; s < states; s++) {
      float p = cost[s >> 1] + gain[out[s]], q = cost[(s | states) >> 1] + gain[out[s | states]];
      from[s] = q > p; next[s] = std::max(p, q); top = std::max(top, next[s]);
    }
    for (float& v : next) v -= top;
    cost.swap(next); if (++n < depth + kChunk || n % kChunk) return;
    unsigned s = unsigned(std::max_element(cost.begin(), cost.end()) - cost.begin()); Bit found[kChunk]; long t = n - 1;
    for (long i = 0; i < depth + kChunk; i++, t--) {
      unsigned whole = s | (path[size_t(t % kRing) * states + s] ? states : 0);
      if (i >= depth) { int o = out[whole]; double u = a[t % kRing], v = b[t % kRing]; found[kChunk - 1 - (i - depth)] = {bool(s & 1), (o & 1 ? u : -u) + (o & 2 ? v : -v), std::fabs(u) + std::fabs(v)}; }
      s = whole >> 1;
    }
    bits.insert(bits.end(), found, found + kChunk);
  }
};

/** Spreads neighbouring bits over time, the way fldigi's interleave class does; forward when sending, back when receiving. */
template <class T> class Interleaver {
  const int size, depth; const bool forward; std::vector<T> cell;
  T& at(int k, int i, int j) { return cell[size_t(size * (size * k + i) + j)]; }
 public:
  Interleaver(int size_, int depth_, bool forward_) : size(size_), depth(depth_), forward(forward_), cell(size_t(size_ * size_ * depth_)) {}
  void pass(T* x) {
    for (int k = 0; k < depth; k++) for (int i = 0; i < size; i++) {
      for (int j = 0; j + 1 < size; j++) at(k, i, j) = at(k, i, j + 1);
      at(k, i, size - 1) = x[i]; x[i] = forward ? at(k, i, size - i - 1) : at(k, i, i);
    }
  }
};

/** Holds text back until the signal around it has proved good enough. Everything is counted in units of one bit or symbol. */
class Gate {
  struct Piece { std::string text; long at; bool weak, odd; }; std::deque<Piece> held; std::vector<double> part, all; long n = 0, shut = -1, shown = -1000000; const int reach, grain; bool begun = false;
  double around(long from, long to) const { double p = 0, w = 1e-12; for (long i = std::max({0L, from, n - long(part.size())}); i < std::min(to, n); i++) { p += part[size_t(i % long(part.size()))]; w += all[size_t(i % long(all.size()))]; } return p / w; }
  /** Noise makes letters too, but odd ones. */
  bool sensible() const { int odd = 0, seen = 0; for (const Piece& p : held) if (p.at - held.front().at <= reach) { seen++; odd += p.odd; } return seen > 2 && odd * 6 <= seen; }
 public:
  double need = .5, slack = .06; int wait = 2 * reach;                                    // once text is flowing, it goes on down to need - slack
  /** grain: how many units a letter takes. */
  Gate(int reach_, int grain_) : part(size_t(reach_ * 8)), all(part.size()), reach(reach_), grain(grain_) {}
  void unit(double p, double w) { size_t i = size_t(n++ % long(part.size())); part[i] = p; all[i] = w; }
  double now() const { return n < reach ? 0 : around(n - reach, n); }
  /** The same for the last few units, or 0 while a signal fades away, when only the first of them would count. */
  double lately(long units) const { double w = 0, long_ = 0; for (long i = std::max(0L, n - 3 * units); i < n; i++) { double v = all[size_t(i % long(all.size()))]; long_ += v; if (i >= n - units) w += v; } return n < units || w * 6 < long_ ? 0 : around(n - units, n); }
  void letter(const std::string& s, bool weak, bool odd) { if (n >= shut) held.push_back({s, n, weak, odd}); }
  void drop() { held.clear(); }
  /** The sender marked the start: whatever came before it was noise. */
  void start() { if (n < shut) shut = n; held.clear(); begun = true; }
  /** The sender marked the end: what follows for a while is only there to push the last letters through. */
  void end(int units) { while (!held.empty() && held.back().text == "\n") held.pop_back(); shut = n + units; }
  /** The letters that are ready. */
  void take(std::string& out, std::string& doubts, bool all_ = false) {
    while (!held.empty() && (all_ || n - held.front().at >= (begun ? reach : wait))) {
      const Piece& p = held.front(); const bool open = p.at - shown <= reach; const double least = open ? need - slack : need;
      const double before = p.at >= reach ? around(p.at - reach, p.at) : 0, after = n - p.at >= reach / 2 ? around(p.at, p.at + reach) : 0;
      // Where the signal is good on one side only, the letter itself decides whether it still belongs to it.
      bool good = std::max(before, after) >= least && (std::min(before, after) >= least || around(p.at - grain, p.at) >= need) && (open || begun || sensible());
      if (good) { out += p.text; doubts.append(p.text.size(), p.weak ? '?' : '.'); shown = p.at; } else if (!open) begun = false;
      held.pop_front();
    }
  }
};

/** What a tone mode sounds like. */
struct Tones { double symbol, step; int count; };                    // seconds per symbol, Hz between tones, how many

#ifndef RX_ONLY
/** One tone after another, with no jump in phase. */
inline std::vector<double> sing(const std::vector<int>& symbols, const Tones& t, double centre) {
  std::vector<double> x; x.reserve(size_t(symbols.size() * t.symbol * kRate) + 1); double phase = 0;
  for (size_t i = 0; i < symbols.size(); i++) {
    double w = kTwoPi * (centre + (symbols[i] - (t.count - 1) / 2.0) * t.step) / kRate;
    for (long end = std::lround((i + 1) * t.symbol * kRate); long(x.size()) < end;) { x.push_back(std::cos(phase)); phase = std::fmod(phase + w, kTwoPi); }
  }
  return x;
}
#endif

/**
 * Listens for tones. It measures the strength of every tone at 16 moments per symbol and at several small tuning errors, sees
 * over a stretch of time which moment and tuning give the clearest tones, and hands on each symbol's strengths from there.
 */
class ToneEar {
  using C = std::complex<double>;
  static constexpr int kHops = 16;
  const Tones t; const double centre; const int spare, dec, fine, bins, ahead; const double fs, len;
  std::vector<double> lp; std::vector<C> line; size_t lineAt = 0; int count = 0; double nco = 0;
  std::vector<C> turn, spin; std::vector<C> sums; long samples = 0; long keep;   // running sums of the signal shifted by each bin
  std::vector<float> power; long hop = 0, due; int hops, off;                   // strengths by hop and bin
  std::deque<int> used;                                                         // which tones were sent lately
  std::vector<double> comb, clear; double level = 0; long quiet = 0;
  float* row(long h) { return &power[size_t(h % hops) * bins]; }
  int wrap(int x, int m) const { x %= m; return x < 0 ? x + m : x; }
  int places() const { return t.count + 2 * spare; }
 public:
  double signal = 0, noise = 1e-30;                                             // running strengths of the tone sent, and of the others
  std::function<void(const std::vector<double>&, double, double)> symbol;       // the strengths at each place, their noise, and the strongest one's share
  ToneEar(Tones t_, double centre_, int spare_) : t(t_), centre(centre_), spare(spare_),
      dec(std::max(1, int(kRate / (1.4 * (t.count + 2 * spare + 1) * t.step)))), fine(std::max(4, int(std::lround(4 * t.step * t.symbol)))),
      bins((t.count + 2 * spare + 1) * fine), ahead(std::clamp(int(std::lround(.9 / t.symbol)), 5, 40)), fs(kRate / dec), len(t.symbol * fs) {
    double edge = (t.count + 2 * spare + 1) * t.step / 2, width = std::max(fs - 2 * edge, 60.0), cut = fs / 2; int n = dec == 1 ? 1 : int(3.3 * kRate / width) | 1;
    double sum = 0; for (int i = 0; i < n; i++) { double u = i - n / 2, x = kTwoPi * std::min(cut, edge + width / 2) / kRate * u; lp.push_back((u ? std::sin(x) / x : 1) * (n > 1 ? .54 + .46 * std::cos(kTwoPi * u / n) : 1)); sum += lp.back(); }
    for (double& v : lp) v /= sum;
    line.resize(lp.size()); keep = long(len) + 4; sums.resize(size_t(keep) * bins); turn.assign(size_t(bins), 1);
    for (int b = 0; b < bins; b++) spin.push_back(std::polar(1.0, -kTwoPi * hz(b) / fs));
    hops = (2 * ahead + 6) * kHops; power.resize(size_t(hops) * bins); comb.resize(size_t(hops) * fine); clear.resize(size_t(kHops * fine)); due = kHops; off = fine / 2;
  }
  double hz(int bin) const { return (double(bin) / fine - .5 - spare - (t.count - 1) / 2.0) * t.step; }
  double offset() const { return (double(off) / fine - .5) * t.step; }
  /** How far off the signal is in whole tones, going by the lowest and highest tone used lately; 0 if that isn't clear. */
  double shift() const {
    std::vector<int> n; n.resize(size_t(places())); for (int i : used) n[size_t(i)]++;
    int lo = 0, hi = places() - 1; while (lo < hi && n[size_t(lo)] < 2) lo++; while (lo < hi && n[size_t(hi)] < 2) hi--;
    return used.size() > 40 && std::abs(hi - lo - (t.count - 1)) < 2 ? (lo + hi) / 2.0 - spare - (t.count - 1) / 2.0 : 0;
  }
  int resolution() const { return fine; }
  void feed(const double* x, size_t n) {
    for (size_t i = 0; i < n; i++) {
      line[lineAt] = x[i] * std::polar(1.0, -nco); nco = std::fmod(nco + kTwoPi * centre / kRate, kTwoPi); lineAt = (lineAt + 1) % line.size();
      if (++count < dec) continue; count = 0;
      C z = 0; size_t k = lineAt; for (double c : lp) { z += c * line[k]; if (++k == line.size()) k = 0; }
      const C* old = &sums[size_t(samples % keep) * bins]; samples++; C* now = &sums[size_t(samples % keep) * bins];
      for (int b = 0; b < bins; b++) { now[b] = old[b] + z * turn[b]; turn[b] *= spin[b]; }
      if (samples % 4096 == 0) for (C& c : turn) c /= std::abs(c);
      while ((hop + 1) * len / kHops + len + 1 <= samples) measure();
    }
  }
 private:
  C sumAt(double at, int b) const { long i = long(at); double u = at - i; const C p = sums[size_t(i % keep) * bins + b]; return u ? p + u * (sums[size_t((i + 1) % keep) * bins + b] - p) : p; }
  void measure() {
    hop++; double start = hop * len / kHops, total = 0; float* p = row(hop);
    for (int b = 0; b < bins; b++) { p[b] = float(std::norm(sumAt(start + len, b) - sumAt(start, b))); total += p[b]; }
    total /= bins; level += (total - level) * (level ? .5 / (kHops * ahead) : 1);
    double* c = &comb[size_t(hop % hops) * fine]; const long gone = hop - 2 * ahead * kHops;
    for (int q = 0; q < fine; q++) {
      float top = 0; for (int i = 0; i < places(); i++) top = std::max(top, p[i * fine + q]);
      double& s = clear[size_t(hop % kHops) * fine + q]; if (gone > 0) s -= comb[size_t(gone % hops) * fine + q];
      s += c[q] = top / (total + level + 1e-30);
    }
    if (hop >= due + ahead * kHops) decide();
  }
  void decide() {
    const int here = int(due % kHops); int best = here * fine + wrap(off, fine);
    const double mine = clear[size_t(best)]; for (int i = 0; i < kHops * fine; i++) if (clear[size_t(i)] > clear[size_t(best)]) best = i;
    if (clear[size_t(best)] > mine * 1.02) {
      int late = wrap(best / fine - here + kHops / 2, kHops) - kHops / 2, high = wrap(best % fine - wrap(off, fine) + fine / 2, fine) - fine / 2;
      bool far = clear[size_t(best)] > mine * 1.25;                              // a new signal: go straight to it
      due += far ? late : (late > 0) - (late < 0); off += far ? high : (high > 0) - (high < 0);
      if (off < 0) off += fine; if (off >= fine) off -= fine;
    }
    std::vector<double> e(size_t(places() + 1)); const float* p = row(due); double sum = 0, top = 0; int which = 0;
    for (int i = 0; i <= places(); i++) { e[size_t(i)] = i * fine + off < bins ? p[i * fine + off] : 0; if (i < places()) { sum += e[size_t(i)]; if (e[size_t(i)] > top) { top = e[size_t(i)]; which = i; } } }
    if (top > 6 * (sum - top) / (places() - 1)) { used.push_back(which); if (used.size() > 100) used.pop_front(); }
    double rest = (sum - top) / (places() - 1), k = 1.0 / 24; e.pop_back();
    noise += (rest - noise) * (noise > 1e-29 ? k : 1); signal += (std::max(0.0, top - rest) - signal) * k * 2;
    due += kHops; symbol(e, std::max({noise, rest, 1e-30}), top / (sum + 1e-30));
  }
};

/** How likely each tone is, on a logarithmic scale, given its strength. */
inline void likely(std::vector<double>& e, double noise, double signal) {
  double s = std::clamp(signal / noise, 1.5, 20.0); for (double& v : e) { double x = 2 * std::sqrt(s * v / noise); v = std::sqrt(1 + x * x) - 1 - .5 * std::log(.5 + .5 * std::sqrt(1 + x * x)); }
}

/** Shared by all these modes: the ear, the gate, and what the app asks of every mode. */
class ToneModem : public Modem {
 protected:
  const Tones tones; const double centre; ToneEar ear; Gate gate; const double low, high; double proof = 0; bool marks = true, fresh = false; int flushed = 150;   // marks: this mode sends a mark at the start and end
  int before = 0;
  void nonsense() { proof = std::max(0.0, proof - .5); gate.letter("", true, true); }
  void say(int c, bool weak = false) {
    if (c == 2 && marks) { gate.start(); fresh = true; return; } if (c == 4 && marks) { gate.end(flushed); return; }
    if (c == '\r') c = '\n'; if (fresh && c == '\n') return; fresh = false; if (c == 0 || c == 8) return; if ((c < 32 && c != '\n') || (c >= 127 && c < 160)) { nonsense(); return; }
    std::string s; if (c >= 160) { s += char(c < 192 ? 194 : 195); s += char(c < 192 ? c : c - 64); } else s += char(c);
    bool fine = c < 128 && (isalnum(c) || strchr(" .,?/-\n:'", c)); gate.letter(s, weak, !fine);
    // Real words don't go from small letters straight to capitals or digits, as misread ones often do.
    bool odd = islower(before) && (isupper(c) || isdigit(c)); before = c < 128 ? c : 0;
    proof = std::clamp(proof + (gate.now() < low + (high - low) * .3 ? -.5 : fine && !odd ? .12 : -.4), 0.0, 3.0);
  }
 public:
  /** low and high: the gate's reading on noise, and on a clean signal. */
  ToneModem(Tones t, double centre_, int spare, int reach, int grain, double low_, double high_) : tones(t), centre(centre_), ear(t, centre_, spare), gate(reach, grain), low(low_), high(high_) { setSquelch(.4); }
  std::string feed(const double* x, size_t n) override { doubts.clear(); std::string out; for (size_t i = 0; i < n; i += 256) { ear.feed(x + i, std::min<size_t>(256, n - i)); gate.take(out, doubts); } return out; }
  std::string flush() override {
    std::string out, all; std::vector<double> none(size_t(kRate / 10)); const double pause = std::min(20.0, tail());
    std::string seen; for (double t = 0; t < pause; t += .1) { out += feed(none.data(), none.size()); seen += doubts; } doubts = seen; return out;
  }
  virtual double tail() const { return 3; }                                      // seconds of silence it takes to push out the last text
  double steady() const override { return std::clamp(.2 + .7 * (gate.now() - low) / (high - low), 0.0, 1.0); }
  bool active() const override { return steady() > .4; }
  void setSquelch(double x) override { gate.need = low + (high - low) * (x - .2) / .7; }
  double tuned() const override { return centre + ear.offset() + ear.shift() * tones.step; }
  double sure() const override { return active() ? proof : 0; }
};

// MFSK: each tone carries several bits, protected by the code above. The tones mean what they are, so the tuning must be right
// to within a tone: the receiver reads the signal at several whole-tone shifts at once and goes with the one that makes sense.
class MfskTones : public ToneModem {
  static constexpr int kShift = 3; const int bits, depth, preamble;
  struct Line { Interleaver<float> back; Viterbi code[2]; double sense[2] = {0, 0}; std::deque<Viterbi::Bit> kept[2]; float left = 0; bool odd = false; Line(int b, int d) : back(b, d, false), code{Viterbi(kNasa), Viterbi(kNasa)} {} };
  std::vector<std::unique_ptr<Line>> lines; int best = 2 * kShift; unsigned shreg = 0; std::vector<Viterbi::Bit> got;
  static int gray(int x) { return x ^ x >> 1 ^ x >> 2 ^ x >> 3 ^ x >> 4; }
  void take(std::vector<double> e, double noise) {
    likely(e, noise, ear.signal); const int n = 1 << bits;
    for (int s = 0; s <= 2 * kShift; s++) {
      Line& l = *lines[size_t(s)]; float soft[8];
      for (int b = 0; b < bits; b++) { double one = -1e9, zero = -1e9; for (int v = 0; v < n; v++) { double x = e[size_t(s + gray(v))]; (v >> (bits - 1 - b) & 1 ? one : zero) = std::max(v >> (bits - 1 - b) & 1 ? one : zero, x); } soft[b] = float(one - zero); }
      l.back.pass(soft);
      // Two sent bits make one real one. Which two belong together isn't known if a tone carries an odd number, so try both ways.
      for (int b = 0; b < bits; b++) {
        int which = l.odd; got.clear(); l.code[which].feed(l.left, soft[b], got); l.left = soft[b]; l.odd = !l.odd;
        if (got.empty()) continue;
        double m = 0, w = 1e-9; for (auto& g : got) { m += g.match; w += g.whole; } l.sense[which] += (m / w - l.sense[which]) * .12;
        const int me = 2 * s + which; if (me != best && l.sense[which] > lines[size_t(best / 2)]->sense[best % 2] + .08) { best = me; shreg = 0; gate.drop(); for (auto& g : l.kept[which]) bit(g); }   // this one was right all along, so read its last bits too
        if (me == best) for (auto& g : got) bit(g);
        for (auto& g : got) { l.kept[which].push_back(g); if (l.kept[which].size() > 130) l.kept[which].pop_front(); }
      }
    }
  }
  void bit(const Viterbi::Bit& g) {
    gate.unit(g.match, g.whole); shreg = shreg << 1 | unsigned(g.one);
    if ((shreg & 7) == 1) { int c = varidec(shreg >> 1); if (c >= 0) say(c, gate.now() < gate.need); else nonsense(); shreg = 1; }
  }
 public:
  MfskTones(double symbol, int bits_, int depth_, int preamble_, double centre_) : ToneModem({symbol, 1 / symbol, 1 << bits_}, centre_, kShift, 50, 12, .935, 1), bits(bits_), depth(depth_), preamble(preamble_) {
    for (int s = 0; s <= 2 * kShift; s++) lines.push_back(std::make_unique<Line>(bits, depth));
    gate.slack = .04;
    ear.symbol = [this](const std::vector<double>& e, double noise, double) { take(e, noise); };
  }
  double tuned() const override { return centre + ear.offset() + (best / 2 - kShift) * tones.step; }
  double tail() const override { return (double(bits * depth) + 130.0 * 2 / bits) * tones.symbol + 2; }
#ifndef RX_ONLY
  std::vector<double> modulate(const std::string& text, std::vector<int>* starts = nullptr) override {
    std::vector<int> out; unsigned reg = 0; std::vector<int> group; Interleaver<int> mix(bits, depth, true);
    auto put = [&](int b) { reg = reg << 1 | unsigned(b); for (unsigned p : {kNasa.poly1, kNasa.poly2}) { group.push_back(oddBits(reg & 127 & p)); if (int(group.size()) == bits) { mix.pass(group.data()); int v = 0; for (int g : group) v = v << 1 | g; out.push_back(gray(v)); group.clear(); } } };
    auto letter = [&](int c) { for (const char* b = varienc(c); *b; b++) put(*b - '0'); };
    for (int i = 0; i < preamble / 3; i++) put(0);
    letter('\r'); letter(2); letter('\r');
    for (unsigned char c : text) { if (starts) starts->push_back(int(std::lround(out.size() * tones.symbol * kRate))); letter(c); }
    letter('\r'); letter(4); letter('\r'); put(1); for (int i = 0; i < preamble; i++) put(0);
    return sing(out, tones, centre);
  }
#endif
};

// The other modes send the step from one tone to the next, so they need no exact tuning. `more` is the least step there is.
struct Steps {
  const int count, more;
  /** The strongest case for each step from the last tone to this one, wherever they lie. */
  std::vector<double> weigh(const std::vector<double>& last, const std::vector<double>& now) const {
    std::vector<double> w(size_t(count), -1e9); const int n = int(now.size());
    for (int i = 0; i < n; i++) for (int j = 0; j < n; j++) { int d = j - i; if (d <= -count || d >= count) continue; int s = ((d - more) % count + count) % count; w[size_t(s)] = std::max(w[size_t(s)], last[size_t(i)] + now[size_t(j)]); }
    return w;
  }
};

// THOR: 18 tones, four bits to a step, with the same kind of code as MFSK.
class ThorModem : public ToneModem {
  const ConvCode code; const int depth, flushing; const Steps steps{18, 2}; std::vector<double> last; Interleaver<float> back; Viterbi vit; std::vector<Viterbi::Bit> got; unsigned shreg = 0;
  double repeats = 0;                                                             // how often a tone comes twice or moves by one. THOR never does that, but THOR 8 looks so to a THOR 16 receiver.
  void take(std::vector<double> e, double noise) {
    likely(e, noise, ear.signal); if (last.empty()) { last = e; return; }
    std::vector<double> w = steps.weigh(last, e); last = std::move(e); float soft[4];
    repeats += ((std::max(w[16], w[17]) > *std::max_element(w.begin(), w.begin() + 16)) - repeats) / 40;
    for (int b = 0; b < 4; b++) { double one = -1e9, zero = -1e9; for (int v = 0; v < 16; v++) { double& x = v >> (3 - b) & 1 ? one : zero; x = std::max(x, w[size_t(v)]); } soft[b] = float(one - zero); }
    back.pass(soft); got.clear(); vit.feed(soft[0], soft[1], got); vit.feed(soft[2], soft[3], got);
    for (auto& g : got) {
      gate.unit(g.match, g.whole); shreg = shreg << 1 | unsigned(g.one); if ((shreg & 7) != 1) continue;
      int c = thorvaridec(shreg >> 1); shreg = 1; if (c >= 256) continue;       // the second alphabet is for a line that repeats while idle
      if (c >= 0) say(c, gate.now() < gate.need); else nonsense();
    }
  }
 public:
  ThorModem(double symbol, int spread, bool strong, double centre_) : ToneModem({symbol, spread / symbol, 18}, centre_, 2, strong ? 100 : 50, 12, .935, 1), code(strong ? kLong : kNasa), depth(strong ? 50 : 10), flushing(strong ? 40 : 4), back(4, depth, false), vit(code) {
    flushed = strong ? 700 : 250; if (strong) gate.wait = 450; gate.slack = .04;
    ear.symbol = [this](const std::vector<double>& e, double noise, double) { take(e, noise); };
  }
  double sure() const override { return repeats > .25 ? 0 : ToneModem::sure(); }
  double tail() const override { return (4.0 * depth + vit.lag() / 2 + 40) * tones.symbol + 2; }
#ifndef RX_ONLY
  std::vector<double> modulate(const std::string& text, std::vector<int>* starts = nullptr) override {
    std::vector<int> out; int tone = 0; unsigned reg = 0; std::vector<int> group; Interleaver<int> mix(4, depth, true); const unsigned mask = (1u << code.k) - 1;
    auto send = [&](int v) { tone = (tone + 2 + v) % 18; out.push_back(tone); };
    auto letter = [&](int c) { for (const char* p = varienc(c); *p; p++) { reg = reg << 1 | unsigned(*p - '0'); for (unsigned q : {code.poly1, code.poly2}) { group.push_back(oddBits(reg & mask & q)); if (group.size() == 4) { mix.pass(group.data()); send(group[0] << 3 | group[1] << 2 | group[2] << 1 | group[3]); group.clear(); } } } };
    for (int i = 0; i < 16; i++) send(0);
    letter(0); letter('\r'); letter(2); letter('\r');
    for (unsigned char c : text) { if (starts) starts->push_back(int(std::lround(out.size() * tones.symbol * kRate))); letter(c); }
    letter('\r'); letter(4); letter('\r'); const size_t least = out.size() + size_t(4 * depth + (code.k > 10 ? 100 : 40)); for (int i = 0; i < flushing || out.size() < least; i++) letter(0);
    return sing(out, tones, centre);
  }
#endif
};

// DominoEX: 18 tones, one to three steps to a letter, and no error correction.
class DominoModem : public ToneModem {
  const Steps steps{18, 2}; std::vector<double> last; std::vector<int> word; bool weak = false;
  // Other tone modes read as text here too. But only DominoEX never repeats a tone or moves by one, and never sends four steps for one letter.
  // `shape` grows with each letter that keeps to those rules.
  double shape = 0; std::deque<int> chars, places;
  static int kinds(const std::deque<int>& d) { return int(std::set<int>(d.begin(), d.end()).size()); }
  static void push(std::deque<int>& d, int x) { d.push_back(x); if (d.size() > 40) d.pop_front(); }
  void take(std::vector<double> e, double noise, double share) {
    likely(e, noise, ear.signal); gate.unit(share, 1); if (last.empty()) { last = e; return; }
    std::vector<double> w = steps.weigh(last, e); last = std::move(e); int v = int(std::max_element(w.begin(), w.begin() + 16) - w.begin()); push(places, int(std::max_element(last.begin(), last.end()) - last.begin()));
    if (std::max(w[16], w[17]) > w[size_t(v)]) shape -= 1; double second = -1e9; for (int i = 0; i < 16; i++) if (i != v) second = std::max(second, w[size_t(i)]);
    if (v < 8) {                                                                // the first step of a letter is always below 8, and the rest never are
      if (!word.empty() && word.size() <= 3) { unsigned s = 0; for (int x : word) s = s << 4 | unsigned(x); int c = dominoex_varidec(s); if (c >= 0 && c < 256) say(c, weak); push(chars, c);
        const bool plain = c >= 256 || (c >= 0 && c < 128 && (isalnum(c) || strchr(" .,?/-\n\r:'", c))); shape += plain ? .03 : -.5; }
      else if (!word.empty()) shape -= 1;
      shape = std::clamp(shape, 0.0, 2.0);
      word.clear(); weak = false;
    }
    if (word.size() < 4) word.push_back(v); weak |= w[size_t(v)] - second < 3;
  }
 public:
  DominoModem(double symbol, int spread, double centre_) : ToneModem({symbol, spread / symbol, 18}, centre_, 2, std::clamp(int(2 / symbol), 8, 30), 2, .24, .9) {
    ear.symbol = [this](const std::vector<double>& e, double noise, double share) { take(e, noise, share); };
  }
  double sure() const override { return active() && kinds(places) >= 9 && kinds(chars) >= 8 ? shape : 0; }
#ifndef RX_ONLY
  std::vector<double> modulate(const std::string& text, std::vector<int>* starts = nullptr) override {
    std::vector<int> out; int tone = 0; auto send = [&](int v) { tone = (tone + 2 + v) % 18; out.push_back(tone); };
    auto letter = [&](int c, int second = 0) { const unsigned char* p = dominoex_varienc((unsigned char)c, second); send(p[0]); for (int i = 1; i < 3 && p[i] & 8; i++) send(p[i]); };
    for (int i = 0; i < 1 + int(1 / tones.symbol); i++) letter(0, 1);          // receivers need about a second to settle
    letter('\r'); letter(2); letter('\r');
    for (unsigned char c : text) { if (starts) starts->push_back(int(std::lround(out.size() * tones.symbol * kRate))); letter(c); }
    letter('\r'); letter(4); letter('\r'); for (int i = 0; i < 4; i++) letter(0, 1);
    return sing(out, tones, centre);
  }
#endif
};

// FSQ and IFKP: 33 tones, one or two steps to a letter, small letters being the short ones. No error correction.
class FsqModem : public ToneModem {
  const Steps steps{33, 1}; const bool ifkp; std::vector<double> last; int before = 0; bool shaky = false; double same = .5;
  void take(std::vector<double> e, double noise, double share) {
    const auto top = [](const std::vector<double>& x) { return std::max_element(x.begin(), x.end()) - x.begin(); }; if (!last.empty()) same += ((top(e) == top(last)) - same) / 12;
    likely(e, noise, ear.signal); gate.unit(share, 1); if (last.empty()) { last = e; return; }
    std::vector<double> w = steps.weigh(last, e); last = std::move(e); int v = int(std::max_element(w.begin(), w.begin() + 32) - w.begin()); double second = -1e9; for (int i = 0; i < 32; i++) if (i != v) second = std::max(second, w[size_t(i)]);
    bool weak = w[size_t(v)] - second < 3;
    if (before < 29) { int c = v < 29 ? (ifkp ? ifkp_varidecode : wsq_varidecode)[before] : (ifkp ? ifkp_varidecode : wsq_varidecode)[before * 32 + v]; if (c > 0) say(c, shaky || weak); }
    before = v; shaky = weak;
  }
 public:
  /** How often a tone comes twice in a row, 0 to 1. FSQ never sends that, but a receiver that is too fast hears it so. */
  double repeats() const { return same; }
  FsqModem(double symbol, double step, bool ifkp_, double centre_) : ToneModem({symbol, step, 33}, centre_, 2, 8, 2, .2, .85), ifkp(ifkp_) { marks = false; ear.symbol = [this](const std::vector<double>& e, double noise, double share) { take(e, noise, share); }; }
#ifndef RX_ONLY
  std::vector<double> modulate(const std::string& text, std::vector<int>* starts = nullptr) override {
    std::vector<int> out; int tone = 0; auto send = [&](int v) { tone = (tone + v + 1) % 33; out.push_back(tone); };
    auto letter = [&](int c) { const int* p = (ifkp ? ifkp_varicode : fsq_varicode)[c & 255]; send(p[0]); if (p[1] > 28) send(p[1]); };
    // fldigi and FSQCALL start reading at a space and a new line, and stop at a new line and a space, or at two spaces, a backspace and two more.
    if (ifkp) { send(0); send(0); } else for (char c : std::string(" \n")) letter(c);
    for (unsigned char c : text) { if (starts) starts->push_back(int(std::lround(out.size() * tones.symbol * kRate))); letter(c == '\n' ? '\n' : c); }
    if (ifkp) { for (int i = 0; i < 4; i++) send(0); } else for (char c : std::string("  \b   ")) letter(c);
    return sing(out, tones, centre);
  }
#endif
};

/** FSQ at whatever speed it comes: a receiver for each, and the one that hears its own speed best is read. */
class FsqAny : public Modem {
  std::vector<std::unique_ptr<FsqModem>> all; size_t best = 2;
 public:
  explicit FsqAny(double centre) { for (int n : {6144, 4096, 3072, 2048}) all.push_back(std::make_unique<FsqModem>(n / 12000., 3 * 12000 / 4096., false, centre)); setSquelch(.4); }
  std::string feed(const double* x, size_t n) override {
    std::vector<std::string> said; for (auto& m : all) said.push_back(m->feed(x, n));
    // The slowest comes first. A slower receiver takes over if this one hears tones twice, and a faster one if it hears them more clearly.
    // Once a signal ends neither happens, so its last letters are still read at the right speed.
    for (size_t i = 0; i < all.size(); i++) if (all[i]->steady() > .5 && (i < best ? all[i]->repeats() < all[best]->repeats() - .12 : all[i]->steady() > all[best]->steady() + .1 && all[i]->repeats() < all[best]->repeats() + .1)) best = i;
    doubts = all[best]->doubts; return said[best];
  }
  std::string flush() override { std::string s; for (size_t i = 0; i < all.size(); i++) { std::string t = all[i]->flush(); if (i == best) { s = t; doubts = all[i]->doubts; } } return s; }
  bool active() const override { return all[best]->active(); }
  double steady() const override { return all[best]->steady(); }
#ifndef RX_ONLY
  std::vector<double> modulate(const std::string& text, std::vector<int>* starts = nullptr) override { return all[2]->modulate(text, starts); }
#endif
  double tuned() const override { return all[best]->tuned(); }
  double sure() const override { return all[best]->sure(); }
  void setSquelch(double x) override { for (auto& m : all) m->setSquelch(x); }
};
