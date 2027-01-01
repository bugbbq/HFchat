// JTTY receiver: WSJT-X 3.2's keyboard-to-keyboard mode. Written for HFchat from the published protocol
// description (4-GFSK, 31.25 baud, 1.888 s frames of 13 sync and 46 data symbols, CRC-12, tail-biting K=10 code).
// It listens to the whole passband at once and reports messages by frequency.
// Included by modem.h.
#pragma once
#include <algorithm>
#include <array>
#include <cstring>

namespace jtty {
using C = std::complex<double>;
constexpr int kSym = 256, kHop = 32, kPer = kSym / kHop, kFft = 1024, kTone = 4;   // samples, hops and bins at 8 kHz
constexpr int kFrame = 59, kSync = 13, kData = 46;
constexpr double kBin = kRate / kFft, kSpacing = 31.25, kPeriod = kFrame * kSym / kRate;
constexpr int SYNC[kSync] = {0, 2, 2, 3, 0, 0, 3, 2, 1, 3, 1, 2, 0};

// ---- Message words
inline std::string call28(uint32_t code) {
  if (code < 6257896u) return "";
  uint32_t n = code - 6257896u;
  static const char* A = " 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ", *L = " ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  std::string s(6, ' ');
  for (int i = 5; i > 2; i--) { s[i] = L[n % 27]; n /= 27; }
  s[2] = char('0' + n % 10); n /= 10; s[1] = A[1 + n % 36]; n /= 36;
  if (n > 36) return "";
  s[0] = A[n];
  s.erase(0, s[0] == ' '); while (!s.empty() && s.back() == ' ') s.pop_back();
  return s.find(' ') == std::string::npos && s[0] != 'Q' ? s : "";
}
static const char* const TEXT = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ +-./?!\"#$%,&*()_'=[]{}<>|:;";
static const char* const SECTION[86] = {
  "AB","AK","AL","AR","AZ","BC","CO","CT","DE","EB","EMA","ENY","EPA","EWA","GA","GH","IA","ID","IL","IN","KS","KY","LA","LAX","NS","MB","MDC","ME","MI",
  "MN","MO","MS","MT","NC","ND","NE","NFL","NH","NL","NLI","NM","NNJ","NNY","TER","NTX","NV","OH","OK","ONE","ONN","ONS","OR","ORG","PAC","PR","QC","RI",
  "SB","SC","SCV","SD","SDG","SF","SFL","SJV","SK","SNJ","STX","SV","TN","UT","VA","VI","VT","WCF","WI","WMA","WNY","WPA","WTX","WV","WWA","WY","DX","PE","NB"};
static const char* const PHRASE[18] = {"AGN?","CALL?","AGN CALL","NR?","AGN NR","EXCH?","STATE?","SECTION?","ZONE?","GRID?","RPRT?","QSL TU","TU","QRZ?","QSO B4","WAIT","NIL?","OK?"};

// The words of one 34-bit frame, or "" if the frame breaks any rule of the format.
inline std::string words(uint64_t frame) {
  if (frame >> 1 & 1) return "";
  uint32_t w = uint32_t(frame >> 2);
  if (!w) return "";
  auto bits = [&](int from, int n) { return w >> (32 - from - n) & ((1u << n) - 1); };   // from counts from the left, starting at 0
  auto digits = [](unsigned v, int n) { std::string s = std::to_string(v); return s.size() < size_t(n) ? std::string(n - s.size(), '0') + s : s; };
  auto token = [](unsigned longer, unsigned v) {
    static const char* D = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    if (longer ? v < 1296 || v >= 46656 : v >= 1296) return std::string();
    std::string s; for (int i = 0; i < (longer ? 3 : 2); i++) { s.insert(s.begin(), D[v % 36]); v /= 36; }
    return s;
  };
  int type = w & 3;
  if (type == 3) { std::string s; for (int i = 0; i < 5; i++) s += TEXT[bits(i * 6, 6)]; return s; }
  if (type < 2) {
    std::string c = call28(bits(0, 28)); int n = bits(28, 2);
    if (c.empty() || (type && n > 1)) return "";
    if (type) return n ? "TU NOW " + c : c + " AGN?";
    return n == 0 ? "CQ " + c + " CQ" : n == 1 ? c : n == 2 ? "TU " + c + " CQ" : c + " TU";
  }
  std::string rst = bits(0, 1) ? "599 " : "";
  switch (bits(27, 3)) {
    case 0: { unsigned kind = bits(1, 4), v = bits(5, 17); if (kind > 7 || bits(22, 5) || (kind == 6 && v > 9999)) return ""; return rst + digits(v, kind ? 1 : 3); }
    case 1: { std::string t = token(bits(5, 1), bits(6, 16)); return bits(1, 4) > 4 || bits(22, 5) || t.empty() ? "" : rst + t; }
    case 2: {
      if (bits(26, 1)) return "";
      if (bits(0, 3) == 0) { unsigned z = bits(3, 6); std::string t = token(bits(9, 1), bits(10, 16)); return z < 1 || z > 40 || t.empty() ? "" : digits(z, 2) + " " + t; }
      if (bits(0, 3) == 1) { unsigned n = bits(3, 6), c = bits(9, 3), s = bits(12, 7); return n < 1 || n > 32 || c > 5 || s < 1 || s > 86 || bits(19, 7) ? "" : std::to_string(n) + char('A' + c) + " " + SECTION[s - 1]; }
      return "";
    }
    case 3: { unsigned m = bits(15, 11); return m > 1439 || bits(26, 1) ? "" : rst + digits(bits(1, 14), 3) + " " + digits(m / 60, 2) + digits(m % 60, 2); }
    case 4: {
      if (bits(0, 4) == 0) return bits(4, 7) > 17 || bits(11, 16) ? "" : PHRASE[bits(4, 7)];
      if (bits(0, 4) == 1) { unsigned g = bits(5, 15); if (g > 32399 || bits(20, 7)) return ""; std::string s{char('A' + g / 1800), char('A' + g / 100 % 18), char('0' + g / 10 % 10), char('0' + g % 10)}; return (bits(4, 1) ? "599 " : "") + s; }
      return "";
    }
  }
  return "";
}

// ---- Error correction
inline unsigned crc12(uint64_t v, int n) {              // remainder; zero for a good 46-bit word
  unsigned r = 0;
  for (int i = n - 1; i >= 0; i--) { bool top = r >> 11 & 1; r = (r << 1 | (v >> i & 1)) & 0xFFF; if (top) r ^= 0x80F; }
  return r;
}
inline int toneFor(unsigned reg) {                      // reg: this bit and the 9 before it, newest lowest
  int a = __builtin_parity(reg & 01167), b = __builtin_parity(reg & 01545);
  return 2 * a + (a ^ b);
}
using Metric = std::array<std::array<double, 4>, kData>;
/** Most likely frame for these tone strengths. The code is circular, so the search goes round twice. */
inline bool correct(const Metric& m, uint64_t& frame, std::array<int, kData>& tones) {
  static const auto TONE = [] { std::array<uint8_t, 1024> t{}; for (int i = 0; i < 1024; i++) t[i] = uint8_t(toneFor(i)); return t; }();
  static thread_local uint8_t from[kData][512];
  std::array<double, 512> now{}, next{};
  for (int lap = 0; lap < 2; lap++) for (int i = 0; i < kData; i++) {
    for (int s = 0; s < 512; s++) {                     // s: newest 9 bits after this symbol
      int p0 = s >> 1, p1 = p0 | 256;
      double a = now[p0] + m[i][TONE[p0 << 1 | (s & 1)]], b = now[p1] + m[i][TONE[p1 << 1 | (s & 1)]];
      from[i][s] = b > a; next[s] = std::max(a, b);
    }
    now.swap(next);
  }
  for (int tries = 0; tries < 4; tries++) {
    int end = int(std::max_element(now.begin(), now.end()) - now.begin()), s = end; now[end] = -1e300;
    uint64_t word = 0;
    for (int i = kData - 1; i >= 0; i--) { word |= uint64_t(s & 1) << (kData - 1 - i); tones[i] = TONE[((s >> 1) | from[i][s] << 8) << 1 | (s & 1)]; s = s >> 1 | from[i][s] << 8; }
    if (s != end || crc12(word, 46)) continue;
    frame = word >> 12;
    if (!words(frame).empty()) return true;
  }
  return false;
}

inline void fft(C* x, int n) {
  for (int i = 1, j = 0; i < n; i++) { int b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) std::swap(x[i], x[j]); }
  for (int len = 2; len <= n; len <<= 1) {
    static thread_local std::vector<C> turns[32]; std::vector<C>& w = turns[__builtin_ctz(unsigned(len))];   // worked out once for each length
    if (w.empty()) for (int i = 0; i < len / 2; i++) w.push_back(std::polar(1.0, -kTwoPi * i / len));
    for (int i = 0; i < n; i += len) for (int k = 0; k < len / 2; k++) {
      const C a = x[i + k], c = x[i + k + len / 2], b(c.real() * w[k].real() - c.imag() * w[k].imag(), c.real() * w[k].imag() + c.imag() * w[k].real());
      x[i + k] = a + b; x[i + k + len / 2] = a - b;
    }
  }
}

/** One message, growing as its frames arrive. hz is the middle of the signal. */
struct Message { int id; double hz, last; std::string text; bool open, plain; };

class Band {
  static constexpr int kBins = 480, kStep = 118, kRows = 1024;         // up to 3750 Hz; a quarter frame of hops
  std::vector<float> rows = std::vector<float>(kRows * kBins);
  std::vector<double> audio; long base = 0, row = 0, next = 0;         // audio[0] is sample `base`
  int ids = 0;
  struct Seen { double hz; long at; }; std::vector<Seen> seen;
  float* at(long r) { return &rows[(r % kRows) * kBins]; }

  void spectrum() {                                                    // two rows per transform
    while (base + long(audio.size()) >= (row + 1) * kHop + kSym) {
      C z[kFft] = {};
      const double* a = &audio[row * kHop - base], *b = a + kHop;
      for (int i = 0; i < kSym; i++) z[i] = C(a[i], b[i]);
      fft(z, kFft);
      float* p = at(row), *q = at(row + 1);
      for (int k = 1; k < kBins; k++) { C u = z[k], v = std::conj(z[kFft - k]); p[k] = float(std::norm(u + v)); q[k] = float(std::norm(u - v)); }
      p[0] = q[0] = 0; row += 2;
    }
  }
  // Strength and phase of each tone in each symbol, all against one steady carrier at the lowest tone. `sync`: only the tone that belongs there.
  void phasors(long start, double f0, int symbols, C out[][4], bool sync = false) {
    for (int s = 0; s < symbols; s++) for (int k = 0; k < 4; k++) {
      if (sync && k != SYNC[s]) continue;
      double f = f0 + k * kSpacing; long t = start + s * kSym;
      C step = std::polar(1.0, -kTwoPi * f / kRate), w = std::polar(1.0, std::fmod(-kTwoPi * f0 / kRate * double(s * kSym), kTwoPi));
      double x = w.real(), y = w.imag(), re = 0, im = 0; const double c = step.real(), d = step.imag();
      for (int i = 0; i < kSym; i++) { long j = t + i - base; if (j >= 0 && j < long(audio.size())) { re += audio[j] * x; im += audio[j] * y; } const double nx = x * c - y * d; y = x * d + y * c; x = nx; }
      out[s][k] = C(re, im);
    }
  }
  static double coherent(const C p[][4], double df) {
    C sum = 0; for (int i = 0; i < kSync; i++) sum += p[i][SYNC[i]] * std::polar(1.0, -kTwoPi * df * (i + .5) * kSym / kRate);
    return std::norm(sum);
  }
  bool decode(long start, double f0) {
    C p[kFrame][4]; double best = 0, bestDf = 0; long bestT = start;
    for (int pass = 0, span = 32, step = 8; pass < 2; pass++, span = 6, step = 2) {
      long mid = bestT; if (pass) { f0 += bestDf; bestDf = 0; best = 0; }
      for (long t = mid - span; t <= mid + span; t += step) {
        phasors(t, f0, kSync, p, true);
        for (double df = -4; df <= 4; df += .5) { double v = coherent(p, df); if (v > best) { best = v; bestT = t; bestDf = df; } }
      }
    }
    f0 += bestDf;
    phasors(bestT, f0, kFrame, p);
    int hits = 0; double all = 0;
    for (int i = 0; i < kSync; i++) { int k = 0; for (int j = 0; j < 4; j++) { all += std::norm(p[i][j]); if (std::norm(p[i][j]) > std::norm(p[i][k])) k = j; } hits += k == SYNC[i]; }
    if (hits < 7) return false;
    double mean = 0; for (auto& s : p) for (C v : s) mean += std::norm(v); mean = std::sqrt(mean / (kFrame * 4));
    // First treat each symbol alone, then in phase with its neighbours, which hears weaker but steadier signals.
    for (int L : {1, 2, 4}) {
      Metric m; for (auto& r : m) r.fill(0);
      for (int i = 0; i < kData; i += L) {
        int n = std::min(L, kData - i);
        for (int c = 0; c < 1 << 2 * n; c++) {
          C sum = 0; for (int j = 0; j < n; j++) sum += p[kSync + i + j][c >> 2 * j & 3];
          double v = std::abs(sum) / mean; if (L == 1) v *= v;
          for (int j = 0; j < n; j++) { double& r = m[i + j][c >> 2 * j & 3]; r = std::max(r, v); }
        }
      }
      uint64_t frame; std::array<int, kData> tones;
      if (!correct(m, frame, tones)) continue;
      // A 12-bit check alone lets noise through now and then, so the tones must also stand out.
      double own = 0, total = 0; for (int i = 0; i < kData; i++) for (int k = 0; k < 4; k++) { double e = std::norm(p[kSync + i][k]); total += e; if (k == tones[i]) own += e; }
      if (own / total < minShare) continue;
      accept(frame, bestT, f0, own / total);
      return true;
    }
    return false;
  }
  void accept(uint64_t frame, long start, double f0, double) {
    double hz = f0 + 1.5 * kSpacing, t = start / kRate;
    for (Seen& s : seen) if (std::fabs(s.hz - hz) < 12 && std::labs(s.at - start) < 400) return;
    seen.push_back({hz, start}); if (seen.size() > 64) seen.erase(seen.begin());
    std::string w = words(frame); bool plain = (frame >> 2 & 3) == 3, end = frame & 1;
    Message* m = nullptr; int gap = 0;
    for (Message& o : messages) for (int n = 1; n <= 3; n++)
      if (o.open && std::fabs(t - o.last - n * kPeriod) < .1 && std::fabs(hz - o.hz) < 10 + 3 * (n - 1)) { m = &o; gap = n; }
    if (!m) { messages.push_back({++ids, hz, t, "", true, true}); m = &messages.back(); }
    else if (gap > 1) { m->text += "... "; }
    if (!m->text.empty() && !(plain && m->plain) && m->text.back() != ' ') m->text += ' ';
    m->text += w; m->plain = plain; m->last = t; m->open = !end;
    while (end && !m->text.empty() && m->text.back() == ' ') m->text.pop_back();
    changed = true; heard++;
  }
  void search(long from) {
    struct Cell { float score; long r; int f; }; std::vector<Cell> found;
    std::vector<float> grid(size_t(kStep + 2) * kBins);
    int lo = int(low / kBin), hi = std::min(int((high - 3 * kSpacing) / kBin), kBins - 13);
    for (int t = 0; t < kStep + 2; t++) for (int f = lo; f <= hi; f++) {
      float own = 0, all = 1e-20f;
      for (int i = 0; i < kSync; i++) { const float* r = at(from - 1 + t + i * kPer) + f; own += r[SYNC[i] * kTone]; all += r[0] + r[kTone] + r[2 * kTone] + r[3 * kTone]; }
      grid[size_t(t) * kBins + f] = own / all;
    }
    for (int t = 1; t <= kStep; t++) for (int f = lo + 1; f < hi; f++) {
      const float* g = &grid[size_t(t) * kBins + f]; float v = *g;
      if (v < .44f || v < g[-1] || v <= g[1] || v < g[-kBins] || v <= g[kBins]) continue;
      found.push_back({v, from - 1 + t, f});
    }
    std::sort(found.begin(), found.end(), [](const Cell& a, const Cell& b) { return a.score > b.score; });
    std::vector<Cell> done; int tries = 0;
    for (const Cell& c : found) {
      if (tries >= 16) break;
      bool near = false; for (const Cell& d : done) near |= std::abs(d.f - c.f) <= 3 && std::labs(d.r - c.r) <= 12;
      if (near) continue;
      tries++; if (decode(c.r * kHop, c.f * kBin)) done.push_back(c);
    }
  }
 public:
  double low = 200, high = 2900, minShare = .42; bool changed = false; int heard = 0;
  std::vector<Message> messages;                       // open ones, and those just finished
  double now() const { return (base + long(audio.size())) / kRate; }
  void feed(const double* x, size_t n) {
    audio.insert(audio.end(), x, x + n);
    spectrum();
    while (row > next + kStep + kFrame * kPer + kPer) {
      if (next > 0) search(next);
      next += kStep;
      for (Message& m : messages) if (m.open && next * kHop / kRate - m.last > 3 * kPeriod + .2) { m.open = false; changed = true; }
      long keep = std::max(0L, (next - 16) * kHop);
      if (keep > base) { audio.erase(audio.begin(), audio.begin() + (keep - base)); base = keep; }
    }
  }
  void tidy() { messages.erase(std::remove_if(messages.begin(), messages.end(), [](const Message& m) { return !m.open; }), messages.end()); changed = false; }
};

#ifndef RX_ONLY
constexpr size_t kLongest = 80;                          // characters in one message; receivers cut off the rest
/** The one-frame codes a piece of text can use, whole: callsigns and CQs, set phrases, numbers, grids, reports. */
inline std::vector<uint32_t> codes(const std::string& s) {
  std::vector<uint32_t> out; const std::string A = " 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ", D = A.substr(1);
  auto offer = [&](uint32_t w) { if (words(uint64_t(w) << 2) == s) out.push_back(w); };          // must read back exactly
  auto call = [&](std::string c, uint32_t n2, uint32_t i2) {
    if (c.size() < 3 || c.size() > 6 || c.find(' ') != std::string::npos) return;
    if (!isdigit(c[2])) c = " " + c; c.resize(std::max<size_t>(c.size(), 6), ' ');
    if (c.size() > 6 || A.find(c[0]) == std::string::npos || D.find(c[1]) == std::string::npos || !isdigit(c[2])) return;
    if (!isalpha(c[1]) && !isalpha(c[0])) return;
    uint32_t n = uint32_t(A.find(c[0]) * 36 + D.find(c[1])) * 10 + (c[2] - '0');
    for (int i = 3; i < 6; i++) { if (c[i] != ' ' && !isalpha(c[i])) return; n = n * 27 + (c[i] == ' ' ? 0 : c[i] - 'A' + 1); }
    offer((n + 6257896u) << 4 | n2 << 2 | i2);
  };
  size_t n = s.size(); auto starts = [&](const char* p) { return s.rfind(p, 0) == 0; };
  auto ends = [&](const std::string& p) { return n > p.size() && s.compare(n - p.size(), p.size(), p) == 0; };
  call(s, 1, 0);
  if (ends(" CQ")) { if (starts("CQ ")) call(s.substr(3, n - 6), 0, 0); if (starts("TU ")) call(s.substr(3, n - 6), 2, 0); }
  if (ends(" TU")) call(s.substr(0, n - 3), 3, 0);
  if (ends(" AGN?")) call(s.substr(0, n - 5), 0, 1);
  if (starts("TU NOW ")) call(s.substr(7), 1, 1);
  for (uint32_t i = 0; i < 18; i++) if (s == PHRASE[i]) offer(i << 21 | 4u << 2 | 2);
  uint32_t full = starts("599 "); std::string t = full ? s.substr(4) : s; size_t m = t.size();
  if (m && m < 7 && t.find_first_not_of("0123456789") == std::string::npos && std::stoul(t) < 131072) offer(full << 31 | 7u << 27 | uint32_t(std::stoul(t)) << 10 | 2);
  if (full && (m == 2 || m == 3) && t.find_first_not_of(D) == std::string::npos && t.find_first_not_of("0123456789") != std::string::npos) {
    uint32_t v = 0; for (char c : t) v = v * 36 + uint32_t(D.find(c)); offer(full << 31 | 3u << 27 | uint32_t(m == 3) << 26 | v << 10 | 1u << 2 | 2);
  }
  if (m == 4 && t[0] >= 'A' && t[0] <= 'R' && t[1] >= 'A' && t[1] <= 'R' && isdigit(t[2]) && isdigit(t[3]))
    offer(1u << 28 | full << 27 | uint32_t(((t[0] - 'A') * 18 + t[1] - 'A') * 100 + (t[2] - '0') * 10 + t[3] - '0') << 12 | 4u << 2 | 2);
  size_t gap = s.find(' ');
  if (gap == 2 || gap == 3) { unsigned count = unsigned(atoi(s.c_str())), cls = unsigned(s[gap - 1] - 'A'); if (count && count < 33 && cls < 6) for (uint32_t i = 0; i < 86; i++) if (s.substr(gap + 1) == SECTION[i]) offer(1u << 29 | count << 23 | cls << 20 | (i + 1) << 13 | 2u << 2 | 2); }
  return out;
}
/** Capitals, single spaces, and "#" for anything JTTY has no letter for. */
inline std::string normal(const std::string& text) {
  std::string s; for (unsigned char u : text) { char c = char(toupper(u)); if (isspace(u)) c = ' '; else if (!strchr(TEXT, c)) c = '#'; if (c != ' ' || (!s.empty() && s.back() != ' ')) s += c; }
  while (!s.empty() && s.back() == ' ') s.pop_back();
  return s;
}
/** One frame, and the stretch of text it carries. */
struct Piece { uint64_t frame; size_t at, next; };
/** One message of up to 80 characters, in as few frames as possible, from the letter `from` on. */
inline std::vector<Piece> packOne(const std::string& s, size_t from = 0) {
  struct Step { int frames; size_t next; uint32_t word; bool code; }; size_t n = s.size(); std::vector<Step> best(n + 1, {0, n, 0, false});
  for (size_t at = n; at-- > from;) {                                   // best way to send everything from here to the end
    uint32_t w = 0; for (size_t i = 0; i < 5; i++) w = w << 6 | uint32_t(strchr(TEXT, at + i < n ? s[at + i] : ' ') - TEXT);
    size_t to = std::min(n, at + 5); Step b{1 + best[to].frames, to, w << 2 | 3, false};
    if (at == 0 || s[at - 1] == ' ') for (size_t end = at + 1; end <= std::min(n, at + 16); end++) if (end == n || s[end] == ' ') {
      std::vector<uint32_t> c = codes(s.substr(at, end - at)); if (c.empty()) continue;
      size_t next = std::min(n, end + 1); int f = 1 + best[next].frames;    // receivers put a space after a code themselves
      if (f < b.frames || (f == b.frames && (!b.code || next > b.next))) b = {f, next, c[0], true};
    }
    best[at] = b;
  }
  std::vector<Piece> out; for (size_t at = from; at < n; at = best[at].next) out.push_back({uint64_t(best[at].word) << 2 | (best[at].next >= n), at, best[at].next});
  return out;
}
/**
 * Text of any length, as messages of up to 80 characters sent back to back, divided between words. `sent` holds frames that are
 * already on the air, which stay as they are; the rest follows on from them. Empty if it can't.
 */
inline std::vector<Piece> plan(const std::string& s, std::vector<Piece> sent = {}) {
  size_t from = sent.empty() ? 0 : sent.back().next, begin = from;      // begin: where the message under way starts
  if (from > s.size()) return {};
  if (!sent.empty() && !(sent.back().frame & 1)) {
    if (from == s.size()) return {};                                    // a message must end with a frame that says so
    for (size_t i = sent.size(); i-- > 0 && !(i + 1 < sent.size() && sent[i].frame & 1);) begin = sent[i].at;
  }
  while (from < s.size()) {
    if (from == begin && s[from] == ' ') { begin = ++from; continue; }
    size_t cut = s.size();
    if (cut - begin > kLongest) { size_t gap = s.rfind(' ', begin + kLongest); cut = gap == std::string::npos || gap < begin + 40 || gap <= from ? begin + kLongest : gap; }
    for (Piece p : packOne(s.substr(begin, cut - begin), from - begin)) sent.push_back({p.frame, p.at + begin, p.next + begin});
    begin = from = cut;
  }
  return sent;
}
inline std::vector<uint64_t> frames(const std::vector<Piece>& p) { std::vector<uint64_t> out; for (auto& x : p) out.push_back(x.frame); return out; }
inline std::vector<uint64_t> pack(const std::string& text) { return frames(plan(normal(text))); }
inline std::vector<int> starts(const std::vector<Piece>& pieces, size_t letters) {
  std::vector<int> out(letters); size_t i = 0;
  for (size_t f = 0; f < pieces.size(); f++) for (; i < letters && (i < pieces[f].next || f + 1 == pieces.size()); i++) out[i] = int(f) * kFrame * kSym;
  return out;
}
inline std::vector<double> modulate(const std::vector<uint64_t>& frames, double centre) {
  std::vector<int> tones;
  for (uint64_t f : frames) {
    tones.insert(tones.end(), SYNC, SYNC + kSync);
    uint64_t w = f << 12; w |= crc12(w, 46);
    unsigned reg = 0; for (int i = 8; i >= 0; i--) reg = reg << 1 | (w >> i & 1);
    for (int i = kData - 1; i >= 0; i--) { reg = (reg << 1 | (w >> i & 1)) & 1023; tones.push_back(toneFor(reg)); }
  }
  int n = int(tones.size()) * kSym; std::vector<double> out(n); double ph = 0, K = kTwoPi / 2 * std::sqrt(2 / std::log(2.0)) * 2;
  for (int i = 0; i < n; i++) {
    double tone = 0;
    for (int d = -1; d <= 1; d++) { int s = std::clamp(i / kSym + d, 0, int(tones.size()) - 1); double t = (i % kSym + .5) / kSym - .5 - d; tone += tones[s] * (std::erf(K * (t + .5)) - std::erf(K * (t - .5))) / 2; }
    ph = std::fmod(ph + kTwoPi * (centre - 1.5 * kSpacing + tone * kSpacing) / kRate, kTwoPi); out[i] = std::sin(ph);
  }
  return out;
}
#endif
}  // namespace jtty

/** JTTY at one spot, for the message view. Messages end with a line break. */
class JttyModem : public Modem {
  jtty::Band band; double centre; int id = 0; size_t shown = 0;
 public:
  JttyModem(double c) : centre(c) { band.low = std::max(100.0, c - 100); band.high = c + 100; }
#ifndef RX_ONLY
  std::vector<double> modulate(const std::string& t, std::vector<int>* starts = nullptr) override { auto p = jtty::plan(jtty::normal(t)); if (starts) *starts = jtty::starts(p, t.size()); return jtty::modulate(jtty::frames(p), centre); }
#endif
  std::string feed(const double* x, size_t n) override {
    band.feed(x, n);
    if (!band.changed) return "";
    std::string out;
    for (auto& m : band.messages) {
      if (std::fabs(m.hz - centre) > 40) continue;
      if (m.id != id) { id = m.id; shown = 0; }
      if (m.text.size() > shown) { out += m.text.substr(shown); shown = m.text.size(); }
      if (!m.open) out += '\n';
    }
    band.tidy(); return out;
  }
  std::string flush() override { std::vector<double> z(size_t(kRate * 4.5)); return feed(z.data(), z.size()); }
  double tuned() const override { return centre; }
  bool active() const override { for (auto& m : band.messages) if (m.open && std::fabs(m.hz - centre) <= 40) return true; return false; }
};
