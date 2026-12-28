# HFchat

Casual, messaging-style chat for amateur radio keyboard-to-keyboard modes. The working title in the app is Ragchew.

Early work in progress. This version is **receive only**: it decodes PSK31, PSK63, JTTY, Olivia and Contestia
from your radio's sound input, labels every station it finds on the waterfall, and works with your radio through `rigctld`.
It cannot transmit, and it opens no sound output. You can log contacts, export them as ADIF, and send them to QRZ and World Radio League.
Received messages are sorted into one chat per callsign, across all bands and modes, and kept until you delete them.

## Use it on Windows

1. Download `Ragchew-0.4.0-windows.zip`, right-click it and choose **Extract All**.
2. Open the `Ragchew-win32-x64` folder and run `Ragchew.exe`.
3. Click **Set your callsign** and enter it.
4. In **Settings**, under **Radio and sound**, choose your radio's sound input, or a practice recording to try it without a radio.
5. Click a station on the waterfall or in the Heard list. The mode sets itself.

To send contacts to World Radio League, add your key in **Settings**, under **Logging**, then choose one of your logbooks from the list.

Chats are saved in `%APPDATA%\ragchew\history.db`. A new version of the app keeps them.

## Work on it

Needs [Node.js](https://nodejs.org) 22 or newer.

    npm install
    npm start            run the app
    npm test             run the tests
    npm run package      make the Windows app in dist/
    npm run rig          just show the radio's frequency and mode, in a terminal

`ui/` is the window (React and [Mantine](https://mantine.dev), MIT licence). `engine/` is the C++ modem engine. After changing it, run `engine/build-wasm.sh` (needs Emscripten).
It builds on fldigi's modem code, which is GPL-3.0 (`engine/vendor/fldigi/COPYING`).
