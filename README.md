<div align="center">

<img src="app/icon/icon.png" width="96" alt="">

# HFchat

**Keyboard-to-keyboard ham radio that feels like a messaging app.**

[Download for Windows, Mac or Linux](https://github.com/bugbbq/HFchat/releases/latest) · [Get started](#get-it) · [What's new](CHANGELOG.md)

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/dark.webp"><img src="docs/band.webp" width="860" alt="HFchat with five stations named on the waterfall, a list of who is calling, and the text of the one being listened to"></picture>

</div>

HFchat is for relaxed typed conversations on the air. It finds the stations on the band, names them, and turns what they send into chats. It works your radio too, so
there's no second program to set up.

[Signals](#it-knows-what-its-hearing) · [Spots](#see-who-else-is-on) · [Chats](#conversations-made-familiar) · [History](#one-callsign-one-history) · [Changing modes](#when-conditions-change) · [Logging](#log-it-once) · [Light and dark](#light-or-dark)

## It knows what it's hearing

<img src="docs/signals.webp" width="860" alt="The waterfall with five signals, each labeled with a callsign and its mode: PSK31, THOR 22, RTTY 45, MFSK 16 and Olivia 8/500">

HFchat watches the whole passband at once. It works out the mode of each signal, reads it, and puts the callsign right on the waterfall.

- **No guessing modes.** Click a label and HFchat tunes to it, in the right mode.
- **See who wants to talk.** **On the band** sorts stations into those calling you, those calling CQ, and those already in conversation.
- **It reads and sends RSID,** the short burst many programs use to announce their mode. You choose when to send one, and whether HFchat follows the ones it hears.
- **Scroll to tune.** The mouse wheel moves along the waterfall, in steps you choose.
- **AFC** stays with a signal that drifts, and finds one close to where you tune.
- **Wider or more sensitive.** The button at the waterfall's top right shows up to 4 kHz, and brings out weaker signals.

## See who else is on

<img src="docs/spots.webp" width="860" alt="The Spots pane on the right of the listening view, listing stations with band, mode, state and minutes, and a Tune button">

**Spots** lists stations that others have heard in the last 15 minutes, from [PSK Reporter](https://pskreporter.info), on every band. Filter by band or mode, then **Tune** to move your radio there.
When someone you've chatted with is on the air, their chat says so.

## Conversations, made familiar

<img src="docs/chat.webp" width="860" alt="A chat between AI4ZD and KR4FTN, with messages as bubbles on the left and right">

Contacts look like the messaging apps you already use: their words on the left, yours on the right. Type and press Enter, and HFchat adds the
callsigns on the air but keeps them out of the way on screen. You can keep typing while it sends. Letters that may have been misread are faded, so you know what to trust, and missing ones are filled in when only one word fits.

## One callsign, one history

<img src="docs/history.webp" width="860" alt="One chat with N4PMH holding three contacts: Olivia on 40 meters, PSK31 on 20 meters and THOR on 30 meters">

Every station has a single chat, whatever band or mode you meet on. Here are three contacts with N4PMH, on 40, 20 and 30 meters, in three
modes. Scroll up to see what you talked about last time, or search all your chats at once. Give friends an emoji, or a star to keep them on top.

## When conditions change

| Copy gets poor in PSK31 | The same chat, now in Olivia |
|---|---|
| <img src="docs/before.webp" alt="A PSK31 chat with misread letters, and a notice that copy is getting poor with the buttons Write a request and Change to Olivia"> | <img src="docs/after.webp" alt="The same chat after changing to Olivia 8/250, with clear text again"> |

When a PSK station gets hard to read, HFchat suggests Olivia, a slower mode that corrects errors. It writes the request to the other
station for you, and nothing goes out until you send it. Once you've both changed, the chat carries on where it was.

You can also change by hand at any time. There are twelve families of modes: PSK, QPSK, JTTY, Olivia, Contestia, RTTY, THOR, MFSK, DominoEX, FSQ, IFKP and MT63.
The menu says what each is good at, how fast it is and how wide.

<img src="docs/modes.webp" width="860" alt="The mode menu, open at the versions of Olivia, with the speed and width of each">

## Log it once

| Save the contact | See where it went |
|---|---|
| <img src="docs/log.webp" alt="The Log contact window, filled in from the chat, with boxes to send it to QRZ, World Radio League, Cloudlog and Log4OM"> | <img src="docs/logbook.webp" alt="The contact log, with a column for each online log showing what was sent"> |

HFchat fills in the callsign, times, band, frequency and mode, and any signal reports it finds in the chat. Check it, save it, and send it to **QRZ**,
**World Radio League**, **Cloudlog** or **Wavelog**, **Log4OM**, or any program that takes ADIF over UDP. You can also export the whole log as an ADIF file.

## Light or dark

| Light | Dark |
|---|---|
| <img src="docs/band.webp" alt="The listening view in the light color scheme"> | <img src="docs/dark.webp" alt="The listening view in the dark color scheme"> |

Pick one, or let HFchat follow your computer.

## And also

- **Help getting started.** A short walkthrough sets up your callsign, sound and radio, and shows you around. Skip it if you like.
- **Radio control built in**, through [Hamlib](https://hamlib.github.io).
- **Yours alone.** Chats and log stay on your computer. HFchat goes online only to log the contacts you choose, and to look for new versions, band conditions and spots, which you can all turn off. It gets a new version only when you say so, and installs it for you.

<sub>The signals, messages and log entries in the pictures are simulated. A few of the callsigns belong to friends of the project.</sub>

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
3. Follow the short walkthrough: your callsign, your radio's sound input (or a practice recording, to try it without a radio), and the radio connection.
   To see it again, choose **Help > Getting started**.
4. Choose **Listen in** next to a station, or click a signal on the waterfall. The mode sets itself.

Coming from Ragchew, the app's earlier name: close it first. HFchat brings its chats, log, keys and settings along at the first start.

## Modes

Click **Mode**, then a family, to see its versions. A good one to begin with is on top. Each one shows its speed and how wide it is.

- HFchat finds these by itself and names them on the waterfall: PSK31, PSK63, PSK125, RTTY 45, JTTY, MFSK 8, 16, 32 and 64,
  THOR 8, 11, 16 and 22, DominoEX 8, 11, 16 and 22, MT63 500L, 1000L and 1000S, all of Olivia except 64/2000, and all of Contestia except 64/500. It names nearly every other mode too when the station sends an RSID. If a signal
  stays unnamed, choose its mode yourself, then click the middle of it.
- Not everything on the waterfall is text. A steady line is a bare carrier. Tones that step in 15-second turns are FT8 or a relative of it, which HFchat doesn't read.
- RTTY sends 170 Hz shift with the higher tone as mark, from a radio in USB or DATA-U.
- FSQ messages are addressed the way FSQCALL and fldigi do it. HFchat reads and sends messages; it doesn't answer FSQCALL's automatic commands.
- Modes without calling frequencies of their own use the general digital spots.

## Connect the radio

In **Setup > Radio and sound**, under **Who connects to the radio?**:

- **HFchat**: pick your radio, its serial port and speed, and press **Connect**. The FTdx10 shows up as two ports. Take the one named
  Enhanced, and use the speed set in the radio's CAT RATE menu. Other programs can share the radio while HFchat is open: in them,
  choose Hamlib NET rigctl at `127.0.0.1:4532`.
- **Flrig**: for when Flrig already runs your radio. Start it first, and set up PTT there. HFchat finds it at `127.0.0.1:12345`.
- **Another program**: for when you start `rigctld` yourself. Only one of the two can use the serial port, so close that one before
  changing to HFchat.

## Sending

1. Connect a dummy load, and turn the radio's power down. Put the radio in DATA-U.
2. In **Setup > Transmit**, turn on **Let HFchat transmit** and choose the sound output to the radio.
3. Press **Send test**. Raise the sound level until the radio's ALC meter just begins to move, then back it off a little. HFchat shows the ALC and the SWR at the top while you send, if your radio gives them.
4. Open a chat, type a message and press Enter. HFchat adds both callsigns, except to macros, which go out just as written. The letters are marked as they go out, and you can
   keep typing: the transmission ends when it reaches the end of what you typed, or your time limit.

While sending, the button you pressed becomes a red **Stop** button. It or the Escape key ends a transmission at once. HFchat also stops at the time limit you set, if it loses the
radio, or if it crashes. As a last safeguard, set the radio's own transmit time-out timer too. If you run `rigctld` yourself
and HFchat says it refused to transmit, add `-P RIG` to the command that starts it.

**Macros and controls**, under the message box, has your macros, the sound level, a **Tune** button that sends a steady tone for up to a
minute, and the squelch. Tick **Save per band and mode** to give every mode on every band a sound level of its own. **End messages with** sets how your messages end: k, btu, both callsigns, nothing, or an ending of your own. Click a macro to send it, right-click to change it. The variables, such as `<CALL>` and `<MYNAME>`, are named as in fldigi.

## When copy is poor

**Signal**, beside the mode, is the signal-to-noise ratio in dB, much as fldigi shows it. **Setup > Signals** can change that to the noise in 2500 Hz, as in WSJT-X, which is the same scale for every mode. The **SNR** macro sends it. **RST** beside it is an estimate: readability from how many letters are clear, strength from the dB. The tone isn't
measured, so it is always 9. The **Report** macro and the contact log use this estimate until you give a report of your own.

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
The app includes a build of `rigctld`, made ready by `app/hamlib.js`, with its licences beside it.
Putting a new version number in `package.json` on `main` makes a release for every system (`.github/workflows/release.yml`).

## License

HFchat is free software under the [GNU GPL](LICENSE), version 3 or later. It includes modem code from [fldigi](https://github.com/w1hkj/fldigi), by Dave Freese W1HKJ, Pawel Jalocha
SP9VRC and others, and uses [Hamlib](https://hamlib.github.io) to talk to radios. [THIRD-PARTY.md](THIRD-PARTY.md) says where every part comes from.
