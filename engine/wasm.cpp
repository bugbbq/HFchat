// The receive half of the engine for the app, as WebAssembly. RX_ONLY leaves out all transmit code.
#ifndef RX_ONLY
#error "the app build is receive-only: compile with -DRX_ONLY"
#endif
#include "modem.h"
#include "meter.h"
static std::unique_ptr<Modem> modem;
static std::unique_ptr<SnrMeter> meter; static double wide = 0;
static std::string text;
static double samples[4096];
static std::unique_ptr<Scanner> scanner; static bool announcing = true;
extern "C" {
int rx_open(const char* mode, double centre) {
  modem.reset();
  try { if (std::string(mode).compare(0, 4, "FSQ-") == 0) modem = std::make_unique<FsqAny>(centre); else modem = makeModem(mode, centre); } catch (const std::exception&) { return 0; }
  std::string m = mode; wide = m == "JTTY" ? 160 : m.find("PSK") != std::string::npos ? span(m) * 1.4 : m[0] == 'R' ? 280 : span(m) * 1.12; meter = std::make_unique<SnrMeter>();
  return 1;
}
double* rx_buffer() { return samples; }                 // room for 4096 samples
const char* rx_feed(int n) { if (meter && n > 0 && n <= 4096) meter->feed(samples, n); text = modem && n > 0 && n <= 4096 ? modem->feed(samples, n) : ""; return text.c_str(); }
const char* rx_doubts() { return modem ? modem->doubts.c_str() : ""; }   // for the text just read: '?' for each doubtful character, else '.'
void rx_squelch(double x) { if (modem) modem->setSquelch(std::clamp(x, 0.0, 1.0)); }
double rx_snr() { return modem && meter ? meter->snr(modem->tuned(), wide) : -99; }        // dB in 2500 Hz
double rx_steady() { return modem ? modem->steady() : 0; }
double rx_tuned() { return modem ? modem->tuned() : 0; }   // where the signal really is
int rx_active() { return modem && modem->active(); }    // is a signal being received?
// The whole-band scanner. scan_feed returns a line for each signal that changed: id, mode, Hz, on the air now?, just named by an RSID?, new text.
void scan_start() { scanner = std::make_unique<Scanner>(); scanner->announcing = announcing; }
void scan_rsid(int on) { announcing = on; if (scanner) scanner->announcing = on; }
const char* scan_feed(int n) {
  text.clear();
  if (!scanner || n <= 0 || n > 4096) return "";
  scanner->feed(samples, n);
  for (auto& s : scanner->signals) if (s->changed) {
    text += std::to_string(s->id) + '\t' + s->mode + '\t' + std::to_string(int(std::lround(s->hz))) + '\t' + (s->on ? '1' : '0') + '\t' + (s->told ? '1' : '0') + '\t' + s->fresh + '\n';
    s->fresh.clear(); s->changed = s->told = false;
  }
  return text.c_str();
}
const char* scan_identify(double hz) {                  // "mode\tHz", or "" if nothing is recognised there
  std::string m = scanner ? scanner->identify(hz) : "";
  text = m.empty() ? "" : m + '\t' + std::to_string(int(std::lround(hz)));
  return text.c_str();
}
}
