// The receive half of the engine for the app, as WebAssembly. RX_ONLY leaves out all transmit code.
#ifndef RX_ONLY
#error "the app build is receive-only: compile with -DRX_ONLY"
#endif
#include "modem.h"
static std::unique_ptr<Modem> modem;
static std::string text;
static double samples[4096];
extern "C" {
int rx_open(const char* mode, double centre) {
  modem.reset();
  try { modem = makeModem(mode, centre); } catch (const std::exception&) { return 0; }
  return 1;
}
double* rx_buffer() { return samples; }                 // room for 4096 samples
const char* rx_feed(int n) { text = modem && n > 0 && n <= 4096 ? modem->feed(samples, n) : ""; return text.c_str(); }
int rx_active() { return modem && modem->active(); }    // is a signal being received?
}
