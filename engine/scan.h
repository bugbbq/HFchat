// Finds the signals in the whole passband, works out which mode each one is, and reads it.
// Included at the end of modem.h.
#pragma once
#include <map>

/** One signal on the waterfall. `fresh` is text not yet collected. Mode "Gone": a wrong guess, to be taken off the waterfall. */
struct Signal { int id; std::string mode; double hz; bool on; double last; std::string fresh; bool changed; double since; bool told = false; };   // told: an RSID has just named it

class Scanner {
  static constexpr int kFft = 2048, kKeep = 160000, kMost = 960;       // 20 s of sound; up to 3750 Hz
  static constexpr double kBin = kRate / kFft;
  int bins = 768;                                                      // up to 3000 Hz, or further if the radio passes more
  struct Trial { std::string mode; double hz, width; std::unique_ptr<Modem> rx; double since; int spot; Signal* sig; double heard; std::string text; bool told = false; };   // told: named by an RSID, but not heard yet
  struct Spot { double hz, until; int kind; }; struct Later { double hz, at; int spot; };
  std::vector<double> ring = std::vector<double>(kKeep), power = std::vector<double>(kMost), slow = power, base = power;
  long total = 0; int ids = 0, spots = 0;
  std::vector<Trial> trials; std::vector<Spot> tried; std::vector<Later> later; std::map<int, Signal*> jt;
  jtty::Band band; rsid::Reader announcements;
  double settle = 0;
  double now() const { return total / kRate; }

  static double width(const std::string& m) { return m == "PSK31" ? 40 : m == "PSK63" ? 80 : m == "PSK125" ? 160 : span(m); }
  static bool rtty(const std::string& m) { return m[0] == 'R'; }
  // Signals are looked for in four sizes: PSK and RTTY, about 125 Hz, 250 to 500 Hz, and 1000 Hz.
  enum { Narrow, Small, Wide, Broad };
  static int kind(const std::string& m) { return m[0] == 'P' || rtty(m) ? Narrow : width(m) < 200 ? Small : width(m) < 700 ? Wide : Broad; }
  static bool wide(const std::string& m) { return kind(m) != Narrow; }
  // Only modes that give themselves away by their error correction, or by text nothing else would make, are named. FSQ, IFKP and QPSK
  // aren't, unless an RSID announces them: their receivers read a kind of text in many other signals.
  static const std::vector<const char*>& modes(int kind) {
    static const std::vector<const char*> of[] = {{"PSK31", "PSK63", "PSK125", "RTTY-45"}, {"Olivia-4/125", "Olivia-8/125", "Contestia-4/125", "Contestia-8/125"},
      {"Olivia-8/250", "Contestia-8/250", "Olivia-8/500", "Olivia-16/500", "Contestia-8/500", "Olivia-4/250", "Olivia-4/500", "Contestia-4/250", "Contestia-16/250", "Contestia-4/500", "Contestia-16/500", "MFSK-8", "MFSK-16", "MFSK-32", "THOR-8", "THOR-11", "THOR-16", "THOR-22", "MT63-500L"},
      {"Olivia-32/1000", "Olivia-16/1000", "Olivia-8/1000", "Contestia-16/1000", "Contestia-32/1000", "MFSK-64", "MT63-1000L", "MT63-1000S"}};
    return of[kind];
  }
  // DominoEX has no error correction, so its receivers must be placed well. They start a little later, when the signal has shown its edges.
  static const std::vector<const char*>& dominos() { static const std::vector<const char*> all = {"DominoEX-8", "DominoEX-11", "DominoEX-16", "DominoEX-22"}; return all; }
  void startDominos() {
    for (size_t i = 0; i < later.size();) {
      const Later l = later[i]; if (now() < l.at) { i++; continue; } later.erase(later.begin() + long(i));
      if (taken(l.hz - 60, l.hz + 60)) continue;
      int c = int(l.hz / kBin), a = std::max(26, c - 72), b = std::min(bins - 1, c + 72); double sum = 0, low = l.hz, high = l.hz, run = 0;
      double top = 0; for (int j = a; j <= b; j++) top = std::max(top, slow[j] - base[j]); auto over = [&](int j) { return std::max(0.0, std::min(slow[j] - base[j], top * .1)); };   // count strong and weak tones nearly alike
      for (int j = a; j <= b; j++) sum += over(j);
      for (int j = a; j <= b; j++) { double was = run; run += over(j); if (was < .04 * sum && run >= .04 * sum) low = j * kBin; if (was < .96 * sum && run >= .96 * sum) high = j * kBin; }
      for (const char* m : dominos()) start(m, (low + high) / 2, l.spot, 12);
      return;
    }
  }
  /** Seconds a trial gets. The slowest modes need several seconds for each few letters. */
  static double patience(const std::string& m) { return kind(m) == Narrow ? 5 : kind(m) == Small || m == "MT63-500L" ? 26 : m[0] == 'D' ? 12 : 14; }
  // How sure a receiver must be before it is believed. Those that read anything with tones in it as a kind of text need more.
  static double bar(const std::string& m) { return m[0] == 'M' || m[0] == 'T' || m[0] == 'R' || m == "PSK125" ? 2 : m[0] == 'D' ? 1.1 : m[0] == 'Q' ? 2.5 : m.find("-4/") != std::string::npos ? 1.5 : 1; }
  void replay(Modem& m, double seconds, std::string& text) {
    long n = std::min<long>({long(seconds * kRate), total, kKeep}); std::vector<double> x(n);
    for (long i = 0; i < n; i++) x[i] = ring[(total - n + i) % kKeep];
    for (long i = 0; i < n; i += 1024) text += m.feed(&x[i], size_t(std::min<long>(1024, n - i)));
  }
  void look() {
    std::vector<jtty::C> z(kFft);
    for (int i = 0; i < kFft; i++) z[i] = ring[(total - kFft + i) % kKeep] * (.5 - .5 * std::cos(kTwoPi * i / kFft));
    jtty::fft(z.data(), kFft);
    for (int i = 0; i < kMost; i++) { double p = std::norm(z[i]); power[i] += (p - power[i]) * .25; slow[i] += (p - slow[i]) * .06; }
  }
  bool taken(double lo, double hi) const {
    for (auto& s : signals) if (s->mode != "Gone" && now() - s->last < 12 && s->hz + width(s->mode) / 2 > lo && s->hz - width(s->mode) / 2 < hi) return true;
    return false;
  }
  void start(const std::string& mode, double hz, int spot, double history) {
    trials.push_back({mode, hz, width(mode), makeModem(mode, hz), now(), spot, nullptr, now(), ""});
    Trial& t = trials.back(); replay(*t.rx, history, t.text);
  }
  void propose() {
    // When the whole band jumps at once (sound starting, a change of gain), that is noise: learn its level afresh.
    auto middle = [](const std::vector<double>& p) { std::vector<double> v(p.begin() + 52, p.begin() + 748); std::nth_element(v.begin(), v.begin() + long(v.size() / 2), v.end()); return v[v.size() / 2]; };
    if (middle(power) > 2.5 * middle(slow) + 1e-9) { slow = power; tried.clear(); settle = now() + .7; }
    if (now() < settle) return;
    // How far up the radio's filter goes. Past it there is next to nothing, and an edge there would look like a signal.
    for (const double least = middle(slow) * .2; bins < kMost; bins += 16) { double e = 0; for (int i = 0; i < 24; i++) e += slow[size_t(std::min(kMost - 1, bins + i))] / 24; if (e < least) break; }
    while (bins > 768) { double e = 0; for (int i = 1; i <= 16; i++) e += slow[size_t(bins - i)] / 16; if (e >= middle(slow) * .1) break; bins -= 16; }
    band.high = std::min(3600., bins * kBin - 100);
    // The local noise level: the quieter part of what is within 400 Hz.
    for (int i = 0; i < bins; i += 16) {
      int a = std::max(26, i - 100), b = std::min(bins - 1, i + 100); if (b <= a) continue;
      std::vector<double> v(slow.begin() + a, slow.begin() + b); std::nth_element(v.begin(), v.begin() + long(v.size() / 4), v.end());
      for (int j = i; j < std::min(bins, i + 16); j++) base[j] = v[v.size() / 4] * 1.12 + 1e-12;
    }
    int busy[4] = {}; std::vector<int> open;
    for (auto& t : trials) if (!t.sig && std::find(open.begin(), open.end(), t.spot) == open.end()) { open.push_back(t.spot); busy[kind(t.mode)]++; }
    int& narrow = busy[Narrow];
    tried.erase(std::remove_if(tried.begin(), tried.end(), [&](const Spot& s) { return s.until < now(); }), tried.end());
    auto recent = [&](double hz, int k, double near) { for (auto& s : tried) if (s.kind == k && std::fabs(s.hz - hz) < near) return true; return false; };
    struct Peak { double level, hz; };
    auto pick = [&](int half, int step, double need, const std::vector<double>& from) {
      std::vector<Peak> out;
      for (int c = std::max(half, 52); c < bins - half; c += step) {
        double e = 0, at = 0; for (int i = c - half; i <= c + half; i++) { double p = from[i] / base[i]; e += p; at += std::max(0.0, p - 1) * i; }
        double excess = 0; for (int i = c - half; i <= c + half; i++) excess += std::max(0.0, from[i] / base[i] - 1);
        double level = e / (2 * half + 1);
        if (half > 8) {                                                // a wide mode fills its whole width; a few narrow signals do not
          std::vector<double> v; for (int i = c - half; i <= c + half; i++) v.push_back(from[i] / base[i]);
          std::nth_element(v.begin(), v.begin() + half / 2, v.end()); level = v[half / 2];
        }
        if (level > need) out.push_back({level, (excess > 0 ? at / excess : c) * kBin});
      }
      std::sort(out.begin(), out.end(), [](const Peak& a, const Peak& b) { return a.level > b.level; });
      return out;
    };
    for (const Peak& p : pick(4, 2, 3.2, power)) {
      if (narrow >= 8) break;
      if (recent(p.hz, Narrow, 40) || taken(p.hz - 10, p.hz + 10)) continue;
      // The edges of a strong signal look like weaker copies of it on either side.
      int at = int(p.hz / kBin); double here = 0; bool edge = false; for (int i = std::max(0, at - 4); i <= std::min(bins - 1, at + 4); i++) here = std::max(here, power[i]);
      for (int i = std::max(0, at - 32); i <= std::min(bins - 1, at + 32); i++) edge |= std::abs(i - at) > 5 && power[i] > here * (std::abs(i - at) < 12 ? 4 : 30);
      if (edge) continue;
      ++spots; start("PSK31", p.hz, spots, 3);
      // An idling PSK63 signal is two steady tones, so the peak may be either edge of it.
      for (double off : {0., -31.25, 31.25}) start("PSK63", p.hz + off, spots, 3);
      for (double off : {0., -62.5, 62.5}) start("PSK125", p.hz + off, spots, 3);
      // RTTY is two tones, and this peak is one of them.
      for (double off : {-85., 85.}) start("RTTY-45", p.hz + off, spots, 4);
      tried.push_back({p.hz, now() + 6, Narrow}); narrow++;
    }
    startDominos();
    // One wider spot at a time: starting its receivers with the last seconds of sound is a lot of work at once.
    if (now() < 6) return;
    auto begin = [&](int k, double hz, double seconds) { ++spots; for (const char* m : modes(k)) start(m, hz, spots, seconds); tried.push_back({hz, now() + patience(modes(k)[0]) + 6, k}); };
    for (const Peak& p : pick(31, 8, 1.2, slow)) {
      if (busy[Wide] >= 4) break;
      if (recent(p.hz, Wide, 130) || taken(p.hz - 60, p.hz + 60)) continue;
      begin(Wide, p.hz, 12); later.push_back({p.hz, now() + 4, spots}); return;
    }
    for (const Peak& p : pick(14, 4, 1.5, slow)) {
      if (busy[Small] >= 2) break;
      if (recent(p.hz, Small, 60) || taken(p.hz - 40, p.hz + 40)) continue;
      // It has to end where a signal of this width does.
      int c = int(p.hz / kBin); double in = 0, left = 0, right = 0; for (int i = -14; i <= 14; i++) in += slow[std::clamp(c + i, 0, bins - 1)] / 29; for (int i = 22; i < 30; i++) { left += slow[std::max(0, c - i)] / 8; right += slow[std::min(bins - 1, c + i)] / 8; }
      if (std::max(left, right) - base[c] > .4 * (in - base[c])) continue;
      begin(Small, p.hz, 18); return;
    }
    // A signal 1000 Hz wide fills everything the noise level is taken from nearby, so here that comes from the whole passband.
    if (busy[Broad] >= 1) return;
    std::vector<double> even(bins), v(slow.begin() + 80, slow.begin() + 690); std::nth_element(v.begin(), v.begin() + long(v.size() / 5), v.end()); const double quiet = v[v.size() / 5] * 1.15 + 1e-12;
    for (int i = 40; i < bins - 12; i++) { std::vector<double> near(slow.begin() + i - 12, slow.begin() + i + 13); std::nth_element(near.begin(), near.begin() + 8, near.end()); even[i] = near[8]; }
    for (int i = 40; i < bins; i++) {
      int a = i, gap = 0, b = i; for (; i < bins && gap < 14; i++) if (even[i] > 1.4 * quiet) { gap = 0; b = i; } else gap++;
      double lo = a * kBin, hi = b * kBin, hz = (lo + hi) / 2; if (hi - lo < 750 || hi - lo > 1250 || recent(hz, Broad, 200) || taken(hz - 200, hz + 200)) continue;
      begin(Broad, hz, 12); return;
    }
  }
  Signal* claim(const std::string& mode, double hz) {
    // A station that comes back after a pause keeps its label. A wide one may have been placed less exactly the first time.
    for (auto& s : signals) if (s->mode == mode && std::fabs(s->hz - hz) < std::max(12.0, width(mode) / (wide(mode) && now() - s->last > 5 ? 4 : 8)) && now() - s->last < 90) { s->hz = hz; s->since = s->last = now(); return s.get(); }
    signals.push_back(std::make_unique<Signal>(Signal{++ids, mode, hz, true, now(), "", true, now()}));
    return signals.back().get();
  }
  static std::string clean(std::string s) { for (char& c : s) if ((unsigned char)c < 32) c = ' '; return s; }
  /** How far past its bar a trial is, or 0 if what it reads can't be right. */
  double claimOf(const Trial& t) const {
    // Two narrow signals side by side can pass for one PSK125 signal that sends only spaces.
    if (t.mode == "PSK125" && std::count_if(t.text.begin(), t.text.end(), [](unsigned char c) { return isalnum(c); }) < 15) return 0;
    if (t.mode == "PSK63" && t.rx->sure() >= 1) {                      // the middle of a PSK125 signal reads as PSK63
      double in = 0, out = 0; int c = int(std::lround(t.rx->tuned() / kBin)); for (int i = 1; i < 26; i++) for (int j : {c - i, c + i}) if (j > 0 && j < bins) (i * kBin < 47 ? in : out) += std::max(0.0, power[j] - base[j]);
      if (out > .08 * in) return 0;
    }
    if (rtty(t.mode)) {                                                // one tone of an RTTY signal can pass for either tone of another
      auto tone = [&](double hz) { double e = 0; int c = int(std::lround(hz / kBin)); for (int i = c - 5; i <= c + 5; i++) if (i > 0 && i < bins) e += std::max(0.0, slow[i] - base[i]); return e; };
      const double low = tone(t.rx->tuned() - 85), high = tone(t.rx->tuned() + 85);
      if (std::min(low, high) < .06 * std::max(low, high)) return 0;
    }
    if (t.mode.find('/') != std::string::npos) {                       // Olivia and Contestia turn into other letters when heard half a signal too high or low
      const double hz = t.rx->tuned(), q = t.width / 4; auto part = [&](double from) { double e = 0; int a = std::max(1, int((hz + from) / kBin)), b = std::min(bins - 1, int((hz + from + q) / kBin)); for (int i = a; i <= b; i++) e += std::max(0.0, slow[i] - base[i]); return e; };
      for (int s : {-1, 1}) { auto at = [&](int n) { return part(s > 0 ? n * q : -(n + 1) * q); }; if (at(2) > .3 * at(1) && at(-2) < .1 * at(1)) return 0; }   // it goes on beyond one edge, and doesn't reach the other
    }
    // THOR sends the very same tones. Its error correction tells which it is.
    if (t.mode[0] == 'D') for (auto& o : trials) if (o.spot == t.spot && o.mode[0] == 'T' && o.mode.substr(4) == t.mode.substr(8) && o.rx->sure() > .4) return 0;
    return t.rx->sure() / bar(t.mode);
  }
  void judge() {
    std::vector<int> over;
    for (auto& t : trials) {
      const double claims = t.sig ? 0 : claimOf(t); if (claims < 1) continue;
      bool best = true; for (auto& o : trials) if ((o.spot == t.spot || (wide(o.mode) && wide(t.mode) && std::fabs(o.hz - t.hz) < (o.width + t.width) / 2)) && !o.sig && claimOf(o) > claims) best = false;
      if (!best || std::find(over.begin(), over.end(), t.spot) != over.end()) continue;
      double hz = t.rx->tuned();
      // A receiver beside a strong PSK signal can read it too, but there one half of the passband is far stronger.
      if (!wide(t.mode) && !rtty(t.mode)) {
        int c = int(std::lround(hz / kBin)), n = int(t.width / 2 / kBin); double left = 0, right = 0;
        for (int i = 1; i <= n; i++) { left += power[std::max(0, c - i)]; right += power[std::min(bins - 1, c + i)]; }
        if (std::max(left, right) > 8 * std::min(left, right)) continue;
      }
      over.push_back(t.spot);
      // One tone of a DominoEX signal can pass for PSK for a moment.
      if (t.mode[0] == 'D') for (auto& o : trials) if (o.sig && kind(o.mode) == Narrow && std::fabs(o.sig->hz - hz) < t.width / 2 && now() - o.sig->since < 20) { o.sig->mode = "Gone"; o.sig->on = false; o.sig->fresh.clear(); o.sig->changed = true; }
      if (taken(hz - t.width / 4, hz + t.width / 4)) continue;         // another trial has this one already
      t.sig = claim(t.mode, hz); t.sig->fresh += clean(t.text); t.sig->changed = true; t.heard = now();
    }
    for (auto& t : trials) if (t.sig) {
      bool on = t.rx->active(); if (on) { t.told = false; t.heard = t.sig->last = now(); if (std::fabs(t.sig->hz - t.rx->tuned()) > 3) { t.sig->hz = t.rx->tuned(); t.sig->changed = true; } }
      bool show = now() - t.heard < 2; if (show != t.sig->on) { t.sig->on = show; t.sig->changed = true; }
    }
    trials.erase(std::remove_if(trials.begin(), trials.end(), [&](const Trial& t) {
      if (t.told && now() - t.since > 20) { t.sig->mode = "Gone"; t.sig->on = false; t.sig->changed = true; return true; }   // announced, but nothing came
      if (t.sig && t.sig->mode == "Gone") return true;
      if (t.sig) return now() - t.heard > 25;
      return std::find(over.begin(), over.end(), t.spot) != over.end() || now() - t.since > patience(t.mode);
    }), trials.end());
    signals.erase(std::remove_if(signals.begin(), signals.end(), [&](const std::unique_ptr<Signal>& s) {
      for (auto& t : trials) if (t.sig == s.get()) return false;
      for (auto& j : jt) if (j.second == s.get()) return false;
      return !s->changed && (s->mode == "Gone" || now() - s->last > 90);
    }), signals.end());
  }
  // JTTY frames carry an error check, so another mode that seemed to start with one, in the same place, was a wrong guess.
  void correctGuesses(const jtty::Message& m) {
    for (auto& s : signals) if (s->mode != "JTTY" && s->mode != "Gone" && std::fabs(s->hz - m.hz) < 75 && s->since > m.last - 1) {
      trials.erase(std::remove_if(trials.begin(), trials.end(), [&](const Trial& t) { return t.sig == s.get(); }), trials.end());
      s->mode = "Gone"; s->on = false; s->fresh.clear(); s->changed = true;
    }
  }
  /** A station has sent an RSID: it says which mode comes next, and where. */
  void announced(const rsid::Found& f) {
    const double half = width(f.mode) / 2;
    for (auto& t : trials) if (t.sig && t.mode == f.mode && std::fabs(t.sig->hz - f.hz) < std::max(12.0, half / 2)) { t.heard = std::max(t.heard, now() - 15); t.sig->told = t.sig->changed = true; return; }   // some send it again at the end
    // Whatever was being tried here was a guess. A label that came with the burst was a wrong one.
    trials.erase(std::remove_if(trials.begin(), trials.end(), [&](const Trial& t) {
      if (std::fabs((t.sig ? t.sig->hz : t.hz) - f.hz) > (kind(t.mode) == Narrow ? 100 : half + t.width / 2)) return false;
      if (!t.sig) return true; if (now() - t.sig->since > 4) return false;
      t.sig->mode = "Gone"; t.sig->on = false; t.sig->fresh.clear(); t.sig->changed = true; return true;
    }), trials.end());
    Signal* s = claim(f.mode, f.hz); s->on = s->changed = s->told = true;
    trials.push_back({f.mode, f.hz, width(f.mode), makeModem(f.mode, f.hz), now(), ++spots, s, now(), "", true});
  }
  void jttyText() {
    static thread_local std::map<int, size_t> shown;
    if (!band.changed) return;
    for (auto& m : band.messages) {
      Signal*& s = jt[m.id]; if (!s) { correctGuesses(m); s = claim("JTTY", m.hz); s->fresh += ' '; shown[m.id] = 0; }
      if (m.text.size() > shown[m.id]) { s->fresh += m.text.substr(shown[m.id]); shown[m.id] = m.text.size(); }
      s->on = m.open; s->last = now(); s->changed = true; if (!m.open) { s->fresh += ' '; jt.erase(m.id); shown.erase(m.id); }
    }
    band.tidy();
  }
 public:
  std::vector<std::unique_ptr<Signal>> signals; bool announcing = true;           // announcing: read RSIDs
  void feed(const double* x, size_t n) {
    for (size_t i = 0; i < n; i++) ring[(total + long(i)) % kKeep] = x[i];
    long before = total; total += long(n);
    band.feed(x, n); jttyText();
    for (auto& t : trials) { std::string s = t.rx->feed(x, n); if (t.sig) { if (!s.empty()) { t.sig->fresh += clean(s); t.sig->changed = true; } } else t.text += s; }
    for (auto& f : announcements.feed(x, n)) if (announcing) announced(f);
    if (total >= kFft && total / 1024 != before / 1024) look();
    if (total / 4000 != before / 4000) { judge(); if (now() > 1.5) propose(); }
  }
  /** Which mode is at this spot, going by the last 20 seconds? "" if nothing is recognised. Moves hz onto the signal. */
  std::string identify(double& hz) {
    const Signal* near = nullptr;
    for (auto& s : signals) if (s->mode != "Gone" && std::fabs(s->hz - hz) < std::max(20.0, width(s->mode) / 2) && (!near || std::fabs(s->hz - hz) < std::fabs(near->hz - hz))) near = s.get();
    if (near) { hz = near->hz; return near->mode; }
    std::string best; double top = .99, at = hz;
    std::vector<const char*> all{"QPSK31"}; for (int k : {Narrow, Small, Wide, Broad}) all.insert(all.end(), modes(k).begin(), modes(k).end());
    all.insert(all.end(), dominos().begin(), dominos().end());
    for (const char* m : all) {
      auto rx = makeModem(m, hz); long n = std::min<long>(total, kKeep); std::vector<double> buf(1024); double peak = 0, tuned = hz;
      for (long i = 0; i + 1024 <= n; i += 1024) { for (int j = 0; j < 1024; j++) buf[j] = ring[(total - n + i + j) % kKeep]; rx->feed(buf.data(), 1024); if (rx->sure() > peak) { peak = rx->sure(); tuned = rx->tuned(); } }
      if (peak < bar(m)) continue;
      if (peak > top) { top = peak; best = m; at = tuned; }
    }
    if (!best.empty()) hz = at;
    return best;
  }
  size_t trying() const { return trials.size(); }
};
