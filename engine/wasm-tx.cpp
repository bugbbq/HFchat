// The transmit half of the engine for the app, as WebAssembly: text in, sound out. It is a separate module, so the
// receive engine (wasm.cpp) holds no transmit code.
#include "modem.h"
static std::vector<float> sound;
constexpr int kUp = 6, kReach = 16;                     // 8000 to 48000 samples a second
static double window(double x) { return .42 + .5 * std::cos(kTwoPi / 2 * x) + .08 * std::cos(kTwoPi * x); }
static void upsample(const std::vector<double>& in, size_t from) {      // from: the first sample wanted, at 48000
  static std::vector<double> h;
  if (h.empty()) for (int i = -kReach * kUp; i <= kReach * kUp; i++) { double t = double(i) / kUp, x = kTwoPi / 2 * t * .9; h.push_back((i ? std::sin(x) / x * .9 : .9) * window(double(i) / (kReach * kUp + 1))); }
  sound.assign(in.size() * kUp - from, 0);
  for (size_t n = from; n < in.size() * kUp; n++) {
    long c = long(n / kUp); int f = int(n % kUp); double s = 0;
    for (long k = c - kReach + 1; k <= c + kReach; k++) if (k >= 0 && k < long(in.size())) { long d = (c - k) * kUp + f + kReach * kUp; if (d >= 0 && d < long(h.size())) s += in[k] * h[d]; }
    sound[n - from] = float(s * .9);
  }
}
// The transmission being made, and a longer one that may replace it.
struct Made { bool rsid = false; std::string mode, text; double hz = 0, top = 0; std::vector<double> x; std::vector<int> starts; std::vector<jtty::Piece> pieces; };
static Made now, next; static bool announce = false;
static void loudest(Made& m) { if (!m.top) { m.top = 1e-9; for (double v : m.x) m.top = std::max(m.top, std::fabs(v)); } }   // once, so it can't change while sending
/** Puts the RSID before the message, as strong as the message's peaks. */
static void shape(Made& m) {
  loudest(m); if (m.rsid) { auto b = rsid::before(m.mode, m.hz); for (double& v : b) v *= m.top; for (int& s : m.starts) s += int(b.size()); m.x.insert(m.x.begin(), b.begin(), b.end()); }
  size_t fade = std::min<size_t>(m.mode == "JTTY" ? 32 : 80, m.x.size() / 2);   // 10 ms, or JTTY's own 4 ms, so it starts and ends without a click
  for (double& v : m.x) v = std::max(-1.05, std::min(1.05, v / m.top));
  for (size_t i = 0; i < fade; i++) { double w = .5 - .5 * std::cos(kTwoPi / 2 * i / fade); m.x[i] *= w; m.x[m.x.size() - 1 - i] *= w; }
  for (int& s : m.starts) s *= kUp;
}
static void sing(Made& m) {
  if (m.mode == "JTTY") { m.x = jtty::modulate(jtty::frames(m.pieces), m.hz); m.starts = jtty::starts(m.pieces, m.text.size()); return; }
  // Receivers average over several blocks, so the last one is the weakest. A blank one after the text protects its end.
  int tones = 0; std::string t = m.text; if (m.mode.find('/') != std::string::npos && sscanf(m.mode.c_str(), "%*[^-]-%d/", &tones) == 1) { size_t n = size_t(std::lround(std::log2(tones))); t.resize((t.size() + n - 1) / n * n + n, ' '); }
  m.starts.clear(); m.x = makeModem(m.mode, m.hz)->modulate(t, &m.starts); m.starts.resize(m.text.size());
}
extern "C" {
/** Whether the next transmission made starts with an RSID. Modes that have none go out without. */
void tx_rsid(int on) { announce = on; }
/** Makes a whole transmission at 48000 samples a second, peak 0.9. Returns its length, or 0 if it can't be made. */
int tx_make(const char* mode, double hz, const char* text) {
  now = Made(); now.rsid = announce; now.mode = mode; now.hz = hz; now.text = text; sound.clear();
  try {
    if (now.text.size() > 4000) return 0;
    bool test = now.mode == "Test"; if (test) now.mode = "PSK31";
    if (now.mode == "JTTY") now.pieces = jtty::plan(now.text = jtty::normal(now.text));
    sing(now);
    if (test) {                                         // eight seconds of steady tone, then the callsign in PSK31
      std::vector<double> x; for (int i = 0; i < 8 * int(kRate); i++) x.push_back(std::cos(kTwoPi * hz * i / kRate));
      x.insert(x.end(), 800, 0); for (int& s : now.starts) s += int(x.size()); x.insert(x.end(), now.x.begin(), now.x.end()); now.x = x;
    }
  } catch (const std::exception&) { return 0; }
  if (now.x.empty()) return 0;
  shape(now); upsample(now.x, 0); return int(sound.size());
}
/**
 * The same transmission with its text changed, while it is on the air. Everything before sample `from` must stay as it was; if
 * the change comes too late for that, returns 0. Otherwise returns the new whole length, and tx_sound() holds the part from `from` on.
 * Nothing is settled until tx_keep().
 */
int tx_change(const char* text, int from) {
  if (now.x.empty() || from < 0 || size_t(from) >= now.x.size() * kUp) return 0;
  next = Made(); next.rsid = now.rsid; next.mode = now.mode; next.hz = now.hz; next.top = now.top; next.text = text;
  try {
    if (next.text.empty() || next.text.size() > 4000) return 0;
    if (next.mode == "JTTY") {
      next.text = jtty::normal(next.text); std::vector<jtty::Piece> sent;
      for (size_t i = 0; i < now.pieces.size() && long(i) * jtty::kFrame * jtty::kSym * kUp < from + 48L * 40; i++) sent.push_back(now.pieces[i]);   // and the pulse before a frame
      if (!sent.empty() && next.text.compare(0, sent.back().next, now.text, 0, sent.back().next)) return 0;
      if ((next.pieces = jtty::plan(next.text, sent)).empty()) return 0;
    }
    sing(next);
  } catch (const std::exception&) { return 0; }
  if (next.x.empty()) return 0;
  shape(next);
  size_t safe = std::min(next.x.size(), size_t(from) / kUp + kReach + 1);
  if (next.x.size() * kUp <= size_t(from)) return 0;
  for (size_t i = 0; i < safe; i++) if (i >= now.x.size() || std::fabs(now.x[i] - next.x[i]) > 1e-6) return 0;
  upsample(next.x, size_t(from)); return int(next.x.size() * kUp);
}
void tx_keep() { now = std::move(next); next = Made(); }
const float* tx_sound() { return sound.data(); }
/** The sample at which each letter starts, for tx_make() (0) or tx_change() (1). */
const int* tx_starts(int changed) { return (changed ? next : now).starts.data(); }
int tx_letters(int changed) { return int((changed ? next : now).starts.size()); }
}
