# HFchat

Casual, messaging-style chat for amateur radio keyboard-to-keyboard modes. The working title in the app is Ragchew.

It reads PSK31, PSK63, JTTY, Olivia and Contestia from your radio's sound input, labels every station it finds on the waterfall,
and works with your radio through `rigctld`. It sends all of those too. You can log contacts, export them as ADIF, and send
them to QRZ and World Radio League. Sending
has been used on the air in PSK31. In the other modes it has only been tested here, so start those with a dummy load.
Received messages are sorted into one chat per callsign, across all bands and modes, and kept until you delete them.
A callsign that arrives cut short stays with the station you are working. If a message still lands in the wrong place, use the three
dots beside a chat to move or delete the chat, or the arrow beside a message to move just that one.

## Use it on Windows

1. Download `Ragchew-0.7.0-windows.zip`, right-click it and choose **Extract All**.
2. Open the `Ragchew-win32-x64` folder and run `Ragchew.exe`.
3. Click **Set your callsign** and enter it.
4. In **Settings**, under **Radio and sound**, choose your radio's sound input, or a practice recording to try it without a radio.
5. Click a station on the waterfall or in the Heard list. The mode sets itself.

## Sending

1. Connect a dummy load, and turn the radio's power down. Put the radio in DATA-U.
2. In **Settings**, under **Transmit**, turn on **Let Ragchew transmit** and choose the sound output to the radio.
3. Press **Send test**. Raise the sound level until the radio's ALC meter just begins to move, then back it off a little.
4. Open a chat, type a message and press Enter. Ragchew adds both callsigns. The letters are marked as they go out, and you can
   keep typing: the transmission ends when it reaches the end of what you typed, or your time limit.

While sending, **Send** becomes a red **Stop** button. It or the Escape key ends a transmission at once. Ragchew also stops at the time limit you set, if it loses the
radio, or if it crashes. As a last safeguard, set the radio's own transmit time-out timer too. `rigctld` must be able to key the radio;
if Ragchew says it refused, add `-P RIG` to the command that starts it.

## Logging and files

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
