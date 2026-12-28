// Ragchew modem engine: audio in, text out, and back. No GUI, sound card or radio code.
// GPL-3.0, because it builds on fldigi's modem sources.
// Define RX_ONLY to leave out everything that makes a signal.
#pragma once
#include <cmath>
#include <complex>
#include <cstring>
#include <map>
#include <cstdint>
#include <deque>
#include <memory>
#include <stdexcept>
#include <string>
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
  virtual double sure() const { return active() ? 1 : 0; }            // 1 or more: certain this is the right mode; 0: no sign of it
};

// Olivia and Contestia share one codec.
class MfskModem : public Modem {
#ifndef RX_ONLY
  MFSK_Transmitter<double> tx;
#endif
  MFSK_Receiver<double> rx;
  // The decoder prints junk now and then on empty noise, and always in the few blocks around a
  // message, because it averages over four blocks. So text waits in `held` until the signal is
  // convincing, and weak blocks are shown only when a strong one follows: real fades survive,
  // while the junk before the first strong block and after the last one is dropped.
  bool open = false, begun = false; double peak = 0;   // begun: a strong block has been seen
  struct Block { std::string text; double own; bool strong; };
  std::deque<Block> held; double proof = 0, offset = 0; const double centre;
  std::string drain() {
    std::string out;
    while (!rx.Blocks.empty()) {
      auto b = rx.Blocks.front(); rx.Blocks.pop_front();
      if (b.Own >= 5) offset = rx.FrequencyOffset();                   // on noise it wanders
      std::string s; uint8_t c;
      for (size_t i = 0; i < rx.BitsPerSymbol && rx.GetChar(c) > 0; i++) if (c >= 32 || c == '\n' || c == '\r') s += char(c);
      peak = std::max(b.SNR, open ? peak : 0);
      proof = b.Own >= 5 ? proof + std::min(b.Own, 12.0) / 14 : proof * .5;   // two strong blocks in a row, or three fair ones
      held.push_back({s, b.Own, b.Own >= std::min(4.7, std::max(3.3, 0.6 * peak))});
      if (!open) {
        if (held.size() > 4) held.pop_front();
        if (b.SNR < openAt) continue;
        open = true;
      }
      // The detector settles on the loudest noise until a signal starts, so a middling first block
      // counts only if the block after it is not far stronger.
      while (!begun && !held.empty()) {
        const Block& f = held.front();
        bool doubtful = f.own < 6;
        if (f.strong && doubtful && held.size() == 1) break;
        if (f.strong && !(doubtful && held[1].own > 1.6 * f.own)) begun = true; else held.pop_front();
      }
      if (!begun) continue;
      if (!held.empty() && (held.back().strong || held.size() > 8)) { for (auto& h : held) out += h.text; held.clear(); }
    }
    if (open && rx.SignalToNoiseRatio() < 3.0) { open = begun = false; held.clear(); }
    return out;
  }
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
#ifndef RX_ONLY
    tx.bContestia = contestia; tx.Tones = tones; tx.Bandwidth = bw; tx.SampleRate = tx.OutputSampleRate = kRate;
    tx.FirstCarrierMultiplier = rx.FirstCarrierMultiplier; tx.Reverse = 0;
    if (tx.Preset() < 0) throw std::runtime_error("modem setup failed");
#endif
  }
#ifndef RX_ONLY
  std::vector<double> modulate(const std::string& text, std::vector<int>* starts = nullptr) override {
    std::vector<double> out, buf(tx.MaxOutputLen);
    srand(1); tx.Preset(); tx.Start();                 // seeded, because it chooses phases with rand()
    size_t i = 0; bool stopped = false;
    while (tx.Running()) {
      while (i < text.size() && tx.GetReadReady() < tx.BitsPerSymbol) { if (starts) starts->push_back(int(out.size())); tx.PutChar(uint8_t(text[i++]) & 127); }
      if (i == text.size() && !stopped) { tx.Stop(); stopped = true; }
      int n = tx.Output(buf.data());
      if (n > 0) out.insert(out.end(), buf.begin(), buf.begin() + n);
    }
    return out;
  }
#endif
  std::string feed(const double* a, size_t n) override {
    std::string s;
    for (size_t i = 0; i < n; i += 1024) { rx.Process(const_cast<double*>(a + i), std::min<size_t>(1024, n - i)); s += drain(); }
    return s;
  }
  std::string flush() override { rx.Flush(); return drain(); }
  bool active() const override { return open; }
  double tuned() const override { return centre + offset; }
  double sure() const override { return open ? proof : 0; }
};

#include "jtty.h"

// BPSK at 31.25 baud (rate 1) or 62.5 baud (rate 2).
class PskModem : public Modem {
  using C = std::complex<double>;
  static constexpr long kHold = 26;      // symbols
  struct Letter { char c; long at; double clear; };   // clear: how steady its own symbols were, 1 at best and about 0 for noise
  std::deque<Letter> held; long symbols = 0; double steady = 0, recent[4] = {}; int bits = 0;
  static constexpr int kSteps = 16;      // receiver samples per symbol after decimation
  const int symlen, dec;
  const double centre;
  double freq, nco = 0;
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
    for (double f = centre - kPull; f <= centre + kPull; f += fs / sq.size() / 4) {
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
    if (mag < 1e-30) return;
    bool bit = diff.real() > 0;                        // steady phase = 1, reversal = 0
    // Squaring removes the data, leaving twice the tuning error as an angle. Its averaged length is
    // near 1 for a clean signal and near 0 for noise, however far off tune we are.
    C u = diff / mag; avg += (u * u - avg) / 32.0;
    quality = std::abs(avg);
    if (quality > 0.3) {
      double step = std::arg(avg) / 2 / 16;            // correct 1/16 of the error per symbol
      freq += step * kRate / (kTwoPi * symlen);
      avg *= std::polar(1.0, -2 * step);
    }
    if (std::fabs(freq - centre) > kPull + 2) { freq = centre; avg = 0; }
    // `quality` takes about 30 symbols to notice that a signal has gone, so letters wait that long
    // (under a second) and the ones made of noise are dropped when it does.
    symbols++;
    // Some stations stop dead after their last letter, so when a signal goes, the letters that were clear are kept.
    if (quality <= squelch) { while (!held.empty() && held.front().clear > keepAt) { out += held.front().c; held.pop_front(); } held.clear(); }
    while (!held.empty() && symbols - held.front().at > kHold) { out += held.front().c; held.pop_front(); }
    { double k = quality > 0 ? (u * u * std::conj(avg)).real() / quality : 0; steady += k; recent[bits++ & 3] = k; }
    shreg = shreg << 1 | unsigned(bit);
    if ((shreg & 3) == 0) {
      int c = psk_varicode_decode(shreg >> 2);
      // Real text is made of valid letters, mostly common ones. Other signals make few, or endless short ones (t, e, space).
      if (shreg >> 2) proof = c <= 0 || c > 126 || quality <= squelch ? std::max(0.0, proof - .5) : std::min(3.0, proof + (strchr("te ", c) ? .02 : isalnum(c) || strchr(".,?/-\r\n", c) ? .17 : -.3));
      if (c > 0 && quality > squelch && (c >= 32 || c == '\n' || c == '\r')) held.push_back({char(c), symbols, std::min(steady / bits, (recent[0] + recent[1] + recent[2] + recent[3]) / 4)});
      shreg = 0; steady = 0; bits = 0;
    }
  }
 public:
  double squelch = 0.4, searchAt = 40, keepAt = .6;
  PskModem(double centre_, int rate = 1, double mfWidth = 1.25)
      : symlen(256 / rate), dec(symlen / kSteps), centre(centre_), freq(centre_) {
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
    std::string out;
    for (size_t i = 0; i < n; i++) {
      bool take = ++count == dec; if (take) count = 0;
      C z = fir(lp, d1, p1, x[i] * std::polar(1.0, -nco), take);
      nco = std::fmod(nco + kTwoPi * freq / kRate, kTwoPi);
      if (!take) continue;
      search(z);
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
  bool active() const override { return quality > squelch; }
  double tuned() const override { return freq; }
  double sure() const override { return quality > squelch ? proof : 0; }
  std::string flush() override { std::string s; for (auto& h : held) s += h.c; held.clear(); return s; }
};

inline std::unique_ptr<Modem> makeModem(const std::string& mode, double centre) {
  int tones, bw;
  if (mode == "PSK31") return std::make_unique<PskModem>(centre, 1);
  if (mode == "JTTY") return std::make_unique<JttyModem>(centre);
  if (mode == "PSK63") return std::make_unique<PskModem>(centre, 2);
  if (sscanf(mode.c_str(), "Olivia-%d/%d", &tones, &bw) == 2) return std::make_unique<MfskModem>(tones, bw, centre, false);
  if (sscanf(mode.c_str(), "Contestia-%d/%d", &tones, &bw) == 2) return std::make_unique<MfskModem>(tones, bw, centre, true);
  throw std::runtime_error("unknown mode " + mode);
}

#include "scan.h"
