// Checks the JTTY receiver: the format's published examples, then weak signals and plain noise.
// jttytest [recording.raw]   a raw file is 8 kHz mono 16-bit
#include <chrono>
#include <cstdio>
#include <random>
#include "modem.h"
int main(int argc, char** argv) {
  int bad = 0;
  struct { uint64_t f; const char* t; } known[] = {{0x026F78D41, "CQ K1ABC CQ"}, {0x20007B008, "599 123"}, {0x2001BA019, "599 CA"}, {0x00B790D29, "05 NWT"},
    {0x082C58029, "1D EMA"}, {0x204E42D39, "599 156 1749"}, {0x000000049, "AGN?"}, {0x04A198049, "FN42"}, {0x11395558D, "HELLO"}};
  for (auto& k : known) if (jtty::words(k.f) != k.t) { printf("FAIL %s read as %s\n", k.t, jtty::words(k.f).c_str()); bad++; }
  auto listen = [](std::vector<double> x, double* secs = nullptr) {
    jtty::Band b; std::vector<jtty::Message> all; x.resize(x.size() + 40000);
    auto t0 = std::chrono::steady_clock::now();
    for (size_t i = 0; i < x.size(); i += 1024) { b.feed(&x[i], std::min<size_t>(1024, x.size() - i)); for (auto& m : b.messages) if (!m.open) all.push_back(m); b.tidy(); }
    if (secs) *secs = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
    return all;
  };
  if (argc > 1) {
    FILE* f = fopen(argv[1], "rb"); std::vector<double> x; int16_t v; while (f && fread(&v, 2, 1, f)) x.push_back(v / 32768.0);
    for (auto& m : listen(x)) printf("recording: %.1f Hz \"%s\"\n", m.hz, m.text.c_str());
  }
  std::mt19937 g(7); std::normal_distribution<double> noise;
  const std::string text = "W4XAB DE N0CALL HELLO RUTH, RAIN HERE";
  for (double snr : {0., -6., -9., -11., -13.}) {
    int ok = 0, frames = 0, wrong = 0; const int runs = 12;
    for (int r = 0; r < runs; r++) {
      auto s = jtty::modulate(jtty::pack(text), 700 + 150 * r + r * 1.7); std::vector<double> x(16000 + r * 37); x.insert(x.end(), s.begin(), s.end()); x.resize(x.size() + 8000);
      double sd = std::sqrt(.5 / std::pow(10, snr / 10) * 4000 / 2500); for (double& v : x) v += sd * noise(g);
      for (auto& m : listen(x)) { if (std::fabs(m.hz - 700 - 150 * r - r * 1.7) > 5) wrong++; else if (m.text == text) ok++; }
    }
    printf("%4.0f dB: %d of %d messages complete, %d false\n", snr, ok, runs, wrong);
    if (snr >= -6 && ok < runs - 1) bad++;
  }
  std::vector<double> x(size_t(kRate) * 900); for (double& v : x) v = noise(g);
  double secs; auto junk = listen(x, &secs);
  printf("noise: %zu false messages in 15 minutes; %.1f%% of one core\n", junk.size(), secs / 9);
  for (auto& m : junk) printf("  \"%s\"\n", m.text.c_str());
  return bad ? 1 : 0;
}
