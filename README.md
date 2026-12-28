# HFchat

Casual, messaging-style chat for amateur radio keyboard-to-keyboard modes. The working title in the app is Ragchew.

Early work in progress. This version is **receive only**: it shows a waterfall and decodes PSK31, PSK63, Olivia and Contestia
from your radio's sound input, and reads the radio's frequency from `rigctld`. It cannot transmit, and it opens no sound output.
Received messages are sorted into one chat per callsign, across all bands and modes, and kept until you delete them.

## Use it on Windows

1. Download `Ragchew-0.2.0-windows.zip`, right-click it and choose **Extract All**.
2. Open the `Ragchew-win32-x64` folder and run `Ragchew.exe`.
3. Choose your radio under **Sound from**, or pick a practice recording to try it without a radio.
4. Click **Set your callsign** and enter it.
5. Pick a mode, then click a signal in the waterfall.

Chats are saved in `%APPDATA%\ragchew\history.db`. A new version of the app keeps them.

## Work on it

Needs [Node.js](https://nodejs.org) 22 or newer.

    npm install
    npm start            run the app
    npm test             run the tests
    npm run package      make the Windows app in dist/
    npm run rig          just show the radio's frequency and mode, in a terminal

`engine/` is the C++ modem engine. After changing it, run `engine/build-wasm.sh` (needs Emscripten).
It builds on fldigi's modem code, which is GPL-3.0 (`engine/vendor/fldigi/COPYING`).
The JetBrains Mono font is under the SIL Open Font License (`app/ui/fonts/JetBrainsMono-LICENSE.txt`).
