# HFchat

Casual, messaging-style chat for amateur radio keyboard-to-keyboard modes. The working title in the app is HFchat.

It reads PSK31, PSK63, JTTY, Olivia and Contestia from your radio's sound input, lists every station it finds on the band,
and works with your radio through `rigctld`. It sends all of those too. Sending has been used on the air in PSK31. In the other
modes it has only been tested here, so start those with a dummy load.

- **On the band** lists who is calling you, who is calling CQ, and who is in conversation. **Respond** calls a station and starts a
  chat. **Listen in** shows what is being said, in other colours than your own chats, and sends nothing.
- **Chats** holds only the stations you put there: by responding, or with **+**. One chat per callsign, across all bands and modes,
  kept until you delete it. The dots beside a chat move or delete it.
- **History**, also in the View menu, keeps everything read on the signals you picked, until you clear it.
- A callsign that arrives cut short stays with the station you are working.

## Use it on Windows

1. Download `HFchat-0.9.0-windows.zip`, right-click it and choose **Extract All**.
2. Open the `HFchat-win32-x64` folder and run `HFchat.exe`.
3. Click **Set your callsign** and enter it.
4. In **Setup > Radio and sound**, choose your radio's sound input, or a practice recording to try it without a radio.
5. Choose **Listen in** next to a station, or click a signal on the waterfall. The mode sets itself.

Coming from Ragchew, the app's earlier name: close it first. HFchat brings its chats, log, keys and settings along at the first start.

## Sending

1. Connect a dummy load, and turn the radio's power down. Put the radio in DATA-U.
2. In **Setup > Transmit**, turn on **Let HFchat transmit** and choose the sound output to the radio.
3. Press **Send test**. Raise the sound level until the radio's ALC meter just begins to move, then back it off a little.
4. Open a chat, type a message and press Enter. HFchat adds both callsigns. The letters are marked as they go out, and you can
   keep typing: the transmission ends when it reaches the end of what you typed, or your time limit.

While sending, **Send** becomes a red **Stop** button. It or the Escape key ends a transmission at once. HFchat also stops at the time limit you set, if it loses the
radio, or if it crashes. As a last safeguard, set the radio's own transmit time-out timer too. `rigctld` must be able to key the radio;
if HFchat says it refused, add `-P RIG` to the command that starts it.

**Macros and controls**, under the message box, has your macros, the sound level, a **Tune** button that sends a steady tone for up to a
minute, and the squelch. Click a macro to send it, right-click to change it. The variables, such as `<CALL>` and `<MYNAME>`, are named as in fldigi.

## When copy is poor

Letters that may be wrong are faded, with a dotted line under them. The **squelch** sets how good a signal must be before its text shows:
raise it to cut stray letters, lower it to dig for a weak station. It never hides that someone is sending. If much of what a station sends
is doubtful, HFchat offers to write them a request to change to Olivia 8/250, which corrects errors but is slower. Nothing goes out until you send it.

## Logging and files

Contacts are saved here first, and can go to QRZ, World Radio League, Cloudlog or Wavelog, Log4OM, and any program that takes ADIF
over UDP. Set these up in **Setup > Logging**. For Log4OM, add an inbound UDP connection of the type ADIF_MESSAGE there, and use its port.

Chats are saved in `%APPDATA%\hfchat\history.db`. A new version of the app keeps them.

## Work on it

Needs [Node.js](https://nodejs.org) 22 or newer.

    npm install
    npm start            run the app
    npm test             run the tests
    npm run package      make the Windows app in dist/
    npm run rig          just show the radio's frequency and mode, in a terminal

`ui/` is the window (React and [Mantine](https://mantine.dev), MIT licence). `engine/` is the C++ modem engine. After changing it, run `engine/build-wasm.sh` (needs Emscripten).
It builds on fldigi's modem code, which is GPL-3.0 (`engine/vendor/fldigi/COPYING`).
