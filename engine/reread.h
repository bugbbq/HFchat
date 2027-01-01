// A second, closer look at each Olivia or Contestia block. The receiver in jalocha/pj_mfsk.h finds a signal and lines up with it
// to the nearest quarter symbol and quarter tone. Here the block's own audio is measured again with a finer line-up, each tone is
// weighed by how likely it is given the noise, and the letters of a block, which share every tone, help each other over a few rounds.
#pragma once
#include <algorithm>
#include <cmath>
#include <complex>
#include <cstdint>
#include <string>
#include <vector>

class Reread {
  using V = std::vector<float>;
  static constexpr int kT = 2, kF = 2, kGrid = (2 * kT + 1) * (2 * kF + 1);
  const int bits, tones, symbols, len, sep; const bool contestia;
  std::vector<float> window; std::vector<double> prior;
  static double lnI0(double x) { return x < 3 ? std::log1p(x * x / 4 * (1 + x * x / 16 * (1 + x * x / 36 * (1 + x * x / 64)))) : x - .5 * std::log(2 * M_PI * x) + std::log1p(1 / (8 * x)); }
  static void walsh(double* a, int n) { for (int h = 1; h < n; h *= 2) for (int i = 0; i < n; i += 2 * h) for (int j = i; j < i + h; j++) { double x = a[j], y = a[j + h]; a[j] = x + y; a[j + h] = x - y; } }
  static void signs(double* a, int n) { for (int i = 1; i < n; i++) if (__builtin_popcount(i) & 1) a[i] = -a[i]; }   // as FHT() in pj_fht.h numbers them
  // Energy of every tone in every symbol of the block whose last symbol ends at sample `end`. The window is the same on both sides of
  // its middle, so each pair of samples there is added up once for all tones, which halves the work.
  template <class H> void measure(const H& at, int64_t end, double bin, V& e) const {
    e.assign(symbols * tones, 0); const int half = len / 2;
    V even(symbols * half), odd(symbols * half), co(half), si(half);
    for (int k = 0; k < symbols; k++) {
      const float* a = at(end - int64_t(symbols - 1 - k) * sep - len); if (!a) continue;
      float *u = &even[k * half], *v = &odd[k * half]; u[0] = a[half] * window[half];
      for (int i = 1; i < half; i++) { const float x = a[half + i] * window[half + i], y = a[half - i] * window[half - i]; u[i] = x + y; v[i] = x - y; }
    }
    for (int f = 0; f < tones; f++) {
      const double w = 2 * M_PI * (bin + 2 * f) / len; const std::complex<double> r = std::polar(1.0, w); std::complex<double> p = 1;
      for (int i = 0; i < half; i++) { co[i] = float(p.real()); si[i] = float(p.imag()); p *= r; }
      for (int k = 0; k < symbols; k++) {
        const float *u = &even[k * half], *v = &odd[k * half]; float re[4] = {}, im[4] = {};
        for (int i = 0; i + 3 < half; i += 4) for (int j = 0; j < 4; j++) { re[j] += u[i + j] * co[i + j]; im[j] += v[i + j] * si[i + j]; }
        const float x = re[0] + re[1] + re[2] + re[3], y = im[0] + im[1] + im[2] + im[3]; e[k * tones + f] = x * x + y * y;
      }
    }
  }
 public:
  struct Result { std::string text; std::vector<float> sure; double stand = 0; };
  Reread(int bits_, bool contestia_, int len_, const double* shape) : bits(bits_), tones(1 << bits_), symbols(contestia_ ? 32 : 64), len(len_), sep(len_ / 2), contestia(contestia_), window(len_), prior(2 * symbols) {
    for (int i = 0; i < len; i++) window[i] = float(shape[i]);
    for (int c = 0; c < 2 * symbols; c++) prior[c] = contestia || c == 0 || c == 8 || c == 10 || c == 13 || (c >= 32 && c < 127) ? 0 : -8;
  }
  // The letters of one block from its tone energies.
  Result letters(const V& e, int rounds) const {
    const int S = symbols; const uint64_t scramble = contestia ? 0xEDB88320ULL : 0xE257E6D0291574ECULL; const int shift = contestia ? 5 : 13;
    std::vector<double> post(S * tones, 1.0 / tones), ll(S * tones), in(S * bits), ext(S * bits, 0.0), a(S);
    double total = 0; for (float x : e) total += x;
    Result out; out.text.assign(bits, 0); out.sure.assign(bits, 0);
    std::vector<double> peak(S); for (int k = 0; k < S; k++) { double m = 0; for (int t = 0; t < tones; t++) m = std::max(m, double(e[k * tones + t])); peak[k] = m; }
    // starting guess: the noise is what is left without the loudest tone of each symbol
    double noise = 0, sig = 0; for (double p : peak) sig += p; noise = (total - sig) / (S * (tones - 1)) * 1.25 + 1e-30; sig = std::max(sig / S - noise, noise);
    std::vector<double> amp(S, sig);
    for (int round = 0; round < rounds; round++) {
      for (int k = 0; k < S; k++) for (int t = 0; t < tones; t++) ll[k * tones + t] = lnI0(2 * std::sqrt(amp[k] * e[k * tones + t]) / noise);
      // tones to bits, given what the other letters say
      for (int k = 0; k < S; k++) {
        double best[8][2]; for (auto& b : best) b[0] = b[1] = 0; double lp[256], top = -1e99;
        for (int t = 0; t < tones; t++) { int s = 0; for (int g = t; g; g >>= 1) s ^= g; double x = ll[k * tones + t]; for (int b = 0; b < bits; b++) x += (s >> b & 1 ? -.5 : .5) * ext[k * bits + b]; lp[t] = x; top = std::max(top, x); }
        double sum = 0; for (int t = 0; t < tones; t++) { double p = std::exp(lp[t] - top); post[k * tones + t] = p; sum += p; int s = 0; for (int g = t; g; g >>= 1) s ^= g; for (int b = 0; b < bits; b++) best[b][s >> b & 1] += p; }
        for (int t = 0; t < tones; t++) post[k * tones + t] /= sum;
        for (int b = 0; b < bits; b++) in[k * bits + b] = std::clamp(std::log((best[b][0] + 1e-12) / (best[b][1] + 1e-12)) - ext[k * bits + b], -12.0, 12.0);
      }
      // bits to letters, and back
      for (int c = 0; c < bits; c++) {
        auto flip = [&](int k) { return scramble >> ((c * shift + k) & (S - 1)) & 1; };
        for (int k = 0; k < S; k++) { double x = in[k * bits + (c + k) % bits]; a[k] = flip(k) ? -x : x; }
        walsh(a.data(), S); signs(a.data(), S);
        double top = -1e99; int pick = 0; std::vector<double> p(2 * S);
        for (int i = 0; i < S; i++) { p[i] = a[i] / 2 + prior[i]; p[i + S] = -a[i] / 2 + prior[i + S]; }
        for (int i = 0; i < 2 * S; i++) if (p[i] > top) top = p[i], pick = i;
        double sum = 0; for (double& x : p) sum += x = std::exp(x - top);
        out.text[c] = char(pick); out.sure[c] = float(1 / sum);
        for (int i = 0; i < S; i++) a[i] = (p[i] - p[i + S]) / sum;
        signs(a.data(), S); walsh(a.data(), S);
        for (int k = 0; k < S; k++) { const int j = k * bits + (c + k) % bits; double m = std::clamp(a[k], -.99999, .99999), x = std::log((1 + m) / (1 - m)); ext[j] = std::clamp((flip(k) ? -x : x) - in[j], -8.0, 8.0); }
      }
      // how loud the signal and the noise are, following fades over a few symbols
      double n = 0; std::vector<double> s(S); for (int k = 0; k < S; k++) { double tot = 0, x = 0; for (int t = 0; t < tones; t++) { tot += e[k * tones + t]; x += post[k * tones + t] * e[k * tones + t]; } s[k] = x; n += tot - x; }
      noise = n / (S * (tones - 1)) + 1e-30;
      for (int k = 0; k < S; k++) { double x = 0, w = 0; for (int j = std::max(0, k - 12); j <= std::min(S - 1, k + 12); j++) { double g = 1 - std::abs(j - k) / 13.0; x += g * s[j]; w += g; } amp[k] = std::max(x / w - noise, noise * .1); }
    }
    return out;
  }
  // How well a block of tones hangs together, for comparing line-ups.
  double fit(const V& e) const {
    const int S = symbols; const uint64_t scramble = contestia ? 0xEDB88320ULL : 0xE257E6D0291574ECULL; const int shift = contestia ? 5 : 13; std::vector<double> in(S * bits), a(S); double sum = 0;
    for (int k = 0; k < S; k++) { double tot = 1e-30; for (int t = 0; t < tones; t++) tot += double(e[k * tones + t]) * e[k * tones + t];
      for (int t = 0; t < tones; t++) { int s = 0; for (int g = t; g; g >>= 1) s ^= g; double x = double(e[k * tones + t]) * e[k * tones + t] / tot; for (int b = 0; b < bits; b++) in[k * bits + b] += s >> b & 1 ? -x : x; } }
    for (int c = 0; c < bits; c++) { for (int k = 0; k < S; k++) { double x = in[k * bits + (c + k) % bits]; a[k] = scramble >> ((c * shift + k) & (S - 1)) & 1 ? -x : x; } walsh(a.data(), S); double m = 0; for (double x : a) m = std::max(m, std::abs(x)); sum += m * m; }
    return sum;
  }
  // How far the tones of these letters stand out from the others, in standard deviations. Noise read as letters stays under need().
  // `known`: the block before it was good, so it is judged less strictly.
  double stand(const V& e, const std::string& text, bool known) const {
    const uint64_t scramble = contestia ? 0xEDB88320ULL : 0xE257E6D0291574ECULL; const int S = symbols, shift = contestia ? 5 : 13; double sum = 0, most = 0;
    for (int k = 0; k < S; k++) {
      int s = 0; for (int c = 0; c < bits; c++) { const int v = uint8_t(text[c]), i = v & (S - 1); bool minus = (__builtin_popcount(i & k) + __builtin_popcount(i) + (v >= S) + int(scramble >> ((c * shift + k) & (S - 1)) & 1)) & 1; s |= int(minus) << ((c + k) % bits); }
      double tot = 1e-30, top = 0; for (int t = 0; t < tones; t++) { tot += e[k * tones + t]; top = std::max<double>(top, e[k * tones + t]); } most += top / tot; sum += e[k * tones + (s ^ (s >> 1))] / tot;
    }
    const double part = sum / S - 1.0 / tones, all = most / S - 1.0 / tones;
    // Another mode's tones can fit in part, however strong it is. The real thing accounts for nearly all of the loudest tones, or in heavy noise for about half.
    double quiet = 0; for (int i = 1; i <= tones; i++) quiet += 1.0 / i / tones;           // the loudest tone's usual share of plain noise
    const double low = (contestia ? .48 : .4) + (bits == 2 ? .12 : 0), wanted = low + (.7 - low) * std::clamp((most / S - quiet) / .15, 0.0, 1.0);
    return part / std::sqrt((tones - 1.0) / (double(tones) * tones * (tones + 1)) / S) * (part < wanted * all * (known ? .8 : 1) ? .3 : 1);
  }
  double need() const { return contestia ? 3.9 + 1.4 * bits : 4.6 + bits; }   // measured: about 1 block of noise in 1000 gets past this
  static constexpr int kSpots = kGrid;
  double dt(int g) const { return (g / (2 * kF + 1) - kT) * sep / 8; }
  double df(int g) const { return (g % (2 * kF + 1) - kF) * .25; }
  int64_t block() const { return int64_t(symbols) * sep; }
  /** Adds how well each line-up suits the block ending at `end` to `score`. `at(sample)` gives `len` samples of cleaned-up audio, or null. */
  template <class H> void compare(const H& at, int64_t end, double bin, std::vector<double>& score) const { V e; for (int g = 0; g < kGrid; g++) { measure(at, end + int64_t(dt(g)), bin + df(g), e); score[g] += fit(e); } }
  template <class H> Result read(const H& at, int64_t end, double bin, int g, bool known = false) const {
    V e; measure(at, end + int64_t(dt(g)), bin + df(g), e);
    Result r = letters(e, 6); r.stand = stand(e, r.text, known);
    if (contestia) for (char& c : r.text) if (c > 0) c = c == 59 ? ' ' : c == 60 ? '\r' : c == 61 ? 8 : c + 32;
    return r;
  }
};
