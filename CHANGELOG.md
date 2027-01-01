# What's new

## 0.21.0

**K8WU Update 2: Electric Boogaloo.** K8WU sent in seven more ideas, and all of them are here. Thank you again!

- **SWR and ALC** show in the top row while you send or tune. The number is green when it is good, and yellow or red with a warning sign when it is high. Flrig passes on the SWR but not the ALC, and some radios give neither.
- **AFC** keeps you on a signal that drifts or that you didn't hit exactly, and finds one close by. Turn it off and on in the top row. **Setup > Signals** sets how far it looks, 50 Hz to either side unless you change it. It never moves while you send.
- **Olivia and Contestia** messages start and end with the low and high tones other programs send, so stations can see and tune them more easily. That adds 2 seconds.
- **Signal report**: the dB and the RST now read much like fldigi's, so PSK31 shows about 20 dB more than before. To have every mode on one scale, as in WSJT-X, choose **In 2500 Hz** under **Setup > Signals**.
- **End messages with** has more choices: both callsigns, nothing, or an ending of your own, with the same variables as macros.
- **The waterfall** can show 3, 3.5 or 4 kHz, and its sensitivity can be set by hand. Use the button at its top right.
- **Less work for your computer**: watching the band for Olivia 16/500 takes about a third of the processor time it did, and about half with PSK31 on the air.
- PSK signals that drift are followed further, and no longer turn to nonsense when you tune to one side of them.
- A strong Olivia 16/500 signal is no longer named twice, on either side of where it really is.
- The downloads are smaller, above all the one for Windows.

## 0.20.0

**The K8WU release.** All but the last point came from K8WU. Thank you!

- **RSID**, under **Setup > Signals**: HFchat can send the short burst that tells the other station's program which mode a message is in, never, only when you call CQ, or with every message. It is off until you turn it on. When another station sends one, HFchat can
  name the signal, as before, switch to it, or ignore it. It never switches while you are in a chat, writing or sending, and **Go back** undoes it.
- **Flrig** can connect HFchat to the radio: **Setup > Radio and sound > Flrig**.
- **Mouse wheel** on the waterfall moves the tuned spot. Choose how far each step goes, for the wheel and for the arrow keys, under **Setup > Signals**.
- **FSQ** is read at every speed, whichever one you chose to send in.
- **Start here** now points to sturdier choices: THOR 11, DominoEX 5 and FSQ 3.
- **Olivia and Contestia** read weak and fading signals much better, and rarely lose the first letters of a message. The end of a message shows up to 7 seconds sooner, without stray letters after it.
- **Macros and controls** no longer runs together when the Spots pane is open. It now fits the room it has, and scrolls in a short window, so more of the conversation stays in view. Large text in a small window no longer pushes **Live** and **History** off the edge.

## 0.19.0

- **Spots**: a pane beside what you hear lists stations that others have heard in the last 15 minutes, from [PSK Reporter](https://pskreporter.info), with band, mode and place. Filter by band or mode, and sort by time or band, either way round.
  Point at one and choose **Tune** to move your radio there. That never transmits. Fold the pane to a strip that counts the spots on each band. Your own callsign is left out.
- PSK Reporter answers three questions every five minutes, each about one mode. HFchat asks about PSK31, JTTY, RTTY and Olivia most often, and about the mode you filter by first.
- **On the air** in your chats: a line says when a station you know is heard here, or was spotted elsewhere in the last 10 minutes.
- Turn spots off, or refresh them less often, under **Setup > Look and chats**.
- **Missing and unclear letters** are filled in when only one word fits what came through: "ton_gh_" shows as "tonight". The letters filled in stay faded and dotted, as unclear ones were before. Letters that came through clearly are never changed,
  and HFchat doesn't guess plurals, callsigns, numbers, names or places. Your saved messages keep what was received. You can turn it off under **Setup > Look and chats**.
- The RST no longer starts too low while the decoder is still finding a signal.
- A station's CQs no longer show in your chat with them, and CQs saved there before are gone from it too. They are still under **On the band**, **Live** and **History**.
- A station that calls again after a pause is listed once under **On the band** and on the waterfall, not once for each call.

## 0.18.0

- **RST** beside the signal's dB, such as "about 579", for the tuned signal, each chat and each message. It is an estimate: readability from how many letters are clear, strength from the dB. HFchat
  doesn't measure the tone, so that is always 9.
- The **Report** macro and the contact log start with this estimate. A report you gave yourself comes first, and you can change it before you save the contact.
- The offer to change to a sturdier mode now counts clear messages too, so it no longer comes too early.
- The band names in the contact log line up with the rest.

## 0.17.0

- A finished chat no longer hops up and down when the radio picks up a bit of noise.
- **QRZ**: look up a station from its right-click or **More** menu, or with the button next to its callsign at the top of the chat. The page opens in your browser.
- **K or BTU**: choose how your messages end, under **Macros and controls**. Macros that end in one of them change along, except CQ and QRZ?.
- **Save per band and mode**: the sound level is now kept for each mode on each band. Until a mode has a level of its own, you get the last one you used on that band.
- **The list of bands** is narrower, with larger names, a stripe from light to dark blue, and the conditions on the right.
- When you tune to a spot that has been quiet for 10 minutes, its old text stays out of the listening view. You still find it under **History**.

## 0.16.0

- **Band conditions** in the list of bands: good, fair or poor, for day or night where you are. They come from N0NBH at hamqsl.com, for 80 to 10 meters. HFchat gets them when you open the list,
  at most once an hour. You can turn this off in **Setup > Look and chats**. Set your grid square in **Setup > Station** and HFchat goes by the sun where you are, not by the clock.
- **Go back there**: when the radio is on another band or mode than your last contact in a chat, one click takes you back to that frequency and mode. Nothing is sent.
- Right-clicking one chat after another no longer leaves the earlier menus open.
- The marker on the waterfall is now pale blue, and in light mode the waterfall's background is navy.
- The 8-bit tune should no longer lose its beginning. Many speakers sleep between sounds, so HFchat now wakes them first.
- The clocks in the corner are a little bigger.

## 0.15.0

- **HFchat can update itself.** When there's a new version, choose **Update now**. HFchat downloads it, checks it, and asks before it restarts. If anything goes wrong, the version you had
  comes back. (This works from 0.15.0 on, so this one you still download yourself.)
- Messages show what was said, without the callsigns in front and the k or sk behind. To see those too, faintly, turn on **Show callsigns and sign-offs in messages** in **Setup > Look and chats**.
- While you send, the callsigns and signs HFchat adds are clearly fainter than your own words. That now includes the ones in macros and calls.
- **Delete old messages**, in **Setup > Look and chats**: after 1 day, 1 week, 1 month or 1 year. It is off unless you turn it on, asks before it deletes the first ones, and never touches your contact log.
- Point at a chat and click the star to make it a favorite, or to undo that. Right-click a chat for its menu.
- The waterfall keeps its dark background in light mode, so signals are as easy to see there.
- Each chat in the list has its own box, and callsigns there and modes in the mode menu stand out more.
- A new icon: the letter Z in RTTY again, now from top to bottom, as you'd see it on a waterfall.
- The marker around the signal you're on is a paler orange.
- 8-bit mode plays a short tune when you switch it on. Its rhythm is CQ in Morse code. It never goes to the radio.
- No more "On the PSK31 spot" beside the mode. The button to go there still appears when you're somewhere else.
- The empty contact log says how to get a contact into it.
- Setup has a new page, **Look and chats**, with the color scheme, 8-bit mode and the settings for new versions, which used to be under Station.
- HFchat's license, the GNU GPL, and where each part of it comes from are now written down in `LICENSE` and `THIRD-PARTY.md`.

## 0.14.0

- Many stations send an RSID, a short burst that says which mode they use. HFchat reads it and names the signal right away, in nearly every mode.
- DominoEX 8, 11, 16 and 22 are named by themselves, usually within 6 to 13 seconds.
- When the first look at a PSK or RTTY signal fails, the next one comes sooner.
- THOR 8 is no longer taken for THOR 16.
- A walkthrough for new users: callsign, sound and radio, then a short tour. It can be skipped, and is always there under **Help > Getting started**.
- HFchat tells you when there is a new version to download. Turn that off in **Setup > Station**, or check yourself with **Help > Check for a new version**.

## 0.13.6

- A station that comes back after a pause no longer gets a second label beside its old one.

## 0.13.5

- A new icon: the speech bubble now shows two-tone FSK, the letter Z as RTTY sends it.

## 0.13.4

- The lists in the mode menu no longer repeat the family's description at the top.

## 0.13.3

- The chat list is only for your own conversations. A station's CQ, or its talk with someone else, no longer gives an alert there, changes the
  preview, or moves the chat up. **On the band** still shows it.

## 0.13.2

- The star on a favorite chat is golden yellow.
- Chats can be reached in the smallest window too.
- A strong RTTY station no longer gets a second label beside it.

## 0.13.1

- The selection on the waterfall is orange, so it stands out from the signals.
- The checkbox under the sound level now says **Save per band**.
- The list of stations leaves room for your chats in smaller windows.
- **Help > About HFchat** says who created it.

## 0.13.0

- Many more signals are found and named by themselves: nearly all sizes of Olivia and Contestia, MT63 500 and 1000, MFSK 8 and 64, and THOR 8.
- The sound level can be remembered for each band. Tick the box under the level, in **Macros and controls** or in **Setup > Transmit**.
- The mode menu shows the families, and each opens its own list of versions, with a good one to begin with on top.
- **Live** and **History** are a switch at the top of the listening pane. In a chat, a **Back to listening** button brings you back there.
- The 8-bit look is now a checkbox in **Setup > Station**.

## 0.12.0

- Many more modes: RTTY, THOR, MFSK, DominoEX, FSQ, IFKP, MT63, QPSK, PSK125 to PSK500, and more sizes of Olivia and Contestia.
- The mode menu is grouped, shows how fast and how wide each mode is, and finds a mode as you type.
- RTTY, PSK125, MFSK and THOR stations show up on the waterfall and in **On the band** by themselves.
- FSQ messages are addressed so that FSQCALL and fldigi users see them.
- The last letters of a message stay with it when you pick a signal that has just ended.

## 0.11.0

- The message box holds only what you type. The callsigns and the closing "k" show faintly around it while the message goes out.
- Macros are sent just as written, with nothing added.
- **On the band** has a Listening button, next to History.
- The Radio menu is gone. Everything in it is also on the main screen.
- The View menu says Show or Hide macros and controls, and the color schemes have a menu of their own.
- Two new color schemes: 8-bit light and 8-bit dark.
- Setup and other windows stay in place when you change tabs.
- Downloads for Windows, Mac and Linux, each with its own radio connection.
