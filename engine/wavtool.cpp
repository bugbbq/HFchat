// wavtool encode MODE FILE.wav TEXT   write a transmission as an 8 kHz mono WAV, centred on 1500 Hz
// wavtool decode MODE FILE.wav [HZ]   print the text in such a file
#include "modem.h"
#include <cstdio>
#include <cstring>
using namespace std;
int main(int c, char** v) {
  if (c < 4 || (!strcmp(v[1], "encode") && c < 5)) return fprintf(stderr, "usage: wavtool encode MODE FILE TEXT | decode MODE FILE [HZ]\n"), 2;
  try {
    if (!strcmp(v[1], "encode")) {
      vector<double> s = makeModem(v[2], 1500)->modulate(v[4]); s.insert(s.begin(), 8000, 0); s.insert(s.end(), 16000, 0);
      double pk = 1e-9; for (double x : s) pk = max(pk, fabs(x));
      FILE* f = fopen(v[3], "wb"); if (!f) return perror(v[3]), 1;
      auto u32 = [&](uint32_t x) { fwrite(&x, 4, 1, f); }; auto u16 = [&](uint16_t x) { fwrite(&x, 2, 1, f); };
      uint32_t n = s.size() * 2; fputs("RIFF", f); u32(36 + n); fputs("WAVEfmt ", f); u32(16); u16(1); u16(1); u32(8000); u32(16000); u16(2); u16(16); fputs("data", f); u32(n);
      for (double x : s) u16(uint16_t(int16_t(x / pk * 16000)));
      fclose(f); printf("%s: %.0f seconds\n", v[3], s.size() / kRate);
    } else {
      FILE* f = fopen(v[3], "rb"); if (!f) return perror(v[3]), 1;
      unsigned char h[44]; uint32_t rate; if (fread(h, 1, 44, f) != 44 || memcmp(h, "RIFF", 4) || memcmp(h + 36, "data", 4) || (memcpy(&rate, h + 24, 4), rate != 8000) || h[22] != 1 || h[34] != 16) return fprintf(stderr, "need a plain 8 kHz, 16-bit, mono WAV\n"), 1;
      vector<double> s; int16_t x; while (fread(&x, 2, 1, f) == 1) s.push_back(x / 32768.0); fclose(f);
      auto m = makeModem(v[2], c > 4 ? atof(v[4]) : 1500); string t = m->feed(s.data(), s.size()); puts((t + m->flush()).c_str());
    }
  } catch (const exception& e) { return fprintf(stderr, "%s\n", e.what()), 1; }
}
