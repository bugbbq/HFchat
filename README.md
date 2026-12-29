<div align="center">

<img src="app/icon/icon.png" width="96" alt="">

# HFchat

**Keyboard-to-keyboard ham radio that feels like a messaging app.**

[Download for Windows, Mac or Linux](https://github.com/bugbbq/HFchat/releases/latest) · [Get started](#get-it) · [What's new](CHANGELOG.md)

<img src="docs/band.webp" width="860" alt="HFchat with five stations named on the waterfall, a list of who is calling, and the text of the one being listened to">

</div>

HFchat is for relaxed typed conversations on the air. It finds the stations on the band, names them, and turns what they send into chats. It works your radio too, so
there's no second program to set up.

- **See who's on.** Stations are named on the waterfall by callsign and mode. Click one to read it, and the mode sets itself.
- **Help getting started.** A short walkthrough sets up your callsign, sound and radio, and shows you around. Skip it if you like.
- **Pick up where you left off.** Every station has one chat, across all bands and modes.
- **Twelve families of modes.** PSK, QPSK, JTTY, Olivia, Contestia, RTTY, THOR, MFSK, DominoEX, FSQ, IFKP and MT63.
- **Radio control built in**, through [Hamlib](https://hamlib.github.io).
- **Log as you go**, to QRZ, World Radio League, Cloudlog or Wavelog, Log4OM, or any program that takes ADIF.
- **Yours alone.** Chats and log stay on your computer. HFchat goes online only to log the contacts you choose, and to look for a new version, which you can turn off.

| A chat | The mode menu | Dark |
|---|---|---|
| [<img src="docs/chat.webp" alt="A chat with one station, with messages as bubbles">](docs/chat.webp) | [<img src="docs/modes.webp" alt="The mode menu, open at the versions of Olivia">](docs/modes.webp) | [<img src="docs/dark.webp" alt="The listening view in the dark color scheme">](docs/dark.webp) |

<sub>The signals and messages in the pictures are simulated. A few of the callsigns belong to friends of the project.</sub>

> **It's young.** Sending has been used on the air in PSK31 and a few others. Most modes have only been tested on a computer, so start with a dummy load.

## Around the window

- **On the band** lists who is calling you, who is calling CQ, and who is in conversation. **Respond** calls a station and starts a
  chat. **Listen in** shows what is being said, in other colours than your own chats, and sends nothing.
- **Chats** holds only the stations you put there: by responding, or with **+**. One chat per callsign, across all bands and modes,
  kept until you delete it. A new-message badge
  means something for you, not a CQ or talk with someone else. The dots beside a chat move or delete it.
  The same menu gives a station an emoji, or makes it a favorite, which keeps it at the top.
- **History**, at the top of the listening pane next to **Live**, keeps everything read on the signals you picked, until you clear it.
- A callsign that arrives cut short stays with the station you are working.

## Get it

Windows, Mac and Linux versions are under [Releases](https://github.com/bugbbq/HFchat/releases/latest), with a table that says which file is yours.

1. On Windows, download the `windows-x64.zip` file, right-click it and choose **Extract All**.
2. Open the folder it makes and run `HFchat.exe`.
3. Click **Set your callsign** and enter it.
4. In **Setup > Radio and sound**, choose your radio's sound input, or a practice recording to try it without a radio.
5. Choose **Listen in** next to a station, or click a signal on the waterfall. The mode sets itself.

Coming from Ragchew, the app's earlier name: close it first. HFchat brings its chats, log, keys and settings along at the first start.

## Modes

Click **Mode**, then a family, to see its versions. A good one to begin with is on top. Each one shows its speed and how wide it is.

- HFchat finds these by itself and names them on the waterfall: PSK31, PSK63, PSK125, RTTY 45, JTTY, MFSK 8, 16, 32 and 64,
  THOR 8, 11, 16 and 22, MT63 500L, 1000L and 1000S, all of Olivia except 64/2000, and all of Contestia except 64/500. For any other mode, choose it
  yourself, then click the middle of the signal.
- Not everything on the waterfall is text. A steady line is a bare carrier. Tones that step in 15-second turns are FT8 or a relative of it, which HFchat doesn't read.
- RTTY sends 170 Hz shift with the higher tone as mark, from a radio in USB or DATA-U.
- FSQ messages are addressed the way FSQCALL and fldigi do it. HFchat reads and sends messages; it doesn't answer FSQCALL's automatic commands.
- Modes without calling frequencies of their own use the general digital spots.

## Connect the radio

In **Setup > Radio and sound**, under **Who connects to the radio?**:

- **HFchat**: pick your radio, its serial port and speed, and press **Connect**. The FTdx10 shows up as two ports. Take the one named
  Enhanced, and use the speed set in the radio's CAT RATE menu. Other programs can share the radio while HFchat is open: in them,
  choose Hamlib NET rigctl at `127.0.0.1:4532`.
- **Another program**: for when you start `rigctld` yourself. Only one of the two can use the serial port, so close that one before
  changing to HFchat.

## Sending

1. Connect a dummy load, and turn the radio's power down. Put the radio in DATA-U.
2. In **Setup > Transmit**, turn on **Let HFchat transmit** and choose the sound output to the radio.
3. Press **Send test**. Raise the sound level until the radio's ALC meter just begins to move, then back it off a little.
4. Open a chat, type a message and press Enter. HFchat adds both callsigns, except to macros, which go out just as written. The letters are marked as they go out, and you can
   keep typing: the transmission ends when it reaches the end of what you typed, or your time limit.

While sending, the button you pressed becomes a red **Stop** button. It or the Escape key ends a transmission at once. HFchat also stops at the time limit you set, if it loses the
radio, or if it crashes. As a last safeguard, set the radio's own transmit time-out timer too. If you run `rigctld` yourself
and HFchat says it refused to transmit, add `-P RIG` to the command that starts it.

**Macros and controls**, under the message box, has your macros, the sound level, a **Tune** button that sends a steady tone for up to a
minute, and the squelch. Tick **Save per band** to give every band a sound level of its own. Click a macro to send it, right-click to change it. The variables, such as `<CALL>` and `<MYNAME>`, are named as in fldigi.

## When copy is poor

**Signal**, beside the mode, is the signal-to-noise ratio in dB, with the noise taken in 2500 Hz as in WSJT-X. The **SNR** macro sends it.

Letters that may be wrong are faded, with a dotted line under them. The **squelch** sets how good a signal must be before its text shows:
the mark on its meter is the highest of the last 15 seconds. Raise it to cut stray letters, lower it to dig for a weak station. It never hides that someone is sending. If much of what a station sends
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
The app includes a build of `rigctld`, made ready by `app/hamlib.js`, with its licences beside it.
Putting a new version number in `package.json` on `main` makes a release for every system (`.github/workflows/release.yml`).
