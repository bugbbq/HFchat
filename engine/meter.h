// How strong the tuned signal is against the noise around it, the way hams report it: in dB, with the noise taken in 2500 Hz.
#pragma once
#include "jtty.h"

class SnrMeter {
  static constexpr int kN = 2048, kHop = 1024; static constexpr double kBin = kRate / kN;
  std::vector<double> past = std::vector<double>(kN), hann = std::vector<double>(kN), power = std::vector<double>(kN / 2); int at = 0, filled = 0, frames = 0; bool ready = false;
 public:
  SnrMeter() { for (int i = 0; i < kN; i++) hann[i] = .5 - .5 * std::cos(kTwoPi * i / kN); }
  void feed(const double* x, size_t n) {
    for (size_t i = 0; i < n; i++) {
      past[at] = x[i]; at = (at + 1) % kN; if (++filled < kHop) continue;
      filled = 0; static std::vector<std::complex<double>> z(kN); for (int j = 0; j < kN; j++) z[j] = past[(at + j) % kN] * hann[j];
      jtty::fft(z.data(), kN); frames++;
      double keep = std::max(.12, 1.0 / frames); for (int j = 0; j < kN / 2; j++) power[j] += (std::norm(z[j]) - power[j]) * keep;   // about a second
      ready = frames > 4;
    }
  }
  /** `width` is the whole of the signal. The noise is the middle value nearby, so other signals hardly count. -99 if it can't be told. */
  double snr(double hz, double width) const {
    if (!ready) return -99;
    const double top = hz - width / 2 > 2700 ? 3600 : 2750;            // few radios pass more than 3 kHz, but where a signal is heard, they do
    int a = std::max(1, int((hz - width / 2) / kBin)), b = std::min(kN / 2 - 1, int(std::ceil((hz + width / 2) / kBin)));
    std::vector<double> near; for (int i = std::max(int(250 / kBin), int((hz - width / 2 - 450) / kBin)); i <= std::min(int(top / kBin), int((hz + width / 2 + 450) / kBin)); i++) if (i < a - 6 || i > b + 6) near.push_back(power[i]);
    if (near.size() < 40) return -99;
    std::nth_element(near.begin(), near.begin() + near.size() / 2, near.end()); double noise = near[near.size() / 2] * 1.04, all = 0;
    for (int i = a; i <= b; i++) all += power[i];
    double signal = all - noise * (b - a + 1); if (!(noise > 0) || signal <= 0) return -99;
    return std::min(40.0, 10 * std::log10(signal / (noise * 2500 / kBin)));
  }
};
