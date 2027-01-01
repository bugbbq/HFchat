# Engine test results, 2026-12-31

Simulated radio path, 119-character message. Regenerate with `./run-bench.sh SEED` (a few minutes).

- noise: level is signal-to-noise in a 2500 Hz bandwidth, the usual ham convention
- fade: the same plus two equal paths, 1 ms apart, 0.5 Hz Doppler spread
- tune: level is Hz off frequency, at 0 dB
- empty: noise only, counting characters printed by mistake
- usable: at most about 5% of characters wrong
- stray: extra characters printed around a message, averaged over the perfect copies

Limits: simulated only. Not yet checked with a sound card or a radio.
The numbers below are from Linux. Earlier runs on macOS and Linux agreed within normal run-to-run variation.

## Checked against fldigi 4.2.03, 2026-12-28

Real fldigi on Linux over virtual audio cables, clean signal at 1500 Hz, one 66-character message per mode.
The whole message was read in both directions, fldigi to HFchat and HFchat to fldigi, in PSK31, PSK63,
Olivia 8/250, 8/500, 16/500 and Contestia 8/250, 8/500.

- This check was made before `reread.h`, the closer second look at each Olivia and Contestia block.
- Olivia and Contestia print a few stray characters just before and after a message, in fldigi as well as here.
  Since then the engine drops them: weak blocks at the edges of a message, and PSK letters from the last moment
  before a signal ends. That took strays from about 8 per message (2 for PSK31) to under 1, at a cost of about a
  percentage point of errors on signals already too weak to read well.
- fldigi sometimes showed a line break in place of a space late in the line (Contestia 8/500). It came and went with
  identical audio, so it looks like fldigi wrapping its window rather than a decoding error.

## Simulated path
PSK31 locks within about 15 Hz; the caller must be tuned closer than that.

```
PSK31            empty  0 stray characters in 60 min  (326x real time)
PSK31            fade    -8.0  errors  18.0%  usable   2/30  perfect   0/30  stray  0.0  (115x real time)
PSK31            fade    -4.0  errors   7.5%  usable   9/30  perfect   0/30  stray  0.0  (102x real time)
PSK31            fade     0.0  errors   3.2%  usable  22/30  perfect   6/30  stray  0.5  (103x real time)
PSK31            fade     6.0  errors   1.3%  usable  30/30  perfect  11/30  stray  0.9  (100x real time)
PSK31            noise  -16.0  errors  91.1%  usable   0/30  perfect   0/30  stray  0.0  (379x real time)
PSK31            noise  -14.0  errors  32.9%  usable   0/30  perfect   0/30  stray  0.0  (406x real time)
PSK31            noise  -12.0  errors   2.5%  usable  27/30  perfect   3/30  stray  0.7  (381x real time)
PSK31            noise  -10.0  errors   0.2%  usable  30/30  perfect  23/30  stray  0.0  (396x real time)
PSK31            noise   -8.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.1  (397x real time)
PSK31            noise   -6.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.6  (383x real time)
PSK63            noise  -16.0  errors 100.0%  usable   0/30  perfect   0/30  stray  0.0  (196x real time)
PSK63            noise  -14.0  errors  97.9%  usable   0/30  perfect   0/30  stray  0.0  (240x real time)
PSK63            noise  -12.0  errors  71.2%  usable   0/30  perfect   0/30  stray  0.0  (291x real time)
PSK63            noise  -10.0  errors   8.0%  usable   9/30  perfect   0/30  stray  0.0  (355x real time)
PSK63            noise   -8.0  errors   0.7%  usable  30/30  perfect  13/30  stray  0.8  (336x real time)
PSK63            noise   -6.0  errors   0.0%  usable  30/30  perfect  29/30  stray  0.1  (346x real time)
PSK31            tune     4.0  errors   0.0%  usable  10/10  perfect  10/10  stray  0.0  (208x real time)
PSK31            tune     8.0  errors   0.0%  usable  10/10  perfect  10/10  stray  0.4  (208x real time)
PSK31            tune    15.0  errors   0.0%  usable  10/10  perfect  10/10  stray  0.9  (210x real time)
PSK31            tune    25.0  errors  75.9%  usable   0/10  perfect   0/10  stray  0.0  (195x real time)
Olivia-8/250     empty  0 stray characters in 60 min  (60x real time)
Olivia-8/500     empty  0 stray characters in 60 min  (60x real time)
Olivia-8/250     fade    -8.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (45x real time)
Olivia-8/250     fade    -4.0  errors   0.1%  usable  30/30  perfect  28/30  stray  0.0  (44x real time)
Olivia-8/250     fade     0.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (44x real time)
Olivia-8/250     fade     6.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (45x real time)
Olivia-8/500     fade    -8.0  errors   2.3%  usable  26/30  perfect   9/30  stray  0.0  (35x real time)
Olivia-8/500     fade    -4.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (33x real time)
Olivia-8/500     fade     0.0  errors   0.1%  usable  30/30  perfect  29/30  stray  0.0  (32x real time)
Olivia-8/500     fade     6.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (33x real time)
Olivia-8/250     noise  -16.0  errors   0.1%  usable  30/30  perfect  27/30  stray  0.0  (48x real time)
Olivia-8/250     noise  -14.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (52x real time)
Olivia-8/250     noise  -12.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (48x real time)
Olivia-8/250     noise  -10.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (49x real time)
Olivia-8/250     noise   -8.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (50x real time)
Olivia-8/250     noise   -6.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (50x real time)
Olivia-8/500     noise  -16.0  errors  94.0%  usable   0/30  perfect   0/30  stray  0.0  (21x real time)
Olivia-8/500     noise  -14.0  errors   3.8%  usable  22/30  perfect   5/30  stray  0.0  (40x real time)
Olivia-8/500     noise  -12.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (38x real time)
Olivia-8/500     noise  -10.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (39x real time)
Olivia-8/500     noise   -8.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (33x real time)
Olivia-8/500     noise   -6.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (39x real time)
Olivia-8/250     tune     4.0  errors   0.0%  usable  10/10  perfect  10/10  stray  0.0  (33x real time)
Olivia-8/250     tune     8.0  errors   0.0%  usable  10/10  perfect  10/10  stray  0.0  (32x real time)
Olivia-8/250     tune    15.0  errors   0.0%  usable  10/10  perfect  10/10  stray  0.0  (30x real time)
Olivia-8/250     tune    25.0  errors   0.0%  usable  10/10  perfect  10/10  stray  0.0  (31x real time)
Olivia-8/500     tune     4.0  errors   0.0%  usable  10/10  perfect  10/10  stray  0.0  (24x real time)
Olivia-8/500     tune     8.0  errors   0.0%  usable  10/10  perfect  10/10  stray  0.0  (23x real time)
Olivia-8/500     tune    15.0  errors   0.0%  usable  10/10  perfect  10/10  stray  0.0  (22x real time)
Olivia-8/500     tune    25.0  errors   0.0%  usable  10/10  perfect  10/10  stray  0.0  (23x real time)
Olivia-16/500    noise  -16.0  errors   2.9%  usable  24/30  perfect   8/30  stray  0.0  (37x real time)
Olivia-16/500    noise  -14.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (38x real time)
Olivia-16/500    noise  -12.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (37x real time)
Olivia-16/500    noise  -10.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (35x real time)
Olivia-16/500    noise   -8.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (34x real time)
Olivia-16/500    noise   -6.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (36x real time)
Contestia-8/250  empty  0 stray characters in 60 min  (138x real time)
Contestia-8/250  fade    -8.0  errors   2.3%  usable  25/30  perfect  10/30  stray  0.0  (43x real time)
Contestia-8/250  fade    -4.0  errors   0.1%  usable  30/30  perfect  27/30  stray  0.0  (42x real time)
Contestia-8/250  fade     0.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (46x real time)
Contestia-8/250  fade     6.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (39x real time)
Contestia-8/250  noise  -16.0  errors  21.5%  usable   1/30  perfect   0/30  stray  0.0  (54x real time)
Contestia-8/250  noise  -14.0  errors   0.3%  usable  30/30  perfect  25/30  stray  0.0  (64x real time)
Contestia-8/250  noise  -12.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (55x real time)
Contestia-8/250  noise  -10.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (63x real time)
Contestia-8/250  noise   -8.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (57x real time)
Contestia-8/250  noise   -6.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (65x real time)
Contestia-8/500  noise  -16.0  errors  99.9%  usable   0/30  perfect   0/30  stray  0.0  (42x real time)
Contestia-8/500  noise  -14.0  errors  87.7%  usable   0/30  perfect   0/30  stray  0.0  (38x real time)
Contestia-8/500  noise  -12.0  errors   3.5%  usable  19/30  perfect   5/30  stray  0.0  (46x real time)
Contestia-8/500  noise  -10.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (42x real time)
Contestia-8/500  noise   -8.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.1  (41x real time)
Contestia-8/500  noise   -6.0  errors   0.0%  usable  30/30  perfect  30/30  stray  0.0  (43x real time)
```

## JTTY and the band scanner, 2026-12-28

`engine/build/jttytest`, S/N in 2500 Hz, 8-frame messages: 12 of 12 complete at 0, -6 and -9 dB; 8 of 12 at -11 dB; 9 of 12 at -13 dB.
No false messages in 15 minutes of noise. The official WSJT-X sample (260807_134110.wav) reads correctly.

`engine/build/scantest`: names all eight modes correctly at 8 dB, and all but PSK63 (not tried) at -3 dB. Finds 7 of 7 stations on a
crowded band and ignores a plain carrier. No false signals in 5 minutes of noise. These are computer-made signals without fading.

## JTTY transmit, checked with WSJT-X 3.2.0-rc1, 2026-12-28

WSJT-X's `sjtty` (generator) and `rjtty` (receiver) were built from its official source, tag `v3.2.0-rc1`, outside this repository and used
only as test tools. Input was the sound the app's `engine-tx.wasm` makes.

- 67 messages (every kind of frame, odd callsigns, all punctuation, 20 random ones): WSJT-X read all 67 exactly, and all 67 again at
  -8 dB S/N in 2500 Hz.
- 66 of the 67 match WSJT-X's own sound (correlation above 0.999, same length). The other, `32F NB`, is one frame here and two from `sjtty`;
  its receiver reads both.
- Whole app, simulated radio and sound cable: a CQ and an 85-character-plus message split in two were read by `rjtty`; `sjtty`'s signals were
  read into the right chat.
- `scantest jtty`: another mode was sometimes shown on top of a JTTY signal (5 in 40 runs). Now 0 in 40.

## Letters lost when a PSK signal stops dead, 2026-12-28

PSK31, "... BTU AI4ZD de KD0WGB", 150 to 300 runs each. Share with the last callsign cut short, before and after judging each held letter
by the steadiness of its own symbols:

| Sender's closing tone | S/N in 2500 Hz | Before | After |
|---|---|---|---|
| none | 10 dB | 38% | 0% |
| none | -5 dB | 54% | 2% |
| none | -8 dB | 70% | 18% |
| 8 symbols | -8 dB | 22% | 1% |
| 32 symbols (fldigi) | any of these | 0% | 0% |

Weak, fading and empty-band results with the same seeds are equal or slightly better.

## A better PSK reader, 2026-12-29 (0.8.1)

The reader used to settle each bit by comparing it with the one before. It now follows up to 32 readings of the last letters side by side,
each tracking the carrier's phase, allows only real letters, and keeps going through short fades. Share of letters wrong, before and after,
on the same simulated signals. The settings were chosen on these and one other set of seeds, so expect real gains to differ a little:

| Mode | Path | dB in 2500 Hz | Before | After |
|---|---|---|---|---|
| PSK31 | fade | 6 | 1.7% | 1.1% |
| PSK31 | fade | 0 | 5.1% | 3.2% |
| PSK31 | fade | -4 | 11.4% | 7.3% |
| PSK31 | noise | -11 | 3.2% | 0.8% |
| PSK31 | noise | -13 | 30.8% | 5.9% |
| PSK63 | fade | 0 | 8.3% | 5.9% |
| PSK63 | noise | -8 | 2.9% | 0.8% |

An hour of plain noise still prints nothing. Accented letters are read as UTF-8 and as Latin-1. Letters appear about half a second later
than before. When a signal stops with a short closing tone, a stray letter after it is somewhat more common (19 to 45%, was 9 to 32%).

## Doubtful letters, 2026-12-29 (0.9.0)

A PSK letter is marked when the best reading without it was nearly as good. An Olivia or Contestia letter is marked when its block was weak.
Letters that are missing altogether can't be marked. 60 to 120 simulated messages each, 30 to 40 for Olivia and Contestia:

| Mode | Path | dB in 2500 Hz | Letters wrong | Marked | Wrong ones that are marked | Marked ones that are wrong |
|---|---|---|---|---|---|---|
| PSK31 | fade | 6 | 1.3% | 4.4% | 97% | 29% |
| PSK31 | fade | 0 | 2.5% | 6.1% | 95% | 40% |
| PSK31 | fade | -4 | 4.9% | 9.0% | 94% | 51% |
| PSK31 | noise | -11 | 0.2% | 0.9% | 75% | 19% |
| PSK63 | fade | 0 | 2.9% | 5.0% | 89% | 52% |
| Contestia 8/250 | fade | -8 | 3.9% | 12.8% | 96% | 29% |
| Olivia 8/250 | fade | -10 | 2.2% | 5.0% | 74% | 31% |

## 0.21.0

- Scanning, share of one core in the app's WebAssembly, 0.20.0 to 0.21.0: Olivia 8/250 9.7 to 6.8%, Olivia 16/500 27.4 to 9.1%, PSK31 6.3 to 3.5%. Letters read from weak Olivia and Contestia are the same as before.
- PSK31 that drifts 0.5 Hz a second from 1500 Hz is read to the end, past 1520 Hz; 0.20.0 lost it at 1518 Hz. Tuned 12 to 15 Hz to one side it finds the middle.
- fldigi 4.2.03 reads Olivia 8/250 whole with the start and end tones, as it does without them.
- `scantest band` reports one failure, "after silence", where the first letter is lost. Over 40 other starts 0.20.0 and 0.21.0 both read 36 whole.
