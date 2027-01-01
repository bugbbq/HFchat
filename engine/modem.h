// HFchat modem engine: audio in, text out, and back. No GUI, sound card or radio code.
// GPL-3.0, because it builds on fldigi's modem sources.
// Define RX_ONLY to leave out everything that makes a signal.
#pragma once
#include <array>
#include <algorithm>
#include <cmath>
#include <complex>
#include <cstring>
#include <map>
#include <cstdint>
#include <deque>
#include <functional>
#include <memory>
#include <stdexcept>
#include <string>
#include <utility>
#include <vector>
#include "jalocha/pj_mfsk.h"
#include "pskvaricode.h"

constexpr double kRate = 8000;           // samples per second, mono
constexpr double kTwoPi = 6.283185307179586;

struct Modem {
  virtual ~Modem() = default;
#ifndef RX_ONLY
  /** The whole transmission. `starts` gets the sample at which each letter begins. The same text always gives the same sound. */
  virtual std::vector<double> modulate(const std::string& text, std::vector<int>* starts = nullptr) = 0;
#endif
  virtual std::string feed(const double* audio, size_t n) = 0;        // newly decoded text
  virtual std::string flush() { return ""; }                          // text still in the pipe
  virtual bool active() const = 0;                                    // is a signal being received?
  virtual double tuned() const = 0;                                   // where the signal really is, in Hz
  // The squelch decides only which text is shown, never active(): whether someone is sending must not depend on it.
  // Both are on one scale for all modes, 0 to 1, where a clean signal is near .9 and noise near .2. The usual setting is .4.
  virtual void setSquelch(double) {}
  virtual double steady() const { return active() ? 1 : 0; }          // how good the signal is now
  std::string doubts;                                                 // for each character of the last text: '?' if it may be wrong, else '.'
  virtual double sure() const { return active() ? 1 : 0; }            // 1 or more: certain this is the right mode; 0: no sign of it
};

#include "reread.h"

// Olivia and Contestia share one codec.
class MfskModem : public Modem {
#ifndef RX_ONLY
  MFSK_Transmitter<double> tx; std::vector<double> edges;               // the tones before and after a transmission
#endif
  MFSK_Receiver<double> rx;
  // `rx` finds a signal. From there each block is read by `again`, first back to the start of the message, then on as the audio
  // comes in. Text from a weak block waits in `held` until a good one follows, so fades survive and noise after a message does not.
  std::unique_ptr<Reread> again;
  const std::function<const float*(int64_t)> at = [this](int64_t from) { return rx.HistoryAt(from); };
  bool locked = false; int64_t last = 0, good = -1000000; double bin = 0; int spot = 0, missed = 0; std::vector<double> score;
  double proof = 0, offset = 0, level = 0; const double centre;
  std::string ready, marks, held, heldMarks;
  double shown() const { return again->need() * std::pow(2, (openAt - 4) / 3); }   // the squelch decides only what is shown
  void put(const Reread::Result& r) { for (size_t i = 0; i < r.text.size(); i++) if (uint8_t c = r.text[i]; c >= 32 || c == '\n' || c == '\r') held += char(c), heldMarks += r.sure[i] < .98 ? '?' : '.'; }
  void release() { ready += held; marks += heldMarks; held.clear(); heldMarks.clear(); }
  // A guess that doesn't hold together at all is dropped before the long look at the blocks around it.
  bool hopeless(int64_t end, double b) { std::vector<double> one(Reread::kSpots, 0); again->compare(at, end, b, one); return again->read(at, end, b, int(std::max_element(one.begin(), one.end()) - one.begin())).stand < again->need() * .6; }
  void line(int64_t end, double b) { score.assign(Reread::kSpots, 0); for (int k = -3; k <= 3; k++) again->compare(at, end + k * again->block(), b, score); spot = int(std::max_element(score.begin(), score.end()) - score.begin()); }
  void found(int64_t end, int64_t b) {
    const double need = again->need(); const int64_t step = again->block();
    if ((locked && missed == 0) || end < good + step / 2) return;                  // `good`: the end of the last block that was read well
    const std::vector<double> was = score; const int wasAt = spot;
    if (shown() >= need * .95 && hopeless(end, double(b))) return;
    line(end, double(b)); Reread::Result r = again->read(at, end, double(b), spot);
    bool real = r.stand >= need * 1.3; for (int k : {-1, 1}) real = real || (r.stand >= need && again->read(at, end + k * step, double(b), spot).stand >= need * .9);
    if (!real) { score = was; spot = wasAt; if (!locked && shown() < need * .95 && r.stand >= shown()) { put(r); release(); } return; }   // with the squelch opened up, one block alone will do
    std::vector<Reread::Result> all{r}; int64_t from = end - step;
    for (int k = 0; k < 7 && from > good + step / 2; k++, from -= step) { all.push_back(again->read(at, from, double(b), spot)); if (all.back().stand < need * .9) { all.pop_back(); break; } }
    held.clear(); heldMarks.clear(); for (size_t i = all.size(); i--;) take(all[i], end - int64_t(i) * step);
    last = end; locked = true; missed = 0; bin = double(b);
  }
  void take(const Reread::Result& r, int64_t end) {
    const double x = r.stand / again->need(); level += (std::max(x, .1) - level) * .5; put(r);
    if (held.size() > 40) held.erase(0, held.size() - 40), heldMarks = heldMarks.substr(heldMarks.size() - 40);
    if (x < .9) { missed++; proof *= .5; return; }
    missed = 0; good = end; proof += std::min(.3 + .3 * x, .9); offset = (bin + again->df(spot) - rx.FirstBin()) * kRate / rx.SymbolLength(); if (r.stand >= shown()) release();
  }
  void follow() {
    while (locked && last + again->block() + int64_t(rx.SymbolLength()) / 8 <= rx.HistoryEnd) {
      last += again->block(); for (double& x : score) x *= .75; again->compare(at, last, bin, score);
      spot = int(std::max_element(score.begin(), score.end()) - score.begin()); take(again->read(at, last, bin, spot, missed == 0), last);
      if (missed >= 6) locked = false, held.clear(), heldMarks.clear(), proof = level = 0;
      else if (missed == 0 && (std::fabs(again->df(spot)) > .4 || std::fabs(again->dt(spot)) > again->dt(Reread::kSpots - 1) * .9)) { bin += again->df(spot); last += int64_t(again->dt(spot)); line(last, bin); }   // drift
    }
  }
  std::string drain() { follow(); doubts += marks; marks.clear(); uint8_t c; while (rx.GetChar(c) > 0) {} rx.Blocks.clear(); return std::exchange(ready, ""); }
 public:
  double openAt = 4.0;
  MfskModem(int tones, int bw, double centre_, bool contestia) : centre(centre_) {
    // fldigi places the two modes' lowest tone slightly differently; match it for interoperability.
    double half = contestia ? bw / 2.0 : bw * (1.0 - 0.5 / tones) / 2.0;
    rx.bContestia = contestia;
    rx.Tones = tones;
    rx.Bandwidth = bw;
    rx.SampleRate = rx.InputSampleRate = kRate;
    rx.FirstCarrierMultiplier = float((centre - half) / 500.0);
    rx.Reverse = 0;
    rx.SyncMargin = 8; rx.SyncIntegLen = 4; rx.SyncThreshold = 3.0;  // fldigi defaults
    if (rx.Preset() < 0) throw std::runtime_error("modem setup failed");
    again = std::make_unique<Reread>(int(rx.BitsPerSymbol), contestia, int(rx.SymbolLength()), rx.Shape());
    rx.Found = [this](int64_t end, int64_t b) { found(end, b); };
#ifndef RX_ONLY
    tx.bContestia = contestia; tx.Tones = tones; tx.Bandwidth = bw; tx.SampleRate = tx.OutputSampleRate = kRate;
    tx.FirstCarrierMultiplier = rx.FirstCarrierMultiplier; tx.Reverse = 0;
    if (tx.Preset() < 0) throw std::runtime_error("modem setup failed");
    // As fldigi sends them: a quarter second each of the lowest and the highest edge, twice, so that others can see and tune the signal.
    for (double f : {centre - bw / 2., centre + bw / 2., centre - bw / 2., centre + bw / 2.}) for (int i = 0, n = kRate / 4, ramp = n / 8; i < n; i++) edges.push_back(std::cos(kTwoPi * f * i / kRate) * (.5 - .5 * std::cos(kTwoPi / 2 * std::min({1.0, double(i) / ramp, double(n - 1 - i) / ramp}))));
#endif
  }
#ifndef RX_ONLY
  std::vector<double> modulate(const std::string& text, std::vector<int>* starts = nullptr) override {
    std::vector<double> out = edges, buf(tx.MaxOutputLen);
    srand(1); tx.Preset(); tx.Start();                 // seeded, because it chooses phases with rand()
    size_t i = 0; bool stopped = false;
    while (tx.Running()) {
      while (i < text.size() && tx.GetReadReady() < tx.BitsPerSymbol) { if (starts) starts->push_back(int(out.size())); tx.PutChar(uint8_t(text[i++]) & 127); }
      if (i == text.size() && !stopped) { tx.Stop(); stopped = true; }
      int n = tx.Output(buf.data());
      if (n > 0) out.insert(out.end(), buf.begin(), buf.begin() + n);
    }
    for (size_t i = 0, n = std::min<size_t>(80, (out.size() - edges.size()) / 2); i < n; i++) { const double w = .5 - .5 * std::cos(kTwoPi / 2 * double(i) / double(n)); out[edges.size() + i] *= w; out[out.size() - 1 - i] *= w; }   // no click where the text meets the tones
    out.insert(out.end(), edges.begin(), edges.end()); return out;
  }
#endif
  std::string feed(const double* a, size_t n) override {
    std::string s; doubts.clear();
    for (size_t i = 0; i < n; i += 1024) { rx.Process(const_cast<double*>(a + i), std::min<size_t>(1024, n - i)); s += drain(); }
    return s;
  }
  std::string flush() override { doubts.clear(); rx.Flush(); return drain(); }
  bool active() const override { return locked && missed < 3; }
  void setSquelch(double x) override { openAt = x < .4 ? x * 10 : 4 + (x - .4) * 7.3; }
  double steady() const override { return active() ? std::clamp(.4 + .6 * std::log(level) / std::log(4.0), .1, 1.0) : 0; }
  double tuned() const override { return centre + offset; }
  double sure() const override { return active() ? proof : 0; }
};

#include "jtty.h"

// BPSK at 31.25 baud (rate 1) or 62.5 baud (rate 2).
class PskModem : public Modem {
  using C = std::complex<double>;
  static constexpr long kHold = 40;      // symbols; it takes about this long to notice that a signal has gone
  // Reading text: rather than settling each bit by itself, several readings of the last letters are followed side by side, each
  // with its own idea of the carrier's phase, and the likeliest wins. Only real letters are possible, so one bad bit costs less.
  struct Letter { unsigned char c; long from, at; double rival = 99; };   // rival: how much worse the best reading without this letter was
  struct Reading { double cost = 0; C ref = 0; unsigned code = 0; long from = 0; unsigned char last = ' '; bool junk = false; std::vector<Letter> text; };
  static bool in(const Letter& l, const std::vector<Letter>& t) { for (const Letter& o : t) if (o.c == l.c && o.at == l.at) return true; return false; }
  static void contest(Reading& won, const Reading& lost) { for (Letter& l : won.text) if (lost.cost - won.cost < l.rival && !in(l, lost.text)) l.rival = lost.cost - won.cost; }
  std::vector<Reading> readings{Reading()}; double noise = 1, power = 1; long symbols = 0; int accent = 0;
  struct Heard { double clear; bool open; } heard[256] = {};      // for each of the last symbols: how steady it was, 1 at best and about 0 for noise
  struct Codes { bool start[4096] = {}; short letter[4096]; Codes() { std::fill(letter, letter + 4096, short(-1)); for (int c = 0; c < 256; c++) { unsigned v = 0; for (const char* b = psk_varicode_encode((unsigned char)c); *b; b++) { v = v << 1 | unsigned(*b == '1'); if (v < 4096) start[v] = true; } if (v < 4096) letter[v] = short(c); } } };
  static const Codes& codes() { static const Codes c; return c; }
  // What a letter costs on top of its length, which already favours common ones.
  double rare(unsigned char last, unsigned char c) const {
    if (c >= 128) return 5; if (c < 32) return c == '\n' || c == '\r' ? 1 : 1e9; if (c == 127) return 1e9;
    double x = isalnum(c) || strchr(" .,?/-", c) ? 0 : strchr("'!:;()\"+=&@#", c) ? 1 : 3;
    if (islower(last) && (isupper(c) || isdigit(c))) x += 1.5;
    return x * prior;
  }
  void follow(C z) {
    // A strong signal shows its phase well enough to follow it quickly; in a weak one that would only follow the noise.
    power += (std::norm(z) - power) * .03; double k = drift * std::max(0.0, power / noise - 1), follows = std::max(slowest, (std::sqrt(k * k + 4 * k) - k) / 2);
    std::vector<Reading> next; next.reserve(readings.size() * 2);
    for (const Reading& h : readings) for (int bit = 0; bit < 2; bit++) {
      C want = bit ? h.ref : -h.ref; double miss = std::norm(z - want) / noise; double cost = h.cost + miss; unsigned code = h.code << 1 | unsigned(bit); bool junk = h.junk; unsigned char last = h.last, letter = 0;
      if (!h.code && !bit) code = 0;                                       // between letters
      else if ((code & 3) == 0) {
        int c = junk || (code >> 2) >= 4096 ? -1 : codes().letter[code >> 2];
        if (!junk) { if (c < 0) continue; double x = rare(last, (unsigned char)c); if (x > 1e6) continue; cost += x; last = letter = (unsigned char)c; }
        code = 0; junk = false;
      } else if (!junk) { unsigned body = bit ? code : code >> 1; if (body >= 4096 || !codes().start[body]) { junk = true; cost += 8; } }
      if (junk) code = code & 3 ? 1u << 13 | (code & 3) : code;
      Reading n; n.cost = cost; n.ref = want + follows * (z - want); n.code = code; n.from = h.code ? h.from : symbols; n.last = last; n.junk = junk; n.text = h.text; if (letter) n.text.push_back({letter, n.from, symbols});
      next.push_back(std::move(n));
    }
    std::sort(next.begin(), next.end(), [](const Reading& a, const Reading& b) { return a.cost < b.cost; });
    std::vector<Reading> kept;
    for (Reading& n : next) {
      bool same = false; for (Reading& k : kept) if (k.code == n.code && k.last == n.last && k.junk == n.junk && k.from == n.from) { contest(k, n); same = true; break; }
      if (!same) kept.push_back(std::move(n)); if (kept.size() >= size_t(breadth)) break;
    }
    if (kept.empty()) kept.push_back(Reading());
    double low = kept[0].cost, was = 1e300; for (const Reading& h : readings) was = std::min(was, h.cost);
    noise = std::max(1e-30, noise + (std::min(low - was, 8.0) * noise - noise) * .03); for (Reading& k : kept) k.cost -= low;
    readings = std::move(kept);
  }
  double clear(const Letter& l) const { double s = 0, end = 0; long n = 0; for (long i = std::max(l.from, l.at - 200); i <= l.at; i++, n++) s += heard[i & 255].clear; for (long i = l.at - 3; i <= l.at; i++) end += heard[i & 255].clear / 4; return std::min(s / std::max(1L, n), end); }
  void put(std::string& out, int c, bool doubtful) { if (c >= 128) { out += char(c < 192 ? 194 : 195); c = c < 192 ? c : c - 64; } out += char(c); doubts += doubtful ? '?' : '.'; }
  // Accented letters arrive as UTF-8 from newer programs and as single Latin-1 codes from older ones.
  void print(const Letter& l, std::string& out) {
    int c = l.c; bool doubtful = l.rival < doubtAt;
    if (accent) { int a = accent; accent = 0; if (c >= 128 && c < 192) { if (a == 195 || c >= 160) put(out, a == 195 ? c + 64 : c, doubtful); return; } put(out, a, doubtful); }
    if (c == 194 || c == 195) accent = c; else if (c >= 160 || c < 128) put(out, c, doubtful);
  }
  // The oldest letters of the likeliest reading are settled; readings that disagree with them are dropped.
  void settle(std::string& out) {
    while (!readings[0].text.empty() && symbols - readings[0].text[0].at > kHold) {
      Letter l = readings[0].text[0]; for (const Reading& h : readings) if (h.cost < l.rival && !in(l, h.text)) l.rival = h.cost;
      if (heard[l.at & 255].open) print(l, out);
      std::vector<Reading> kept; for (Reading& h : readings) if (!h.text.empty() && h.text[0].at == l.at && h.text[0].c == l.c) { h.text.erase(h.text.begin()); kept.push_back(std::move(h)); }
      readings = std::move(kept);
    }
  }
  void finish(std::string& out, bool all) {
    // Of the last ones, those up to two unclear ones in a row: a single doubtful letter among clear ones belongs to the message.
    const std::vector<Letter>& t = readings[0].text; size_t end = all ? t.size() : 0;
    for (size_t i = 0; !all && i < t.size() && i < end + 2; i++) if (clear(t[i]) > keepAt) end = i + 1;
    for (size_t i = 0; i < end; i++) if (heard[t[i].at & 255].open) print(t[i], out);
    Reading r = std::move(readings[0]); r.text.clear(); r.cost = 0; readings.clear(); readings.push_back(std::move(r));
  }
  static constexpr int kSteps = 16;      // receiver samples per symbol after decimation
  const int symlen, dec;
  const double centre;
  double freq, nco = 0, home;                          // home: moves along with a signal that drifts while it is being read
  C turn = 0, last = 0; double lean = 0; int wait = 0;  // where the power is, to tell a wrong lock
  std::vector<double> lp, mf;
  std::vector<C> d1, d2; size_t p1 = 0, p2 = 0; int count = 0;
  double sync[kSteps] = {}, clk = 0, quality = 0;
  C prev{1, 0}, avg = 0; unsigned shreg = 0; double proof = 0;
  std::vector<C> sq; size_t sqn = 0;                   // squared samples for the signal search
  static constexpr double kPull = 16;                  // search this many Hz either side

  // While nothing is locked, look for a PSK signal nearby. Squared PSK has a steady tone at twice
  // the tuning error.
  void search(C z) {
    if (quality > 0.4) { sqn = 0; return; }
    sq[sqn++ % sq.size()] = z * z;
    if (sqn < sq.size() || sqn % (sq.size() / 4)) return;
    double fs = kRate / dec, tot = 0, best = 0, bestF = 0;
    for (C v : sq) tot += std::norm(v);
    for (double f = home - kPull; f <= home + kPull; f += fs / sq.size() / 4) {
      C sum = 0, w = 1, step = std::polar(1.0, -kTwoPi * 2 * (f - freq) / fs);
      for (size_t i = 0; i < sq.size(); i++) { sum += sq[(sqn + i) % sq.size()] * w; w *= step; }
      if (std::norm(sum) > best) { best = std::norm(sum); bestF = f; }
    }
    if (best > searchAt * tot && std::fabs(bestF - freq) > 3) { freq = bestF; avg = 0; sqn = 0; }
  }

  static C fir(const std::vector<double>& h, std::vector<C>& d, size_t& p, C in, bool want) {
    d[p] = in; p = (p + 1) % d.size();
    if (!want) return 0;
    C s = 0; size_t k = p;
    for (double c : h) { s += c * d[k]; if (++k == d.size()) k = 0; }
    return s;
  }
  static void unity(std::vector<double>& h) { double s = 0; for (double x : h) s += x; for (double& x : h) x /= s; }

  void symbol(C z, std::string& out) {
    C diff = z * std::conj(prev); prev = z;
    double mag = std::abs(diff);
    bool bit = diff.real() > 0;                        // steady phase = 1, reversal = 0
    // Squaring removes the data, leaving twice the tuning error as an angle. Its averaged length is
    // near 1 for a clean signal and near 0 for noise, however far off tune we are.
    C u = mag > 1e-30 ? diff / mag : 0; avg += (u * u - avg) / 32.0;
    quality = std::abs(avg);
    if (quality > 0.3) {
      double step = std::arg(avg) / 2 / 16;            // correct 1/16 of the error per symbol
      freq += step * kRate / (kTwoPi * symlen);
      avg *= std::polar(1.0, -2 * step);
    }
    // A receiver half the symbol rate off sees phases just as steady, but reads nonsense. Then the signal's power is all to one side.
    lean += (std::arg(turn) * kRate / dec / kTwoPi - lean) / 24; turn = 0;
    const double half = kRate / symlen / 2;
    if (wait) wait--; else if (quality > .5 && proof < .5 && std::fabs(lean) > .75 * half) { freq += lean > 0 ? half : -half; lean = 0; wait = 24; }
    if (proof > 1.5 && quality > .5) home = std::clamp(freq, home - .1, home + .1); home = std::clamp(home, centre - 40, centre + 40);
    if (std::fabs(freq - home) > kPull + 2) { freq = home; avg = 0; }
    // `quality` takes about 30 symbols to notice that a signal has gone, so letters wait that long
    // (just over a second) and the ones made of noise are dropped when it does.
    symbols++;
    // Some stations stop dead after their last letter, so when a signal goes, the letters that were clear are kept.
    bool open = quality > (wasOpen ? closeAt : squelch); if (!open && wasOpen) finish(out, false); wasOpen = open;
    heard[symbols & 255] = {quality > 0 ? (u * u * std::conj(avg)).real() / quality : 0, open};
    follow(z); if (open) settle(out); else if (readings[0].text.size() > 8) finish(out, false);
    shreg = shreg << 1 | unsigned(bit);
    if ((shreg & 3) == 0) {
      int c = psk_varicode_decode(shreg >> 2);
      // Real text is made of valid letters, mostly common ones. Other signals make few, or endless short ones (t, e, space).
      if (shreg >> 2) proof = c <= 0 || c > 126 || quality <= squelch ? std::max(0.0, proof - .5) : std::min(3.0, proof + (strchr("te ", c) ? .02 : isalnum(c) || strchr(".,?/-\r\n", c) ? .17 : -.3));
      shreg = 0;
    }
  }
 public:
  // Text starts when a signal is this steady, and carries on through a fade until it is less than closeAt.
  double doubtAt = 2;                                  // marks about 95 of 100 wrong letters; a third to a half of those marked are wrong
  double squelch = 0.4, searchAt = 40, keepAt = .6, drift = .3, slowest = .3, closeAt = .3, prior = 1; int breadth = 32; bool wasOpen = false;
  PskModem(double centre_, int rate = 1, double mfWidth = 1.25)
      : symlen(256 / rate), dec(symlen / kSteps), centre(centre_), freq(centre_), home(centre_) {
    int n = 8 * dec + 1; double fc = 1.6 / symlen;     // anti-alias low-pass before decimation
    for (int i = 0; i < n; i++) {
      double t = i - n / 2, x = kTwoPi * fc * t;
      lp.push_back((t == 0 ? 1 : std::sin(x) / x) * (0.54 + 0.46 * std::cos(kTwoPi * t / n)));
    }
    int m = int(mfWidth * kSteps) | 1;                 // smooth pulse filter
    for (int i = 0; i < m; i++) mf.push_back(1 + std::cos(kTwoPi * (i - m / 2) / (m + 1)));
    unity(lp); unity(mf); d1.resize(lp.size()); d2.resize(mf.size()); sq.resize(32 * kSteps);
  }
#ifndef RX_ONLY
  std::vector<double> modulate(const std::string& text, std::vector<int>* starts = nullptr) override {
    std::string bits(32, '0');                         // reversals so the receiver can lock
    for (unsigned char c : text) { if (starts) starts->push_back(int(bits.size()) * symlen); bits += psk_varicode_encode(c); bits += "00"; }
    bits.append(32, '1');
    std::vector<double> out; double ph = 0, a = 1;
    for (char b : bits) {
      double nxt = b == '0' ? -a : a;
      for (int i = 0; i < symlen; i++) {
        double w = 0.5 + 0.5 * std::cos(kTwoPi / 2 * i / symlen);
        out.push_back((a * w + nxt * (1 - w)) * std::cos(ph));
        ph = std::fmod(ph + kTwoPi * centre / kRate, kTwoPi);
      }
      a = nxt;
    }
    return out;
  }
#endif
  std::string feed(const double* x, size_t n) override {
    std::string out; doubts.clear();
    for (size_t i = 0; i < n; i++) {
      bool take = ++count == dec; if (take) count = 0;
      C z = fir(lp, d1, p1, x[i] * std::polar(1.0, -nco), take);
      nco = std::fmod(nco + kTwoPi * freq / kRate, kTwoPi);
      if (!take) continue;
      search(z); turn += z * std::conj(last); last = z;
      z = fir(mf, d2, p2, z, true);
      int k = int(clk) % kSteps;                       // symbol timing, same method as fldigi
      sync[k] = 0.8 * sync[k] + 0.2 * std::abs(z);
      double s = 0, t = 0;
      for (int j = 0; j < kSteps / 2; j++) { s += sync[j] - sync[j + kSteps / 2]; t += sync[j] + sync[j + kSteps / 2]; }
      clk += 1 - (t > 0 ? s / t / 5 : 0);
      if (clk < 0) clk += kSteps;
      if (clk >= kSteps) { clk -= kSteps; symbol(z, out); }
    }
    return out;
  }
  bool active() const override { return quality > .4; }
  void setSquelch(double x) override { squelch = x; closeAt = x * .75; }
  double steady() const override { return std::min(1.0, quality); }
  double tuned() const override { return freq; }
  double sure() const override { return quality > squelch ? proof : 0; }
  std::string flush() override { std::string s; doubts.clear(); if (wasOpen) finish(s, true); return s; }
};

#include "tones.h"
#include "more.h"

inline std::unique_ptr<Modem> makeModem(const std::string& mode, double centre) {
  int tones, bw;
  if (mode == "PSK31") return std::make_unique<PskModem>(centre, 1);
  if (mode == "JTTY") return std::make_unique<JttyModem>(centre);
  for (int r = 2; r <= 16; r *= 2) if (mode == std::vector<std::string>{"PSK63", "PSK125", "PSK250", "PSK500"}[size_t(std::log2(r) - 1)]) return std::make_unique<PskModem>(centre, r);
  for (int r = 1; r <= 8; r *= 2) if (mode == std::vector<std::string>{"QPSK31", "QPSK63", "QPSK125", "QPSK250"}[size_t(std::log2(r))]) return std::make_unique<QpskModem>(centre, r);
  if (mode == "RTTY-45") return std::make_unique<RttyModem>(45.45, 170, centre);
  if (mode == "RTTY-50") return std::make_unique<RttyModem>(50, 170, centre);
  if (mode == "RTTY-75") return std::make_unique<RttyModem>(75, 170, centre);
  char length = 0; if (sscanf(mode.c_str(), "MT63-%d%c", &bw, &length) == 2) return std::make_unique<Mt63Modem>(bw, length == 'L', centre);
  if (sscanf(mode.c_str(), "Olivia-%d/%d", &tones, &bw) == 2) return std::make_unique<MfskModem>(tones, bw, centre, false);
  if (sscanf(mode.c_str(), "Contestia-%d/%d", &tones, &bw) == 2) return std::make_unique<MfskModem>(tones, bw, centre, true);
  // Names and numbers as in fldigi, whose sample rate for a mode is 8000, 11025, 12000 or 16000.
  struct Mfsk { const char* name; double symbol; int bits, depth, preamble; };
  for (const Mfsk& m : {Mfsk{"MFSK-4", 2048 / 8000., 5, 5, 107}, {"MFSK-8", 1024 / 8000., 5, 5, 107}, {"MFSK-11", 1024 / 11025., 4, 10, 107}, {"MFSK-16", 512 / 8000., 4, 10, 107}, {"MFSK-22", 512 / 11025., 4, 10, 107},
                        {"MFSK-31", 256 / 8000., 3, 10, 107}, {"MFSK-32", 256 / 8000., 4, 10, 107}, {"MFSK-64", 128 / 8000., 4, 10, 180}, {"MFSK-128", 64 / 8000., 4, 20, 214}}) if (mode == m.name) return std::make_unique<MfskTones>(m.symbol, m.bits, m.depth, m.preamble, centre);
  struct Step { const char* name; double symbol; int spread; bool strong; };
  for (const Step& m : {Step{"THOR-4", 2048 / 8000., 2, false}, {"THOR-5", 2048 / 11025., 2, false}, {"THOR-8", 1024 / 8000., 2, false}, {"THOR-11", 1024 / 11025., 1, false}, {"THOR-16", 512 / 8000., 1, false}, {"THOR-22", 512 / 11025., 1, false},
                        {"THOR-25x4", 320 / 8000., 4, true}, {"THOR-50x1", 160 / 8000., 1, true}, {"THOR-50x2", 160 / 8000., 2, true}, {"THOR-100", 80 / 8000., 1, true}}) if (mode == m.name) return std::make_unique<ThorModem>(m.symbol, m.spread, m.strong, centre);
  for (const Step& m : {Step{"DominoEX-4", 2048 / 8000., 2}, {"DominoEX-5", 2048 / 11025., 2}, {"DominoEX-8", 1024 / 8000., 2}, {"DominoEX-11", 1024 / 11025., 1}, {"DominoEX-16", 512 / 8000., 1}, {"DominoEX-22", 512 / 11025., 1},
                        {"DominoEX-44", 256 / 11025., 2}, {"DominoEX-88", 128 / 11025., 1}}) if (mode == m.name) return std::make_unique<DominoModem>(m.symbol, m.spread, centre);
  struct Fsq { const char* name; double symbol; bool ifkp; };                    // FSQ's speeds are nominal: "4.5" sends 3.9 tones a second
  for (const Fsq& m : {Fsq{"FSQ-2", 6144 / 12000., false}, {"FSQ-3", 4096 / 12000., false}, {"FSQ-4.5", 3072 / 12000., false}, {"FSQ-6", 2048 / 12000., false}, {"IFKP-0.5", 8192 / 16000., true}, {"IFKP-1", 4096 / 16000., true}, {"IFKP-2", 2048 / 16000., true}}) if (mode == m.name) return std::make_unique<FsqModem>(m.symbol, 3 * (m.ifkp ? 16000 : 12000) / 4096., m.ifkp, centre);
  throw std::runtime_error("unknown mode " + mode);
}

/** The width of a signal in this mode, in Hz: where 99% of its power is. */
inline double span(const std::string& m) {
  static const std::map<std::string, double> known = {{"PSK31", 45}, {"PSK63", 90}, {"PSK125", 180}, {"PSK250", 360}, {"PSK500", 720}, {"QPSK31", 45}, {"QPSK63", 90}, {"QPSK125", 180}, {"QPSK250", 360}, {"RTTY-45", 250}, {"RTTY-50", 250}, {"RTTY-75", 260}, {"JTTY", 125},
    {"MFSK-4", 125}, {"MFSK-8", 250}, {"MFSK-11", 175}, {"MFSK-16", 250}, {"MFSK-22", 350}, {"MFSK-31", 255}, {"MFSK-32", 500}, {"MFSK-64", 1000}, {"MFSK-128", 2000}, {"THOR-4", 140}, {"THOR-5", 190}, {"THOR-8", 280}, {"THOR-11", 200}, {"THOR-16", 280}, {"THOR-22", 390}, {"THOR-25x4", 1750}, {"THOR-50x1", 900}, {"THOR-50x2", 1750}, {"THOR-100", 1800},
    {"DominoEX-4", 140}, {"DominoEX-5", 190}, {"DominoEX-8", 280}, {"DominoEX-11", 200}, {"DominoEX-16", 285}, {"DominoEX-22", 390}, {"DominoEX-44", 1550}, {"DominoEX-88", 1600}};
  auto k = known.find(m); if (k != known.end()) return k->second; if (m[0] == 'F') return 285; if (m[0] == 'I') return 380;
  size_t cut = m.find(m[0] == 'M' ? '-' : '/'); return cut == std::string::npos ? 250 : atof(m.c_str() + cut + 1);
}

#include "rsid.h"
#include "scan.h"
