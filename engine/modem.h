// Ragchew modem engine: audio in, text out, and back. No GUI, sound card or radio code.
// GPL-3.0, because it builds on fldigi's modem sources.
#pragma once
#include <cmath>
#include <complex>
#include <cstdint>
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
  virtual std::vector<double> modulate(const std::string& text) = 0;  // whole transmission
  virtual std::string feed(const double* audio, size_t n) = 0;        // newly decoded text
  virtual std::string flush() { return ""; }                          // text still in the pipe
};

// Olivia and Contestia share one codec.
class MfskModem : public Modem {
  MFSK_Transmitter<double> tx;
  MFSK_Receiver<double> rx;
  // The decoder prints junk now and then on empty noise. Hold its text back until the signal is
  // convincing, then release the most recent part so the start of a message is not lost.
  bool open = false; std::string held;
  std::string drain() {
    std::string s; uint8_t c;
    while (rx.GetChar(c) > 0) if (c >= 32 || c == '\n' || c == '\r') s += char(c);
    double q = rx.SignalToNoiseRatio();
    if (!open && q >= openAt) { open = true; s = held + s; held.clear(); }
    else if (open && q < 3.0) { open = false; return s; }  // this text was decoded before the signal went
    if (open) return s;
    held += s;
    size_t keep = 4 * rx.BitsPerSymbol;                // four blocks, the decoder's averaging time
    if (held.size() > keep) held.erase(0, held.size() - keep);
    return "";
  }
 public:
  double openAt = 4.0;
  MfskModem(int tones, int bw, double centre, bool contestia) {
    // fldigi places the two modes' lowest tone slightly differently; match it for interoperability.
    double half = contestia ? bw / 2.0 : bw * (1.0 - 0.5 / tones) / 2.0;
    tx.bContestia = rx.bContestia = contestia;
    tx.Tones = rx.Tones = tones;
    tx.Bandwidth = rx.Bandwidth = bw;
    tx.SampleRate = tx.OutputSampleRate = rx.SampleRate = rx.InputSampleRate = kRate;
    tx.FirstCarrierMultiplier = rx.FirstCarrierMultiplier = float((centre - half) / 500.0);
    tx.Reverse = rx.Reverse = 0;
    rx.SyncMargin = 8; rx.SyncIntegLen = 4; rx.SyncThreshold = 3.0;  // fldigi defaults
    if (tx.Preset() < 0 || rx.Preset() < 0) throw std::runtime_error("modem setup failed");
  }
  std::vector<double> modulate(const std::string& text) override {
    std::vector<double> out, buf(tx.MaxOutputLen);
    tx.Preset(); tx.Start();
    size_t i = 0; bool stopped = false;
    while (tx.Running()) {
      while (i < text.size() && tx.GetReadReady() < tx.BitsPerSymbol) tx.PutChar(uint8_t(text[i++]) & 127);
      if (i == text.size() && !stopped) { tx.Stop(); stopped = true; }
      int n = tx.Output(buf.data());
      if (n > 0) out.insert(out.end(), buf.begin(), buf.begin() + n);
    }
    return out;
  }
  std::string feed(const double* a, size_t n) override {
    std::string s;
    for (size_t i = 0; i < n; i += 1024) { rx.Process(const_cast<double*>(a + i), std::min<size_t>(1024, n - i)); s += drain(); }
    return s;
  }
  std::string flush() override { rx.Flush(); return drain(); }
};

// BPSK at 31.25 baud (rate 1) or 62.5 baud (rate 2).
class PskModem : public Modem {
  using C = std::complex<double>;
  static constexpr int kSteps = 16;      // receiver samples per symbol after decimation
  const int symlen, dec;
  const double centre;
  double freq, nco = 0;
  std::vector<double> lp, mf;
  std::vector<C> d1, d2; size_t p1 = 0, p2 = 0; int count = 0;
  double sync[kSteps] = {}, clk = 0, quality = 0;
  C prev{1, 0}, avg = 0; unsigned shreg = 0;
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
    shreg = shreg << 1 | unsigned(bit);
    if ((shreg & 3) == 0) {
      int c = psk_varicode_decode(shreg >> 2);
      if (c > 0 && quality > squelch && (c >= 32 || c == '\n' || c == '\r')) out += char(c);
      shreg = 0;
    }
  }
 public:
  double squelch = 0.4, searchAt = 40;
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
  std::vector<double> modulate(const std::string& text) override {
    std::string bits(32, '0');                         // reversals so the receiver can lock
    for (unsigned char c : text) { bits += psk_varicode_encode(c); bits += "00"; }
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
};

inline std::unique_ptr<Modem> makeModem(const std::string& mode, double centre) {
  int tones, bw;
  if (mode == "PSK31") return std::make_unique<PskModem>(centre, 1);
  if (mode == "PSK63") return std::make_unique<PskModem>(centre, 2);
  if (sscanf(mode.c_str(), "Olivia-%d/%d", &tones, &bw) == 2) return std::make_unique<MfskModem>(tones, bw, centre, false);
  if (sscanf(mode.c_str(), "Contestia-%d/%d", &tones, &bw) == 2) return std::make_unique<MfskModem>(tones, bw, centre, true);
  throw std::runtime_error("unknown mode " + mode);
}
