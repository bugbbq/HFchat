// Reads and sends RSID, the short burst of tones many programs send before a transmission to say which mode follows. HFchat's own code; the
// signal is Patrick Lindecker's (F6CTE) and the numbers of the modes are those fldigi uses.
#pragma once

namespace rsid {
constexpr int kSymbols = 15, kTones = 16;
constexpr double kStep = 11025 / 1024.;                                          // Hz between tones, and tones per second

/** The tones that stand for a mode's number: a Reed-Solomon code, so any two numbers differ in at least 13 of the 15. */
inline std::array<uint8_t, kSymbols> tonesOf(int number) {
  auto times = [](int a, int b) { int r = 0; for (; b; b >>= 1) { if (b & 1) r ^= a; a <<= 1; if (a & 16) a ^= 0x19; } return r; };
  std::array<uint8_t, kSymbols> r{}; r[0] = uint8_t(number >> 8 & 15); r[1] = uint8_t(number >> 4 & 15); r[2] = uint8_t(number & 15);
  for (int root : {2, 4, 8, 9, 11, 15, 7, 14, 5, 10, 13, 3}) { for (int j = kSymbols - 1; j > 0; j--) r[size_t(j)] = uint8_t(r[size_t(j - 1)] ^ times(r[size_t(j)], root)); r[0] = uint8_t(times(r[0], root)); }
  return r;
}

constexpr double kMiddle = 7;                                                     // the signal that follows is in the middle, 7 tones above the lowest
constexpr int kSecond = 620;                                                     // numbers from here on are in the second list

struct Mode { int number; const char* name; };
inline const std::vector<Mode>& modes() {
  static const std::vector<Mode> all = {{1, "PSK31"}, {2, "PSK63"}, {4, "PSK125"}, {126, "PSK250"}, {173, "PSK500"}, {110, "QPSK31"}, {3, "QPSK63"}, {5, "QPSK125"}, {127, "QPSK250"},
    {39, "RTTY-45"}, {40, "RTTY-50"}, {41, "RTTY-75"}, {9, "MT63-500L"}, {10, "MT63-500S"}, {12, "MT63-1000L"}, {13, "MT63-1000S"}, {15, "MT63-2000L"}, {17, "MT63-2000S"},
    {204, "Contestia-4/125"}, {55, "Contestia-4/250"}, {54, "Contestia-4/500"}, {169, "Contestia-8/125"}, {49, "Contestia-8/250"}, {52, "Contestia-8/500"}, 
    {275, "Contestia-16/250"}, {50, "Contestia-16/500"}, {53, "Contestia-16/1000"}, {51, "Contestia-32/1000"}, {194, "Contestia-64/500"}, 
    {203, "Olivia-4/125"}, {75, "Olivia-4/250"}, {74, "Olivia-4/500"}, {163, "Olivia-8/125"}, {69, "Olivia-8/250"}, {72, "Olivia-8/500"}, {116, "Olivia-8/1000"},
    {70, "Olivia-16/500"}, {73, "Olivia-16/1000"}, {71, "Olivia-32/1000"}, {211, "Olivia-64/2000"},
    {60, "MFSK-8"}, {57, "MFSK-16"}, {147, "MFSK-32"}, {148, "MFSK-11"}, {152, "MFSK-22"}, {136, "THOR-4"}, {139, "THOR-5"}, {137, "THOR-8"}, {143, "THOR-11"}, {138, "THOR-16"}, {145, "THOR-22"},
    {84, "DominoEX-4"}, {85, "DominoEX-5"}, {86, "DominoEX-8"}, {87, "DominoEX-11"}, {88, "DominoEX-16"}, {90, "DominoEX-22"},
    // The second list. A burst with the number 6 goes before these.
    {620, "MFSK-64"}, {625, "MFSK-128"}, {687, "MFSK-31"}, {639, "THOR-25x4"}, {649, "THOR-50x1"}, {653, "THOR-50x2"}, {658, "THOR-100"}, {662, "DominoEX-44"}, {681, "DominoEX-88"}, {1171, "IFKP-1"}};
  return all;
}

struct Found { const char* mode; double hz; };

/** Watches the whole passband. It measures every tone four times per symbol and at three tunings per tone. */
class Reader {
  static constexpr int kFft = 2048, kWindow = 743, kHops = 4, kFine = 3, kReach = kHops * (kSymbols - 1) + 1, kAllowed = 3;
  static constexpr double kGrid = kStep / kFine, kFrom = 150, kTo = 3750;
  const int places = int((kTo - kFrom) / kGrid), starts = places - (kTones - 1) * kFine;
  std::vector<std::array<uint8_t, kSymbols>> codes; std::vector<double> buf = std::vector<double>(kFft); long total = 0, hops = 0;
  using Set = std::array<uint64_t, 2>; std::array<std::array<Set, kTones>, kSymbols> having{}; uint64_t last = 0;   // the modes with this tone in this place, one bit each
  std::vector<uint8_t> loudest; std::vector<float> share;                       // by hop and lowest tone: which of the 16 is strongest, and how much of the power it has
  struct Best { double score = 0, hz = 0; int mode = 0; long hop = 0; }; std::vector<Best> open;
  void measure(std::vector<Found>& found) {
    std::vector<jtty::C> z(kFft); for (int i = 0; i < kWindow; i++) z[size_t(i)] = buf[size_t((total - kWindow + i) % kFft)];
    jtty::fft(z.data(), kFft);
    std::vector<float> p(static_cast<size_t>(places));
    for (int i = 0; i < places; i++) { double at = (kFrom + i * kGrid) / kRate * kFft; int b = int(at + .5); p[size_t(i)] = float(std::norm(z[size_t(b)])); }
    const size_t row = size_t(hops % kReach) * size_t(starts);
    for (int s = 0; s < starts; s++) { float top = 0, sum = 1e-20f; int which = 0; for (int t = 0; t < kTones; t++) { float v = p[size_t(s + t * kFine)]; sum += v; if (v > top) { top = v; which = t; } } loudest[row + size_t(s)] = uint8_t(which); share[row + size_t(s)] = top / sum; }
    hops++; if (hops < kReach) return;
    for (int s = 0; s < starts; s++) {
      // Counts the wrong tones of all modes side by side, one bit for each mode, up to four: most places match none.
      uint8_t seen[kSymbols]; Set one{}, two{}, over{};
      for (int k = 0; k < kSymbols; k++) {
        seen[k] = loudest[size_t((hops - kReach + k * kHops) % kReach) * size_t(starts) + size_t(s)];
        for (int h = 0; h < 2; h++) { const uint64_t wrong = ~having[size_t(k)][seen[k]][size_t(h)], carry = one[size_t(h)] & wrong; one[size_t(h)] ^= wrong; over[size_t(h)] |= two[size_t(h)] & carry; two[size_t(h)] ^= carry; }
      }
      if (!(~over[0] | (~over[1] & last))) continue;
      for (size_t m = 0; m < codes.size(); m++) {
        if (over[m / 64] >> (m % 64) & 1) continue;
        double score = 0; for (int k = 0; k < kSymbols; k++) if (seen[k] == codes[m][size_t(k)]) score += share[size_t((hops - kReach + k * kHops) % kReach) * size_t(starts) + size_t(s)];
        const double hz = kFrom + (s + kMiddle * kFine) * kGrid; Best* b = nullptr; for (Best& o : open) if (std::fabs(o.hz - hz) < 40) b = &o;
        if (!b) { open.push_back({}); b = &open.back(); b->hop = hops; } if (score > b->score) { b->score = score; b->hz = hz; b->mode = int(m); }
      }
    }
    // The same burst matches at several moments and tunings in a row: take the clearest.
    for (size_t i = 0; i < open.size();) if (hops - open[i].hop > kHops) { found.push_back({modes()[size_t(open[i].mode)].name, open[i].hz}); open.erase(open.begin() + long(i)); } else i++;
  }
 public:
  Reader() { for (const Mode& m : modes()) codes.push_back(tonesOf(m.number)); static_assert(kAllowed == 3); for (size_t m = 0; m < codes.size(); m++) { for (size_t k = 0; k < kSymbols; k++) having[k][codes[m][k]][m / 64] |= 1ull << (m % 64); if (m >= 64) last |= 1ull << (m % 64); }
    loudest.resize(size_t(kReach) * size_t(starts)); share.resize(loudest.size()); }
  std::vector<Found> feed(const double* x, size_t n) {
    std::vector<Found> found;
    for (size_t i = 0; i < n; i++) { buf[size_t(total++ % kFft)] = x[i]; if (total >= kFft && total * kHops / kWindow != (total - 1) * kHops / kWindow) measure(found); }
    return found;
  }
};
#ifndef RX_ONLY
/** The burst itself. */
inline std::vector<double> burst(int number, double centre) {
  std::vector<double> x; double phase = 0; auto t = tonesOf(number);
  for (int k = 0; k < kSymbols; k++) for (long end = std::lround((k + 1) * kRate / kStep); long(x.size()) < end;) { x.push_back(std::cos(phase)); phase = std::fmod(phase + kTwoPi * (centre + (t[size_t(k)] - kMiddle) * kStep) / kRate, kTwoPi); }
  return x;
}
/** What goes before a message in this mode, as fldigi sends it: the burst and a short pause. Empty for modes without a number. */
inline std::vector<double> before(const std::string& mode, double centre) {
  int number = 0; for (const Mode& m : modes()) if (mode == m.name) number = m.number; if (!number) return {};
  std::vector<double> x; const auto pause = [&](int symbols) { x.insert(x.end(), size_t(std::lround(symbols * kRate / kStep)), 0.0); };
  const auto add = [&](int n) { auto b = burst(n, centre); for (size_t i = 0; i < 40; i++) { double w = .5 - .5 * std::cos(kTwoPi / 2 * double(i) / 40); b[i] *= w; b[b.size() - 1 - i] *= w; } x.insert(x.end(), b.begin(), b.end()); };
  if (number >= kSecond) { add(6); pause(10); } add(number); pause(5); return x;
}
#endif
}  // namespace rsid
