# Ragchew (working title)

Casual, messaging-style chat for amateur radio keyboard-to-keyboard modes. Windows, macOS, Linux.

## Decided
- One conversation per callsign, across all bands and modes, kept until the user deletes it.
- Rig control through Hamlib `rigctld` over TCP, sharing an existing server with other apps.
- Aim for one install, with no separate fldigi. Requiring fldigi is a fallback, not the plan.
- Meant for other hams, so setup must be simple. First test radio: Yaesu FTdx10.

## Proposed
- Look: dark navy panels, amber and cyan, monospaced callsigns, in the spirit of OpenHamClock and Graywolf (their looks, not
  their code). A light version too. No green theme.
- Engine adapted from fldigi's GPL-3.0 modem code; the app would be GPL-3.0 too.
- Order: PSK31, then Olivia and Contestia (they share one code base), RTTY, THOR, then JTTY.

## Safety
Every transmission has a stop control and a time limit. Test receive first, then a dummy load.

## Status
- `mockup/index.html`: clickable mockup with simulated radio activity.
- `engine/`: standalone modem engine, no GUI or fldigi needed. Olivia and Contestia use fldigi's codec
  with one bug fix (`engine/vendor/fldigi/SOURCE.md`); PSK31 and PSK63 are our own receiver.
  `engine/build.sh` builds it, `engine/run-bench.sh` measures it, `engine/RESULTS.md` has the numbers.
- Builds and tests on macOS and Linux. The engine is not tested on Windows.
- Exchanges text with fldigi 4.2.03 in both directions, over virtual audio cables (`engine/RESULTS.md`).
- `rig/`: reads frequency and mode from a shared `rigctld`, reconnects by itself, and has no transmit or settings code.
  Tested on Linux with Hamlib 4.5.5's simulated radio, with and without `--vfo`. Read an FTdx10 correctly on Windows, 2026-12-27.
- `app/`: the desktop app (Electron, plain JavaScript), receive only. The engine runs inside it as WebAssembly, one build for
  every system, compiled without transmit code (`engine/build-wasm.sh`). The app opens no sound output and has no network
  access apart from `rigctld`. Tested on Linux with a virtual sound cable and simulated radio. The Windows build runs and decodes signals on the
  first user's PC, 2026-12-28.

- Chats: `app/store.js` keeps every message in `history.db` in the user's app data folder (SQLite). `app/ui/calls.js` decides the
  sender from "DE CALLSIGN"; anything unclear goes to Heard with a suggestion, never into a chat. Portable calls (W4XAB/P)
  share the home call's chat. The operator's own signal, heard on the radio's monitor, shows on the right.
- 2026-12-27: read a real fldigi signal from the FTdx10's own sound path (monitor), on Windows.

## Next
1. Try the chats on Windows and on the air.
2. RTTY and THOR, then JTTY.
3. Transmit, only when asked for: stop button, time limit, dummy load first.
