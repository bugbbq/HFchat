// bench MODE CONDITION TRIALS SEED LEVEL...
// Sends text through a simulated radio path and reports how much is read back.
// CONDITION: noise (LEVEL = SNR dB in 2500 Hz), fade (same, plus two-path fading),
//            tune (LEVEL = mistuning Hz, at clean+0 dB SNR), empty (LEVEL = minutes of pure noise)
#include "modem.h"
#include <algorithm>
#include <chrono>
#include <cstdio>
#include <random>
using namespace std;
using V = vector<double>;
static mt19937_64 rng;
static double gauss() { static normal_distribution<double> d; return d(rng); }

static V hilbert(const V& x) {
  const int H = 63; V y(x.size());
  for (long i = 0; i < long(x.size()); i++) { double s = 0;
    for (int k = 1; k <= H; k += 2) { double h = 2 / (M_PI * k) * (0.54 + 0.46 * cos(M_PI * k / H));
      if (i - k >= 0) s += h * x[i - k]; if (i + k < long(x.size())) s -= h * x[i + k]; }
    y[i] = s; }
  return y;
}
// slowly varying complex gain, unit mean power, Gaussian Doppler spectrum (2 sigma = spread)
static vector<complex<double>> fader(size_t n, double spread) {
  const int N = 40; vector<double> f(N), p(N); 
  for (int i = 0; i < N; i++) { f[i] = gauss() * spread / 2; p[i] = uniform_real_distribution<double>(0, kTwoPi)(rng); }
  vector<complex<double>> g(n), c; const int step = 80;
  for (size_t i = 0; i <= n / step + 1; i++) { complex<double> s = 0; for (int k = 0; k < N; k++) s += polar(1.0, kTwoPi * f[k] * i * step / kRate + p[k]); c.push_back(s / sqrt(double(N))); }
  for (size_t i = 0; i < n; i++) { double u = double(i % step) / step; g[i] = c[i / step] * (1 - u) + c[i / step + 1] * u; }
  return g;
}
// fewest edits needed to find `want` anywhere inside `got`
static int edits(const string& want, const string& got) {
  vector<int> a(got.size() + 1, 0), b(a);
  for (size_t i = 1; i <= want.size(); i++) { b[0] = i;
    for (size_t j = 1; j <= got.size(); j++) b[j] = min({a[j] + 1, b[j - 1] + 1, a[j - 1] + (want[i - 1] != got[j - 1])});
    swap(a, b); }
  return *min_element(a.begin(), a.end());
}
int main(int c, char** v) {
  if (c < 6) return fprintf(stderr, "usage: bench MODE noise|fade|tune|empty TRIALS SEED LEVEL...\n"), 2;
  string mode = v[1], cond = v[2]; int trials = atoi(v[3]); rng.seed(atoi(v[4]));
  string msg = "W4XAB DE N0CALL Good evening Ruth, solid copy tonight. 40 watts and a dipole here. How is the garden? W4XAB DE N0CALL K", want = msg;
  if (mode[0] == 'C') for (char& ch : want) ch = toupper(ch);
  const double f0 = 1500;
  for (int a = 5; a < c; a++) {
    double level = atof(v[a]), audio = 0, cer = 0; int perfect = 0, good = 0, junk = 0; double stray = 0;
    auto t0 = chrono::steady_clock::now(); string sample;
    for (int t = 0; t < trials; t++) {
      double off = cond == "tune" ? level : uniform_real_distribution<double>(-2, 2)(rng);
      V s; double pw = 0.5;
      if (cond == "empty") s.assign(size_t(level * 60 * kRate), 0);
      else {
        s = makeModem(mode, f0 + (mode[0] == 'P' ? off : 0))->modulate(msg);
        pw = 0; for (double x : s) pw += x * x; pw /= s.size();
        if (mode[0] != 'P' || cond == "fade") {
          V q = hilbert(s);
          if (mode[0] != 'P') for (size_t i = 0; i < s.size(); i++) { double w = kTwoPi * off * i / kRate, r = s[i] * cos(w) - q[i] * sin(w); q[i] = q[i] * cos(w) + s[i] * sin(w); s[i] = r; }
          if (cond == "fade") { auto g = fader(s.size(), 0.5), h = fader(s.size(), 0.5); const size_t d = 8;  // 1 ms, 0.5 Hz
            V o(s.size()); for (size_t i = 0; i < s.size(); i++) { o[i] = (g[i] * complex<double>(s[i], q[i])).real(); if (i >= d) o[i] += (h[i] * complex<double>(s[i - d], q[i - d])).real(); o[i] /= sqrt(2.0); } s = o; }
        }
        s.insert(s.begin(), size_t(8000 + rng() % 8000), 0.0); s.insert(s.end(), 16000, 0.0);
      }
      double snr = cond == "tune" ? 0 : cond == "empty" ? 0 : level, sd = sqrt(pw / pow(10, snr / 10) * 4000 / 2500);
      for (double& x : s) x += sd * gauss();
      audio += s.size() / kRate;
      auto rx = makeModem(mode, f0); string got = rx->feed(s.data(), s.size()); got += rx->flush();  // two steps: C++ does not fix the order within one
      if (cond == "empty") { junk += got.size(); continue; }
      int e = edits(want, got); cer += double(e) / want.size(); perfect += e == 0; if (e == 0) stray += got.size() - want.size(); good += e <= int(want.size() / 20);
      if (t == 0) sample = got;
    }
    double sec = chrono::duration<double>(chrono::steady_clock::now() - t0).count();
    if (cond == "empty") printf("%-16s empty  %d stray characters in %.0f min  (%.0fx real time)\n", mode.c_str(), junk, audio / 60, audio / sec);
    else printf("%-16s %-5s %6.1f  errors %5.1f%%  usable %3d/%d  perfect %3d/%d  stray %4.1f  (%.0fx real time)\n", mode.c_str(), cond.c_str(), level, 100 * cer / trials, good, trials, perfect, trials, stray / max(1, perfect), audio / sec);
    if (getenv("SHOW")) printf("    %s\n", sample.c_str());
    fflush(stdout);
  }
}
