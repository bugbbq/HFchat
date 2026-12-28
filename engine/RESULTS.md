# Engine test results, 2026-12-27

Simulated radio path, 119-character message. Regenerate with `./run-bench.sh SEED` (about a minute).

- noise: level is signal-to-noise in a 2500 Hz bandwidth, the usual ham convention
- fade: the same plus two equal paths, 1 ms apart, 0.5 Hz Doppler spread
- tune: level is Hz off frequency, at 0 dB
- empty: noise only, counting characters printed by mistake
- usable: at most about 5% of characters wrong

Limits: simulated only. Not yet checked with a sound card or a radio.
The numbers below are from macOS. A Linux run on 2026-12-28 agreed within normal run-to-run variation.

## Checked against fldigi 4.2.03, 2026-12-28

Real fldigi on Linux over virtual audio cables, clean signal at 1500 Hz, one 66-character message per mode.
The whole message was read in both directions, fldigi to Ragchew and Ragchew to fldigi, in PSK31, PSK63,
Olivia 8/250, 8/500, 16/500 and Contestia 8/250, 8/500.

- Olivia and Contestia print a few stray characters just before and after a message, in fldigi as well as here.
  The app will need to hide them.
- fldigi sometimes showed a line break in place of a space late in the line (Contestia 8/500). It came and went with
  identical audio, so it looks like fldigi wrapping its window rather than a decoding error.

## Simulated path
PSK31 locks within about 15 Hz; the caller must be tuned closer than that.

```
PSK31            empty  0 stray characters in 60 min  (781x real time)
PSK31            fade    -8.0  errors  20.6%  usable   0/30  perfect   0/30  (462x real time)
PSK31            fade    -4.0  errors   9.2%  usable   3/30  perfect   1/30  (461x real time)
PSK31            fade     0.0  errors   3.9%  usable  20/30  perfect   4/30  (490x real time)
PSK31            fade     6.0  errors   4.4%  usable  28/30  perfect   4/30  (470x real time)
PSK31            noise  -16.0  errors  90.7%  usable   0/30  perfect   0/30  (874x real time)
PSK31            noise  -14.0  errors  48.0%  usable   0/30  perfect   0/30  (1606x real time)
PSK31            noise  -12.0  errors   7.2%  usable   7/30  perfect   0/30  (1812x real time)
PSK31            noise  -10.0  errors   0.6%  usable  30/30  perfect  19/30  (1671x real time)
PSK31            noise   -8.0  errors   0.1%  usable  30/30  perfect  28/30  (1999x real time)
PSK31            noise   -6.0  errors   0.0%  usable  30/30  perfect  30/30  (1809x real time)
PSK63            noise  -16.0  errors 100.0%  usable   0/30  perfect   0/30  (673x real time)
PSK63            noise  -14.0  errors  97.6%  usable   0/30  perfect   0/30  (668x real time)
PSK63            noise  -12.0  errors  73.6%  usable   0/30  perfect   0/30  (1066x real time)
PSK63            noise  -10.0  errors  21.7%  usable   0/30  perfect   0/30  (1492x real time)
PSK63            noise   -8.0  errors   2.4%  usable  27/30  perfect   5/30  (1591x real time)
PSK63            noise   -6.0  errors   0.1%  usable  30/30  perfect  27/30  (1576x real time)
PSK31            tune     4.0  errors   0.0%  usable  10/10  perfect  10/10  (1824x real time)
PSK31            tune     8.0  errors   0.0%  usable  10/10  perfect  10/10  (1854x real time)
PSK31            tune    15.0  errors   0.0%  usable  10/10  perfect  10/10  (2005x real time)
PSK31            tune    25.0  errors  80.1%  usable   0/10  perfect   0/10  (1394x real time)
Olivia-8/250     empty  0 stray characters in 60 min  (555x real time)
Olivia-8/500     empty  0 stray characters in 60 min  (359x real time)
Olivia-8/250     fade    -8.0  errors   0.5%  usable  30/30  perfect  18/30  (240x real time)
Olivia-8/250     fade    -4.0  errors   0.0%  usable  30/30  perfect  30/30  (246x real time)
Olivia-8/250     fade     0.0  errors   0.0%  usable  30/30  perfect  30/30  (242x real time)
Olivia-8/250     fade     6.0  errors   0.0%  usable  30/30  perfect  30/30  (238x real time)
Olivia-8/500     fade    -8.0  errors   5.2%  usable  17/30  perfect   0/30  (185x real time)
Olivia-8/500     fade    -4.0  errors   0.6%  usable  30/30  perfect  17/30  (185x real time)
Olivia-8/500     fade     0.0  errors   0.0%  usable  30/30  perfect  29/30  (184x real time)
Olivia-8/500     fade     6.0  errors   0.0%  usable  30/30  perfect  30/30  (190x real time)
Olivia-8/250     noise  -16.0  errors  10.2%  usable   8/30  perfect   1/30  (242x real time)
Olivia-8/250     noise  -14.0  errors   0.1%  usable  30/30  perfect  28/30  (241x real time)
Olivia-8/250     noise  -12.0  errors   0.0%  usable  30/30  perfect  30/30  (236x real time)
Olivia-8/250     noise  -10.0  errors   0.0%  usable  30/30  perfect  30/30  (243x real time)
Olivia-8/250     noise   -8.0  errors   0.0%  usable  30/30  perfect  30/30  (242x real time)
Olivia-8/250     noise   -6.0  errors   0.0%  usable  30/30  perfect  30/30  (242x real time)
Olivia-8/500     noise  -16.0  errors 100.0%  usable   0/30  perfect   0/30  (183x real time)
Olivia-8/500     noise  -14.0  errors  65.4%  usable   0/30  perfect   0/30  (180x real time)
Olivia-8/500     noise  -12.0  errors   1.5%  usable  28/30  perfect   8/30  (189x real time)
Olivia-8/500     noise  -10.0  errors   0.0%  usable  30/30  perfect  30/30  (199x real time)
Olivia-8/500     noise   -8.0  errors   0.0%  usable  30/30  perfect  30/30  (193x real time)
Olivia-8/500     noise   -6.0  errors   0.0%  usable  30/30  perfect  30/30  (190x real time)
Olivia-8/250     tune     4.0  errors   0.0%  usable  10/10  perfect  10/10  (240x real time)
Olivia-8/250     tune     8.0  errors   0.0%  usable  10/10  perfect  10/10  (249x real time)
Olivia-8/250     tune    15.0  errors   0.0%  usable  10/10  perfect  10/10  (240x real time)
Olivia-8/250     tune    25.0  errors   0.0%  usable  10/10  perfect  10/10  (246x real time)
Olivia-8/500     tune     4.0  errors   0.0%  usable  10/10  perfect  10/10  (187x real time)
Olivia-8/500     tune     8.0  errors   0.0%  usable  10/10  perfect  10/10  (187x real time)
Olivia-8/500     tune    15.0  errors   0.0%  usable  10/10  perfect  10/10  (187x real time)
Olivia-8/500     tune    25.0  errors   0.0%  usable  10/10  perfect  10/10  (188x real time)
Olivia-16/500    noise  -16.0  errors  64.6%  usable   0/30  perfect   0/30  (220x real time)
Olivia-16/500    noise  -14.0  errors   0.9%  usable  29/30  perfect  14/30  (213x real time)
Olivia-16/500    noise  -12.0  errors   0.0%  usable  30/30  perfect  30/30  (217x real time)
Olivia-16/500    noise  -10.0  errors   0.0%  usable  30/30  perfect  30/30  (219x real time)
Olivia-16/500    noise   -8.0  errors   0.0%  usable  30/30  perfect  30/30  (216x real time)
Olivia-16/500    noise   -6.0  errors   0.0%  usable  30/30  perfect  30/30  (215x real time)
Contestia-8/250  empty  0 stray characters in 60 min  (814x real time)
Contestia-8/250  fade    -8.0  errors   4.5%  usable  18/30  perfect   0/30  (290x real time)
Contestia-8/250  fade    -4.0  errors   0.6%  usable  30/30  perfect  17/30  (288x real time)
Contestia-8/250  fade     0.0  errors   0.0%  usable  30/30  perfect  29/30  (285x real time)
Contestia-8/250  fade     6.0  errors   0.0%  usable  30/30  perfect  30/30  (292x real time)
Contestia-8/250  noise  -16.0  errors  95.7%  usable   0/30  perfect   0/30  (299x real time)
Contestia-8/250  noise  -14.0  errors   4.8%  usable  21/30  perfect   0/30  (307x real time)
Contestia-8/250  noise  -12.0  errors   0.1%  usable  30/30  perfect  28/30  (310x real time)
Contestia-8/250  noise  -10.0  errors   0.0%  usable  30/30  perfect  30/30  (305x real time)
Contestia-8/250  noise   -8.0  errors   0.0%  usable  30/30  perfect  30/30  (305x real time)
Contestia-8/250  noise   -6.0  errors   0.0%  usable  30/30  perfect  30/30  (299x real time)
Contestia-8/500  noise  -16.0  errors 100.0%  usable   0/30  perfect   0/30  (272x real time)
Contestia-8/500  noise  -14.0  errors 100.0%  usable   0/30  perfect   0/30  (268x real time)
Contestia-8/500  noise  -12.0  errors  39.6%  usable   0/30  perfect   0/30  (266x real time)
Contestia-8/500  noise  -10.0  errors   0.6%  usable  30/30  perfect  18/30  (272x real time)
Contestia-8/500  noise   -8.0  errors   0.0%  usable  30/30  perfect  30/30  (273x real time)
Contestia-8/500  noise   -6.0  errors   0.0%  usable  30/30  perfect  30/30  (267x real time)
```
