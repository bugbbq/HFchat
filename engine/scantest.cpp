// Does the scanner find each signal, name its mode, and leave noise alone?
// scantest modes | band | noise | ft8 | jtty | rsid | tones. The last two are long: add a number from 0 to 3 to run a quarter.
#include <chrono>
#include <cstdio>
#include <random>
#include "modem.h"
static std::mt19937 g(11); static std::normal_distribution<double> noise;
static const char* MODES[] = {"PSK31", "PSK63", "JTTY", "Olivia-8/250", "Contestia-8/250", "Olivia-8/500", "Olivia-16/500", "Contestia-8/500", "Olivia-4/125", "Olivia-4/250", "Olivia-32/1000", "Contestia-4/250", "MT63-1000L", "DominoEX-8", "DominoEX-11", "DominoEX-16", "DominoEX-22"};
static void add(std::vector<double>& x, const char* mode, double hz, double at, double snr, const char* text) {
  auto s = makeModem(mode, hz)->modulate(text); double p = 0; for (double v : s) p += v * v; p /= s.size();
  double k = std::sqrt(std::pow(10, snr / 10) * 2500 / 4000 / p); size_t o = size_t(at * kRate);
  if (x.size() < o + s.size()) x.resize(o + s.size()); for (size_t i = 0; i < s.size(); i++) x[o + i] += k * s[i];
}
struct Got { std::string mode, text; double hz, first; };
static std::map<int, Got> scan(std::vector<double> x, double& cpu) {
  for (double& v : x) v = (v + noise(g)) * .05;
  Scanner s; std::map<int, Got> out; auto t0 = std::chrono::steady_clock::now();
  for (size_t i = 0; i + 1024 <= x.size(); i += 1024) {
    s.feed(&x[i], 1024);
    for (auto& q : s.signals) if (q->changed) { Got& o = out[q->id]; if (o.mode.empty()) o.first = i / kRate; o.mode = q->mode; o.hz = q->hz; o.text += q->fresh; q->fresh.clear(); q->changed = false; }
  }
  cpu = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count() / (x.size() / kRate) * 100;
  return out;
}
int main(int argc, char** argv) {
  std::string what = argc > 1 ? argv[1] : "modes"; double cpu = 0; int bad = 0, turn = 0; const int part = argc > 2 ? atoi(argv[2]) : -1; auto mine = [&] { return part < 0 || turn++ % 4 == part; };
  if (what == "modes") for (const char* m : MODES) for (double snr : {8., -3.}) {
    if (snr < 0 && !strncmp(m, "PSK63", 5)) continue;
    std::vector<double> x; add(x, m, 1130, 5, snr, "CQ CQ CQ de W4XAB W4XAB W4XAB pse k. CQ CQ de W4XAB k"); x.resize(x.size() + 40000);
    auto r = scan(x, cpu); bool ok = r.size() == 1 && r.begin()->second.mode == m && std::fabs(r.begin()->second.hz - 1130) < (m[0] == 'D' ? 25 : 13);   // DominoEX reads the steps between tones, so its place matters little
    printf("%s %s at %.0f dB (%.0f%% of a core)\n", ok ? "ok  " : "FAIL", m, snr, cpu); if (!ok) bad++;
    for (auto& [id, o] : r) if (!ok || snr < 0) printf("       %s %.0f Hz after %.0f s: %.90s\n", o.mode.c_str(), o.hz, o.first - 5, o.text.c_str());
  }
  if (what == "band") {
    std::vector<double> x;
    add(x, "PSK31", 500, 3, 5, "CQ CQ CQ de W1AAA W1AAA W1AAA pse k. CQ CQ CQ de W1AAA W1AAA k"); add(x, "PSK31", 640, 6, 0, "W1BBB de W2BBB W2BBB good morning, the rig here is an old one and the antenna is a dipole k");
    add(x, "PSK63", 820, 4, 5, "CQ CQ CQ de K3CCC K3CCC K3CCC pse k. CQ CQ CQ de K3CCC K3CCC K3CCC pse k. CQ CQ CQ de K3CCC k"); add(x, "JTTY", 1050, 5, -3, "CQ K4DDD CQ"); add(x, "JTTY", 1250, 9, -6, "W4XAB DE K5EEE HELLO THERE");
    add(x, "Olivia-8/250", 1600, 3, 2, "CQ CQ de W6FFF W6FFF k"); add(x, "Contestia-8/500", 2300, 3, 3, "CQ CQ CQ de W7GGG W7GGG W7GGG pse k CQ CQ de W7GGG");
    for (double t = 0; t < 30; t += 1 / kRate) { size_t i = size_t(t * kRate); if (i < x.size()) x[i] += .4 * std::sin(kTwoPi * 2750 * t); }   // a plain carrier: not a signal
    auto r = scan(x, cpu); printf("%zu signals, %.0f%% of a core\n", r.size(), cpu);
    for (auto& [id, o] : r) printf("  %-16s %4.0f Hz %3.0f s  %.80s\n", o.mode.c_str(), o.hz, o.first, o.text.c_str()); bad = r.size() != 7;
    for (double want : {500., 640., 820., 1050., 1250., 1600., 2300.}) { bool hit = false; for (auto& [id, o] : r) hit |= std::fabs(o.hz - want) < 18; if (!hit) { printf("FAIL nothing at %.0f Hz\n", want); bad = 1; } }
    // Clicking off to one side must still land on the signal.
    for (auto [m, off] : {std::pair{"Olivia-8/250", 60.}, {"Contestia-8/500", -110.}, {"Olivia-16/500", 50.}, {"PSK31", 9.}}) {
      std::vector<double> y; add(y, m, 1500, 2, 6, "CQ CQ CQ de W4XAB W4XAB W4XAB pse k"); for (double& v : y) v = (v + noise(g)) * .05;
      Scanner q; for (size_t i = std::max<long>(0, long(y.size()) - 160000); i + 1024 <= y.size(); i += 1024) q.feed(&y[i], 1024);
      q.signals.clear(); double hz = 1500 + off; std::string got = q.identify(hz); bool ok = got == m && std::fabs(hz - 1500) < 18; if (!ok) bad = 1;
      printf("%s click %.0f Hz off a %s signal: %s at %.0f Hz\n", ok ? "ok  " : "FAIL", off, m, got.c_str(), hz);
    }
  }
  if (what == "band") {                                                // silence, then the noise and a station begin
    std::vector<double> x; add(x, "PSK31", 1000, 7, 6, "CQ de W4XAB W4XAB pse k"); for (double& v : x) v = (v + noise(g)) * .05; std::fill(x.begin(), x.begin() + 48000, 0.0);
    Scanner s; std::string t; for (size_t i = 0; i + 1024 <= x.size(); i += 1024) { s.feed(&x[i], 1024); for (auto& q : s.signals) { t += q->fresh; q->fresh.clear(); q->changed = false; } }
    bool ok = s.signals.size() == 1 && t.find("CQ de W4XAB") != std::string::npos; printf("%s after silence: %zu signals, %s\n", ok ? "ok  " : "FAIL", s.signals.size(), t.c_str()); if (!ok) bad = 1;
  }
  if (what == "band") for (const char* m : {"PSK31", "PSK63"}) for (int shift = 0; shift < 4; shift++) {   // very strong: one label, not three
    std::vector<double> x; add(x, m, 1300, 4 + shift * .37, 30, "CQ CQ CQ de W4XAB W4XAB W4XAB pse k. CQ CQ de W4XAB k"); auto r = scan(x, cpu); double hz = r.empty() ? 0 : r.begin()->second.hz;
    bool ok = r.size() == 1 && std::fabs(hz - 1300) < 8; printf("%s very strong %s: %zu signals at %.0f Hz\n", ok ? "ok  " : "FAIL", m, r.size(), hz); if (!ok) bad = 1;
  }
  if (what == "ft8") for (int run = 0; run < 6; run++) {               // spurs of a strong FT8 station, with its tones three and five times as far apart, and a carrier
    std::vector<double> x(60 * 8000); std::mt19937 tone(run); double a = 0, b = 0; int t = 0;
    for (size_t i = 0; i < x.size(); i++) { if (i % 1280 == 0) t = int(tone() % 8); bool on = i % 120000 < 101120; a += kTwoPi * (2680 - 18.75 * t) / kRate; b += kTwoPi * (1799 - 31.25 * t) / kRate; if (on) x[i] = .5 * std::sin(a) + .3 * std::sin(b); x[i] += .2 * std::sin(kTwoPi * 1637 * i / kRate); }
    auto r = scan(x, cpu); printf("%s FT8 spurs: %zu signals, %.0f%% of a core\n", r.empty() ? "ok  " : "FAIL", r.size(), cpu); if (!r.empty()) bad = 1; for (auto& [id, o] : r) printf("       %s %.0f Hz %.80s\n", o.mode.c_str(), o.hz, o.text.c_str());
  }
  if (what == "jtty") {                                                // nothing else may be left showing on top of a JTTY signal
    int left = 0, runs = 40; const char* say[] = {"W9XYZ DE W4XAB HI, NAME IS RUTH. QTH FN42", "CQ W4XAB CQ", "W9XYZ DE W4XAB THE ANTENNA HERE IS A DIPOLE AT 30 FT AND IT IS RAINING. HOW IS IT THERE? 73 TO ALL OF YOU"};
    for (int r = 0; r < runs; r++) {
      std::vector<double> x; add(x, "JTTY", 1000 + r * 7.3, 4 + r * .11, r % 4 * 8 - 4, say[r % 3]); add(x, "PSK31", 1000 + r * 7.3 + 160, 2, 6, "CQ CQ de W1AAA W1AAA W1AAA pse k"); x.resize(x.size() + 24000);
      auto o = scan(x, cpu); int extra = 0; bool jt = false, psk = false; for (auto& [id, q] : o) { bool on = std::fabs(q.hz - 1000 - r * 7.3) < 80; jt |= on && q.mode == "JTTY"; psk |= q.mode == "PSK31" && !on; extra += on && q.mode != "JTTY" && q.mode != "Gone"; }
      left += extra; if (!jt || !psk) { printf("FAIL run %d: a station was missed\n", r); bad = 1; }
    }
    printf("%s JTTY: %d wrong labels left in %d runs\n", left ? "FAIL" : "ok  ", left, runs); bad |= left > 0;
  }
  if (what == "rsid") {                                                // announced: named at once, by one label, whatever the mode
    int late = 0, runs = 0; double worst = 0;
    for (auto& m : rsid::modes()) for (double snr : {10., -4.}) {
      if (span(m.name) > 1100 || !mine()) continue; runs++;
      std::vector<double> x, b = rsid::burst(m.number, 1207.3); double k = std::sqrt(std::pow(10, snr / 10) * 2500 / 4000 * 2); const double at = 6 + runs * .037, over = at + b.size() / kRate;
      x.resize(size_t(at * kRate)); for (double v : b) x.push_back(k * v); add(x, m.name, 1207.3, over + .3, std::max(snr, 2.), "CQ CQ de W4XAB W4XAB W4XAB pse k"); x.resize(std::min(x.size(), size_t(28 * kRate)));
      auto r = scan(x, cpu); int labels = 0; double first = 99; bool right = false; for (auto& [id, o] : r) if (o.mode != "Gone") { labels++; if (o.mode == m.name && std::fabs(o.hz - 1207.3) < 14) { right = true; first = o.first - over; } }
      if (first > worst && first < 99) worst = first; if (!right || labels != 1 || first > 1) { late++; printf("FAIL %s at %.0f dB:", m.name, snr); for (auto& [id, o] : r) printf(" [%s %.0f Hz %.1f s]", o.mode.c_str(), o.hz, o.first - over); puts(""); fflush(stdout); }
    }
    printf("%s RSID: %d of %d wrong, slowest named %.1f s after the burst\n", late ? "FAIL" : "ok  ", late, runs, worst); bad |= late > 0;
    std::vector<double> x(size_t(kRate) * 40), b = rsid::burst(87, 1500); for (size_t i = 0; i < b.size(); i++) x[size_t(10 * kRate) + i] += 2 * b[i];   // nothing follows: the label goes away again
    auto r = scan(x, cpu); int left = 0; for (auto& [id, o] : r) left += o.mode != "Gone"; printf("%s an RSID with nothing after it: %d labels left\n", left ? "FAIL" : "ok  ", left); bad |= left > 0;
  }
  if (what == "tones") for (const char* m : {"THOR-8", "THOR-11", "THOR-16", "THOR-22", "THOR-5", "MFSK-16", "MFSK-11", "FSQ-4.5", "IFKP-1", "Olivia-16/250", "DominoEX-11", "DominoEX-16"}) {   // lookalikes
    if (!mine()) continue;
    int wrong = 0, right = 0; std::string what_; for (int run = 0; run < 3; run++) {
      std::string t; const char* words[] = {"the", "antenna", "K4DDD", "599", "dipole", "weather", "CQ", "de", "W4XAB", "rain,", "fine", "here", "today.", "Bob", "and", "thanks", "ALABAMA", "50", "watts", "73"}; while (t.size() < 200) { t += words[g() % 20]; t += ' '; }
      std::vector<double> x; add(x, m, 1400, 3, run ? 2 : 14, t.c_str()); if (x.size() > 60 * 8000) x.resize(60 * 8000); auto r = scan(x, cpu); for (auto& [id, o] : r) if (o.mode == m) right++; else if (o.mode != "Gone") { wrong++; char at[60]; snprintf(at, 60, " %s %.0f Hz %.0f s", o.mode.c_str(), o.hz, o.first); what_ += at; } }
    printf("%s %s: right %d, wrong %d%s\n", wrong ? "FAIL" : "ok  ", m, right, wrong, what_.c_str()); bad |= wrong > 0; fflush(stdout);
  }
  if (what == "noise") { std::vector<double> x(size_t(kRate) * 300); auto r = scan(x, cpu); printf("noise: %zu false signals in 5 minutes, %.0f%% of a core\n", r.size(), cpu); for (auto& [id, o] : r) printf("  %s %.0f %s\n", o.mode.c_str(), o.hz, o.text.c_str()); bad = !r.empty(); }
  return bad ? 1 : 0;
}
