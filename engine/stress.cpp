// Reads clear signals that start at random moments and are a little off tune, many times over: stress SECONDS MODE...
// A mode should miss next to nothing here, since the signals are strong.
#include <chrono>
#include <cstdio>
#include <random>
#include "modem.h"
int main(int c, char** v) {
  int bad = 0;
  for (int a = 2; a < c; a++) {
    std::string mode = v[a], say = "W4XAB de N0CALL Hello Ruth, 73! k"; std::mt19937 g(a * 7 + 1); std::normal_distribution<double> noise; std::uniform_real_distribution<double> u(0, 1);
    if (mode[0] == 'C' || mode[0] == 'R' || mode == "JTTY") for (char& q : say) q = char(toupper(q)); if (mode == "JTTY") say = "W4XAB DE N0CALL HELLO RUTH, 73";
    auto s = makeModem(mode, 1500)->modulate(say); double p = 0; for (double q : s) p += q * q; p = std::sqrt(p / s.size()); auto t0 = std::chrono::steady_clock::now(); int n = 0, miss = 0; std::string shown;
    while (std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count() < atof(v[1])) {
      double loud = std::pow(10, (u(g) * 25 - 38) / 20); std::vector<double> x(size_t(12000 + u(g) * 8000)); for (double q : s) x.push_back(q / p); x.resize(x.size() + 56000 + (span(mode) < 200 ? 160000 : 40000)); for (double& q : x) q = (q * 1. + noise(g) * loud * 4) * .1;
      auto rx = makeModem(mode, 1500 + (u(g) - .5) * std::min(8.0, span(mode) / 8)); std::string got; for (size_t i = 0; i + 1024 <= x.size(); i += 1024) got += rx->feed(&x[i], 1024); n++;
      if (got.find(say) == std::string::npos) { if (!miss++) shown = got.substr(0, 100); }
    }
    for (char& q : shown) if (q == '\n') q = '|'; printf("%-16s %d of %d missed %s\n", mode.c_str(), miss, n, shown.c_str()); fflush(stdout); bad |= miss * 100 > n;
  }
  return bad;
}
