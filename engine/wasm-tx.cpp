// The transmit half of the engine for the app, as WebAssembly: text in, sound out. It is a separate module, so the
// receive engine (wasm.cpp) holds no transmit code.
#include "modem.h"
static std::vector<float> sound;
constexpr int kUp = 6, kReach = 16;                     // 8000 to 48000 samples a second
static double window(double x) { return .42 + .5 * std::cos(kTwoPi / 2 * x) + .08 * std::cos(kTwoPi * x); }
static void upsample(const std::vector<double>& in) {
  static std::vector<double> h;
  if (h.empty()) for (int i = -kReach * kUp; i <= kReach * kUp; i++) { double t = double(i) / kUp, x = kTwoPi / 2 * t * .9; h.push_back((i ? std::sin(x) / x * .9 : .9) * window(double(i) / (kReach * kUp + 1))); }
  sound.assign(in.size() * kUp, 0);
  for (size_t n = 0; n < sound.size(); n++) {
    long c = long(n / kUp); int f = int(n % kUp); double s = 0;
    for (long k = c - kReach + 1; k <= c + kReach; k++) if (k >= 0 && k < long(in.size())) { long d = (c - k) * kUp + f + kReach * kUp; if (d >= 0 && d < long(h.size())) s += in[k] * h[d]; }
    sound[n] = float(s * .9);
  }
}
extern "C" {
/** Makes a whole transmission at 48000 samples a second, peak 0.9. Returns its length, or 0 if it can't be made. */
int tx_make(const char* mode, double hz, const char* text) {
  std::vector<double> x; std::string m = mode; sound.clear();
  try {
    if (m == "Test") {                                  // eight seconds of steady tone, then the callsign in PSK31
      for (int i = 0; i < 8 * int(kRate); i++) x.push_back(std::cos(kTwoPi * hz * i / kRate));
      m = "PSK31"; x.insert(x.end(), 800, 0);
    }
    if (strlen(text) > 4000) return 0;
    // Receivers average over several blocks, so the last one is the weakest. A blank one after the text protects its end.
    int tones = 0; std::string t = text; if (sscanf(m.c_str(), "%*[^-]-%d/", &tones) == 1) { size_t n = size_t(std::lround(std::log2(tones))); t.resize((t.size() + n - 1) / n * n + n, ' '); }
    auto y = makeModem(m, hz)->modulate(t); x.insert(x.end(), y.begin(), y.end());
  } catch (const std::exception&) { return 0; }
  double top = 1e-9; for (double v : x) top = std::max(top, std::fabs(v));
  if (x.empty()) return 0;
  size_t fade = std::min<size_t>(m == "JTTY" ? 32 : 80, x.size() / 2);   // 10 ms, or JTTY's own 4 ms, so it starts and ends without a click
  for (double& v : x) v /= top;
  for (size_t i = 0; i < fade; i++) { double w = .5 - .5 * std::cos(kTwoPi / 2 * i / fade); x[i] *= w; x[x.size() - 1 - i] *= w; }
  upsample(x); return int(sound.size());
}
const float* tx_sound() { return sound.data(); }
}
