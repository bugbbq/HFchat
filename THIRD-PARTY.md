# Where HFchat's code comes from

HFchat is free software under the [GNU General Public License](LICENSE), version 3 or, at your option, any later version. You may use it, change it
and pass it on, as long as whoever gets it from you gets the source and the same rights. It has no warranty.

It has to be the GPL: HFchat contains code from fldigi, which is GPL-3.0-or-later. That is allowed and intended by fldigi's license, on those terms.

## Code by others in this repository

All of it is in `engine/vendor/fldigi/`, with the original notices. [SOURCE.md](engine/vendor/fldigi/SOURCE.md) there says which version it is and lists each change made.

| What | By | License |
| --- | --- | --- |
| Olivia and Contestia (`jalocha/`), MT63 (`mt63/`) | Pawel Jalocha SP9VRC, Dave Freese W1HKJ | GPL-3.0-or-later, as part of fldigi |
| Letter tables for PSK, MFSK, THOR and DominoEX | the fldigi authors named in each file | GPL-3.0-or-later |
| Letter tables for FSQ and IFKP (`fsqcode.h`) | fldigi; FSQ is by Con Wassilieff ZL2AFP and Murray Greenman ZL1BPU | GPL-3.0-or-later |

## Programs and libraries in the downloads

| What | License | How it is used |
| --- | --- | --- |
| [Hamlib](https://github.com/Hamlib/Hamlib) 4.7.2, with `rigctld` | LGPL-2.1-or-later, `rigctld` GPL-2.0-or-later | Unchanged, as a separate program that HFchat starts. Its licenses are beside it, and its source is attached to every release. |
| libusb, libgcc and winpthreads (Windows) | LGPL-2.1, GPL-3.0 with the GCC runtime exception, MIT | Unchanged, from Hamlib's own Windows build |
| [Electron](https://www.electronjs.org), with Chromium and Node.js | MIT, BSD and others | `LICENSE` and `LICENSES.chromium.html` in the app's folder |
| React, Mantine, Tabler Icons and what they need | MIT, BSD-3-Clause, 0BSD | Listed in full in the app's `licenses.md` |
| The fonts Press Start 2P and VT323 | SIL Open Font License 1.1 | Only in 8-bit mode; also in `licenses.md` |

## Lists in the app

- `ui/src/words.json`, the words HFchat fills letters in from, comes from [SCOWL](http://wordlist.aspell.net), through the package `wordlist-english`. Copyright 2000-2016 by Kevin Atkinson. Permission to use, copy, modify, distribute and sell these word lists, the
  associated scripts, the output created from the scripts, and its documentation for any purpose is hereby granted without fee, provided that the above copyright notice appears in all copies and that both that copyright notice and this permission notice
  appear in supporting documentation. Kevin Atkinson makes no representations about the suitability of this array for any purpose. It is provided "as is" without express or implied warranty.
- `ui/src/states.json`, which US state a grid square is in, was worked out from the U.S. Census Bureau's borders (public domain), through the package `us-atlas` by Michael Bostock (ISC).

## Data from the internet

Spots come from [PSK Reporter](https://pskreporter.info), by Philip Gladstone, N1DQ. HFchat asks no more than it allows, and names it where the spots are. The data isn't part of HFchat.

Band conditions come from the feed that Paul Herrman, N0NBH, offers at [hamqsl.com](https://www.hamqsl.com/solar.html). He asks programs to get it at most once an hour and to credit
the site; HFchat does both. The data isn't part of HFchat.

## Written for HFchat

Everything else, including the receivers and transmitters for PSK, QPSK, RTTY, THOR, MFSK, DominoEX, FSQ, IFKP and JTTY, the RSID reader, the scanner, the
window, the icons, the 8-bit tune and the practice recordings. This is not a clean-room project, and under the GPL it needn't be: the modes were written from their published
descriptions and, where those leave gaps, from how fldigi does it. They were tested by exchanging signals with fldigi and WSJT-X. Facts that every program must share to be understood on the air, such as mode numbers, tone spacings and codes, are the same.

HFchat isn't connected with or endorsed by the authors of fldigi, WSJT-X, Hamlib or the logbooks it can send to. Their names belong to them.

## Rules for new code

1. Prefer writing it from a published description of the mode or protocol.
2. Code by others comes in only under a license that fits GPL-3.0, whole, in `engine/vendor/`, with its notices, its source and version, and a line in this file.
   Never paste a piece of it into HFchat's own files.
3. Nothing without a clear license, nothing that forbids commercial use, and nothing from closed programs, their firmware or their help files.
4. Pictures, sounds and fonts follow the same rules.

Last checked 2026-12-29: HFchat's own source was compared with that of fldigi 4.1.23, Hamlib 4.7.2 and WSJT-X as published on GitHub that day (which didn't have
JTTY yet). Apart from everyday loops, all they have in common is the list of code numbers that defines RSID.
