# HFchat (working title; called Ragchew up to 0.7)

Casual, messaging-style chat for amateur radio keyboard-to-keyboard modes. Windows, macOS, Linux.

## Decided
- One conversation per callsign, across all bands and modes, kept until the user deletes it.
- Rig control through Hamlib `rigctld` over TCP, sharing an existing server with other apps.
- Aim for one install, with no separate fldigi. Requiring fldigi is a fallback, not the plan.
- Meant for other hams, so setup must be simple. First test radio: Yaesu FTdx10.

## Proposed
- Look: Mantine's stock theme exactly as on ui.mantine.dev (its colours, system font, spacing, corners), light and dark. The user
  asked for this in place of the earlier amber and cyan look. `ui/src/style.css` holds layout only and uses Mantine's variables.
- Engine adapted from fldigi's GPL-3.0 modem code; the app would be GPL-3.0 too.
- Order: PSK31, Olivia, Contestia and JTTY are done; RTTY and THOR are next.

## Safety
Every transmission has a stop control and a time limit. Test receive first, then a dummy load.

## Status
- `mockup/index.html`: clickable mockup with simulated radio activity.
- `engine/`: standalone modem engine, no GUI or fldigi needed. Olivia and Contestia use fldigi's codec
  with one bug fix (`engine/vendor/fldigi/SOURCE.md`); PSK31 and PSK63 are our own receiver.
  `engine/build.sh` builds it, `engine/run-bench.sh` measures it, `engine/RESULTS.md` has the numbers.
- Builds and tests on macOS and Linux. The engine is not tested on Windows.
- Exchanges text with fldigi 4.2.03 in both directions, over virtual audio cables (`engine/RESULTS.md`).
- `rig/`: reads frequency and mode from a shared `rigctld`, reconnects by itself, and moves the radio only when the operator picks a
  band, never while it is transmitting. Tested on Linux with Hamlib's simulated radio, with and without `--vfo`.
  Reading works with the FTdx10 on Windows, 2026-12-27; tuning it has not been tried on the real radio.
- `app/`: the desktop app (Electron), the window. The engine runs inside it as WebAssembly, one build for
  every system, compiled without transmit code (`engine/build-wasm.sh`). It goes online only
  for logging, and to look for a new version (`app/update.js`), which can be turned off. Tested on Linux with a virtual sound cable and simulated radio. The Windows build runs and decodes signals on the
  first user's PC, 2026-12-28.

- Chats: `app/store.js` keeps every message in `history.db` in the user's app data folder (SQLite). `ui/src/calls.js` decides the
  sender from "DE CALLSIGN"; anything unclear goes to Heard with a suggestion, never into a chat. Portable calls (W4XAB/P)
  share the home call's chat. The operator's own signal, heard on the radio's monitor, shows on the right.
- 2026-12-27: read a real fldigi signal from the FTdx10's own sound path (monitor), on Windows.

- `engine/jtty.h`: our own JTTY receiver, written from the published protocol description. Reads WSJT-X's official sample recording.
- `engine/build/stress SECONDS MODE...` reads clear signals with random timing, tuning and noise, many times over. Run it after any change to a
  receiver: a mode should miss under 1 in 100. PSK31 misses the first letter more often when it is 3 or 4 Hz off tune.
- `engine/scan.h`: finds every signal in the passband, names its mode and reads it, for the waterfall labels. `engine/build/scantest`
  and `jttytest` check both. Uses about 5% of one core on a
  quiet band, and up to 35% while it tries a wide signal. FSQ, IFKP and QPSK are left out on purpose: their receivers read a kind of text in
  many other signals. DominoEX is named by the rules its tones keep to (`shape` in `tones.h`), and a THOR receiver that makes sense of it wins.
  `engine/rsid.h` reads RSID bursts, which name a signal at once, those left out included. `scantest rsid` and `scantest tones` (lookalikes) check
  this; both are long, so run the four quarters side by side: `scantest rsid 0` to `3`. `scantest ft8` checks that spurs of a strong FT8 station get no label.
- `app/icon/`: the bubble shows the letter Z in RTTY code from top to bottom (left: the low tone first, then 10001). Size 32 uses `icon-medium.svg` and size 16
  `icon-small.svg`, both drawn to whole pixels.
- `ui/`: the window (React and Mantine, built by Vite into `app/ui`). Only the picked signal is saved; labels and Heard are live only.
- A session is a run of messages on one band and mode with no gap over 30 minutes (`ui/src/sessions.js`). One session is one contact.
- `app/upload.js`: QRZ and World Radio League. Written from other open programs that use them, and tested against stand-ins only: neither
  has had a real contact from HFchat yet. Keys are encrypted by Electron's safeStorage.
- World Radio League takes a `logbookId` with each contact. `ui/src/WrlLogbook.jsx` lists the key's logbooks (`GET /v1/logbooks`, paged,
  locked ones left out). The default is in Settings; it can be changed for one contact. Nothing is sent until one is chosen.
- Calling frequencies are in `ui/src/modes.js`. JTTY's are WSJT-X's preliminary ones. 40m PSK31 is 7.070, as used in the Americas.

- Transmit (0.5.0). `rig/ptt.js` runs as a separate program with its own `rigctld` connection and always releases the radio: on Stop,
  at the message's length plus 4 s, 3 s after HFchat stops responding, when HFchat is gone, or when the connection drops (it
  reconnects to do so and keeps trying). `app/transmit.js` starts it, and starts another to release the radio if it dies.
  `ui/src/transmit.js` makes the whole message into sound before keying. `engine/wasm-tx.cpp` is a separate module from the receiver.
  Off until turned on in Settings.
  0.5.0 was used on the air from Windows with the FTdx10: a PSK31 CQ was spotted on PSKReporter.

- JTTY transmit (0.6.0). `pack` in `engine/jtty.h` chooses the fewest frames and splits text into messages of 80 characters, the most
  a receiver keeps. Checked against WSJT-X 3.2.0-rc1's own generator and receiver; see `engine/RESULTS.md`. Wording for each mode is in
  `ui/src/wording.js`: JTTY calls are "CQ CALL CQ", and it has no "k". NOT yet sent on the air.

- First full contact with 0.6.0, on 20m PSK31, logged to World Radio League. The other station's last callsign arrived as KD0W for
  KD0WGB and opened a second chat. 0.7.0:
  - The PSK reader keeps the last letters when a signal stops dead (each letter is judged by its own symbols; `engine/RESULTS.md`).
  - `whose()` in `ui/src/calls.js` takes the station already on the frequency (`partner`) and keeps near or cut callsigns, and unsigned
    text during a contact, with them. `mend()` in `messages.js` brings the last half hour along if the full callsign comes later.
  - Typing while sending: `tx_change` in `engine/wasm-tx.cpp` remakes the sound from a point not yet played and refuses if anything
    already sent would differ; `ui/public/player.js` swaps it in. `rig/ptt.js` lets the time grow, never past the limit given at the start.

- 0.8.0, from the operator's list after 0.7.0:
  - Only the operator starts chats: table `chats` in `app/store.js` (chats from before 0.8 are kept once). Heard messages are still saved
    under their callsign, so they appear if a chat is started later. `ui/src/respond.js` has Respond, Listen in and Open chat.
  - Respond sends "THEIRS THEIRS de MINE MINE", but if the station is still sending, the call waits in the message box.
  - `activity()` in `ui/src/calls.js` decides whether a signal is calling CQ, calling the operator, or in conversation.
  - `ui/src/theme.js` moves Mantine's shades where text missed WCAG AA (4.5 to 1). All screens pass axe-core in both colour schemes.
  - Macros: `ui/src/macros.js`. Names as in fldigi (RST is the report given, MYRST the one received). No commands such as <MODEM:>.
  - Logging: Cloudlog's API was read from its source; Log4OM and "ADIF over UDP" are the same ADIF record in one UDP packet. Tested against
    stand-ins, not the real programs.
  - The data folder moved from `ragchew` to `hfchat` (`app/main.js`). The page's inner address is still app://ragchew, or settings would be lost.

- 0.8.1: the PSK reader follows several readings at once (`follow` in `engine/modem.h`; numbers in `engine/RESULTS.md`), after the operator sent a
  screenshot of a fading 20m contact full of errors.
- 0.9.0: doubtful letters, squelch, Olivia offer. The engine gives a mark for each character (`doubts` in `engine/modem.h`), which stays in step with the
  text through `ui/src/copy.js` and is saved in `messages.doubt`. The squelch hides text only; `active()` must not depend on it, because it is what
  keeps the operator from talking over someone. JTTY has a checksum, so it has neither marks nor squelch.
- 0.10.0: signal strength (`engine/meter.h`: power in the signal's width over the median noise nearby, in 2500 Hz; within 1 dB of
  simulated signals from -14 to 30 dB), stored with each message and used by `<SNR>`. HFchat can run `rigctld` itself: `rig/hamlib.js` (radios,
  ports, command line), `rig/serve.js` (the separate program that runs it), `app/radio.js`. Windows kills a program's children with it unless
  they are detached, so both helper programs are. When HFchat goes away, `serve.js` checks that the radio is on receive before it ends
  `rigctld`. Tested by killing HFchat while sending, on Linux and with the Windows build under Wine. `rigctld` stays up when the serial
  port can't be opened, and tries again when asked something.
  From a screen recording of a real contact: a long message was lost from its chat because the operator's callsign in it was misread (`whose`
  in `ui/src/calls.js`); short bursts of noise (`noise` in `ui/src/copy.js`) go to History only; a weak Olivia signal has 6 seconds to come
  back before its message ends; the station in the open chat stays "In your chat" when it can't be identified, and follows a change of mode.
- 0.11.0: releases for Windows, Mac and Linux, built by `.github/workflows/release.yml` when the version in `package.json` is new.
- 0.12.0: many more modes. `engine/tones.h` has the ones that send one tone at a time (THOR, MFSK, DominoEX, FSQ, IFKP) and `engine/more.h` RTTY, QPSK and
  MT63. fldigi's letter tables and its MT63 code are used as they are; the rest is new. Each speed was read by fldigi and read from it, over a
  virtual cable, except FSQ, IFKP, RTTY 50 and RTTY 75, which have only been checked against HFchat's own sound. `ui/src/modes.js` lists the modes, `span()` in
  `engine/modem.h` their widths. The scanner knows only the common ones, because uncoded tone modes such as FSQ read each other's
  signals as plausible text. Calling frequencies: FSQ's from its operating rules; modes without their own share Olivia's.

## Next
1. First JTTY contact on the air. FSQ with a real FSQCALL station.
2. A Windows installer. RSID, which names a mode at the start of a transmission.
- 0.14.0: RSID, DominoEX labels, a walkthrough for new users (`ui/src/Welcome.jsx`; it opens by itself only where no settings exist yet) and a check
  for new versions (`ui/src/updates.jsx`).
- 0.15.0, from the operator and friends: `ui/src/framing.js` finds the callsigns and signs around a message; only what is shown changes, saved text stays whole.
  Updates: `app/update.js` downloads and checks the release's file against the SHA-256 GitHub gives, `app/swap.js` runs from the new version's files with the new
  program as Node, waits for the old one to close, and moves things in place, or back. A Linux package goes through `pkexec dpkg`. `app/update-smoke.js` does it for real in every
  build. The Mac app isn't signed by a registered developer, so macOS may ask again for the microphone after an update.
  Licenses: `THIRD-PARTY.md`, with the rules for code by others.
- 0.16.0: `app/conditions.js` reads hamqsl.com's `solarxml.php`, only when the band list opens and at most hourly, as its owner asks. `ui/src/sun.js` tells day from night. "Go back there" is
  `backTo` in `ui/src/receiver.js`. Mantine stops a right click from reaching other open menus, hence `shown` in `ui/src/ChatMenu.jsx`. The 8-bit tune starts with .8 s of hiss too soft to hear, to wake the speakers.
- 0.17.0: noise no longer takes the end of a finished chat away (`signedOff` in `ui/src/Thread.jsx`). `latest` in `ui/src/sessions.js` leaves out what was long over when the operator tuned there. Levels are
  kept in `drives` under both "20m PSK31" and "20m". `tail` in the settings is "k" or "btu".
- 0.18.0: `ui/src/report.js` estimates the RST: 6 dB for each S-unit, 0 dB in 2500 Hz being S5 to S6. Messages are saved without marks when no letter in them was doubtful; `doubtful` now counts those as clear.
- 0.18.1: a chat hides `aside` messages that are CQs (`callingCq`); they stay in the database. The scanner forgets a signal after 90 s of silence but the list keeps it up to 600 s, so a returning station came as a new signal: `latestOnly` drops the stopped ones.
- 0.19.0 (0.18.1 was never released on its own): `app/spots.js` asks PSK Reporter. Its page only suggests five minutes between updates, but on 2026-12-30 it refused a ninth question with "the limit is 3" in 5 minutes for each internet address, with 429 and `retry-after`. It takes one
  mode per question, so `choose` gives turns by how busy a mode is. `ui/src/spotting.js` makes spots of reports; `states.json` (US states by 5' by 2.5' cells) comes from the Census Bureau's borders in `us-atlas`. After Tune, `settle` in `ui/src/receiver.js` moves to the signal the
  scanner finds there. `ui/src/fill.js` fills in doubtful and lost letters from `words.json` (SCOWL sizes 10 to 35); only what is shown changes. Measured on noisy PSK31, PSK63, RTTY and THOR: 85 of 91 fills were right. More than half of the letters marked doubtful are right, so they count as evidence. Try the app with made-up spots in `localStorage.spots`, so as not to use up the three questions. Its live feed over MQTT would give all modes at once.
- 0.20.0 (0.19.1 was never released on its own): RSID is sent by `rsid::before` in `engine/rsid.h`, the way fldigi does it; `ui/src/rsid.js` decides when, and `ui/src/following.js` follows one. fldigi 4 named THOR 11, Olivia 8/250 and THOR 25x4 from it, at the exact frequency. As in fldigi, PSK31 and RTTY go out
  Olivia and Contestia blocks are read a second time by `engine/reread.h`: finer line-up, true likelihoods, letters that share tones helping each other. `stand()` tells a real block from noise and from other modes, which is what makes it safe to show weak ones. Numbers in `engine/RESULTS.md`; simulated only.
  without. Flrig is Hamlib's model 4, run by HFchat's own rigctld; tried with Flrig 2.0.04 and a made-up FTdx10. Flrig keys the radio only if PTT is set up in Flrig. `FsqAny` in `engine/tones.h` runs a receiver for each FSQ speed. The panel under the message box is laid out by its own width (`container` in `style.css`), not the window's.
- 0.21.0: `rig/rig.js` reads SWR and ALC (`+l SWR`, `+l ALC`) only between `meters(true)` and `meters(false)`, which `app/main.js` sets from the transmitter's own state. One that fails is not asked again, so it can't hold up the release. The color limits in `Receiver.jsx` (SWR 2 and 3, ALC 25% and 50%) are guesses, not yet compared with a radio's own meter.
  `ui/src/decibels.js` turns HFchat's dB into fldigi's for display, from readings of fldigi 4.2.03; messages are still saved in 2500 Hz. AFC (`reach` in the settings, 0 is off) is `stay` (the decoder's own tuning) and `seek` (the scanner's labels) in `ui/src/receiver.js`, both tied to `home`, where the operator tuned.
  Scanning got cheaper by working out the FFT's table once, measuring only the sync tones in JTTY's search, counting RSID mismatches with bits, and a first look (`hopeless`) before the full line-up of an Olivia block. The Windows app leaves out `dxcompiler.dll`, which Chromium uses only for WebGPU. Practice recordings are Opus; the tests read the originals in `engine/samples`.
