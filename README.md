# HFchat

Casual, messaging-style chat for amateur radio keyboard-to-keyboard modes. Early work in progress; the working title in the code is Ragchew.

## See your radio's frequency and mode

This only reads from the radio. It cannot transmit or change any setting.

You need [Node.js](https://nodejs.org) 20 or newer, and a running `rigctld`. Then, in this folder:

    node rig/watch.js

If `rigctld` is on another computer or port, add them: `node rig/watch.js 192.168.1.20 4532`. Press Ctrl+C to stop.
Tests: `npm test`
