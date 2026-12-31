Files from fldigi 4.1.23 (GPL-3.0, see COPYING), https://github.com/w1hkj/fldigi
commit 61b97f4133c488063f3de1795c894d22d5032e8a.
`jalocha/` is Pawel Jalocha's MFSK code (Olivia, Contestia). `config.h` is an empty stand-in of ours.
Unchanged: `pskvaricode`, `mfskvaricode`, `thorvaricode`, `dominovar` (letter tables) and `mt63/` (Pawel Jalocha's MT63).
`fsqcode.h` holds the letter tables of `fsq/` and `ifkp/`, copied out of their sources.

First change, made 2026-12-27: in `jalocha/pj_mfsk.h`, `ProcessSymbol` read the noise level one row past the end of an
array when a message happened to line up with the last block phase, losing roughly 1 strong message in
64 (Contestia-8) to 128 (Olivia-8). It now wraps to the first row. Search for "HFchat fix".

Second change, made 2026-12-28, same file: the receiver also reports how strong each decoded block was (`Blocks`), so that
`engine/modem.h` can drop junk at the edges of a message. Search for "HFchat addition". Decoding itself is unchanged.

Third change, made 2026-12-31, same file: the receiver keeps its recent cleaned-up audio (`History`) and says where each block it finds is
(`Found`), so that `engine/reread.h`, which is ours, can read the block again. HFchat now shows that second reading, not this file's own.
