// Reads the radio's frequency and mode from a Hamlib rigctld server, which other apps can share.
// Read-only on purpose: the three questions in ASK are the only things this file ever sends.
// There is no transmit, tuning or settings code here.
import { EventEmitter } from 'node:events';
import net from 'node:net';

const ASK = Object.freeze({
  vfoMode: '+\\chk_vfo',  // was rigctld started with --vfo? If so the next two must name a VFO
  freq: '+f',
  mode: '+m',
});

const BANDS = [
  ['160m', 1.8, 2], ['80m', 3.5, 4], ['60m', 5.25, 5.45], ['40m', 7, 7.3], ['30m', 10.1, 10.15], ['20m', 14, 14.35],
  ['17m', 18.068, 18.168], ['15m', 21, 21.45], ['12m', 24.89, 24.99], ['10m', 28, 29.7], ['6m', 50, 54],
  ['2m', 144, 148], ['70cm', 420, 450],
];
/** Ham band for a frequency in Hz, or null outside the bands. */
export const bandOf = hz => BANDS.find(([, lo, hi]) => hz >= lo * 1e6 && hz <= hi * 1e6)?.[0] ?? null;

/**
 * Emits 'change' with { status, message, freq, band, mode, passband } whenever any of them changes.
 * status: 'connecting' | 'connected' | 'no-radio' (rigctld is there, the radio is not answering) | 'offline'
 * freq is in Hz. The radio values are null unless status is 'connected', so old readings never look current.
 */
export class Rig extends EventEmitter {
  #sock = null; #timer = null; #running = false; #buf = ''; #wait = null; #last = '';
  state = { status: 'offline', message: 'Not started', freq: null, band: null, mode: null, passband: null };

  constructor({ host = '127.0.0.1', port = 4532, pollMs = 1000, retryMs = 3000, timeoutMs = 10000 } = {}) {
    super();
    Object.assign(this, { host, port: Number(port), pollMs, retryMs, timeoutMs });
    if (!Number.isInteger(this.port) || this.port < 1 || this.port > 65535) throw new Error(`"${port}" is not a valid port number`);
  }

  start() {
    if (this.#running) return;
    this.#running = true;
    this.#connect();
  }

  stop() {
    this.#running = false;
    clearTimeout(this.#timer);
    this.#drop();
    this.#set('offline', 'Stopped');
  }

  #set(status, message, values = {}) {
    this.state = { status, message, freq: null, band: null, mode: null, passband: null, ...values };
    const now = JSON.stringify(this.state);
    if (now !== this.#last) { this.#last = now; this.emit('change', this.state); }
  }

  #drop() {
    const s = this.#sock;
    this.#sock = null; this.#buf = '';
    s?.destroy();
    this.#wait?.reject(new Error('closed'));
  }

  #connect() {
    const where = `${this.host}:${this.port}`;
    if (this.state.status !== 'offline' || !this.#last) this.#set('connecting', `Connecting to rigctld at ${where}`);
    const sock = this.#sock = net.connect({ host: this.host, port: this.port });
    let done = false;
    const lost = message => {
      if (done || sock !== this.#sock) return;
      done = true;
      this.#drop();
      this.#set('offline', message);
      this.#timer = setTimeout(() => this.#connect(), this.retryMs);
    };
    const giveUp = setTimeout(() => lost(`No reply from ${where}. Check the address, and that the computer is on.`), this.timeoutMs);
    sock.setEncoding('utf8');
    sock.on('data', d => { this.#buf = (this.#buf + d).slice(-4096); this.#wait?.check(); });
    sock.on('error', e => lost(e.code === 'ECONNREFUSED' ? `rigctld isn't running at ${where}`
      : e.code === 'ENOTFOUND' ? `Can't find a computer called "${this.host}"` : `Lost rigctld at ${where} (${e.code ?? e.message})`));
    sock.on('close', () => { clearTimeout(giveUp); lost(`rigctld at ${where} closed the connection`); });
    sock.on('connect', () => {
      clearTimeout(giveUp);
      // A late reply could be mistaken for the next one, so any timeout starts a fresh connection.
      this.#poll(sock).catch(() => lost(`rigctld at ${where} stopped answering`));
    });
  }

  async #poll(sock) {
    // Older versions answer "0", newer ones "ChkVFO: 0"; a refusal means the option does not exist.
    const v = await this.#ask(ASK.vfoMode, /^(?:ChkVFO:\s*)?([01])\s*$/m);
    const vfo = v.match?.[1] === '1' ? ' currVFO' : '';
    while (sock === this.#sock) {
      const f = await this.#ask(ASK.freq + vfo, /^Frequency:\s*(\d+)[^\n]*\n(?:[^\n]*\n)*?RPRT 0\s*$/m);
      const m = f.match && await this.#ask(ASK.mode + vfo, /^Mode:\s*(\S+)\s*\nPassband:\s*(-?\d+)\s*\n(?:[^\n]*\n)*?RPRT 0\s*$/m);
      if (f.match && m.match) {
        const freq = Number(f.match[1]);
        this.#set('connected', 'Connected', { freq, band: bandOf(freq), mode: m.match[1], passband: Number(m.match[2]) });
      } else {
        this.#set('no-radio', `rigctld is running, but the radio isn't answering (Hamlib error ${(f.match ? m : f).error}). Is it on and plugged in?`);
      }
      await new Promise(r => { this.#timer = setTimeout(r, this.pollMs); });
    }
  }

  // One question at a time. Resolves with { match } or, if rigctld reports a failure, { error }.
  #ask(question, answer) {
    return new Promise((resolve, reject) => {
      const end = (fn, value) => { clearTimeout(timer); this.#wait = null; fn(value); };
      const timer = setTimeout(() => end(reject, new Error('timeout')), this.timeoutMs);
      this.#buf = '';
      this.#wait = {
        reject: e => end(reject, e),
        check: () => {
          if (!this.#buf.endsWith('\n')) return;
          const match = this.#buf.match(answer), bad = this.#buf.match(/^RPRT (-\d+)/m);
          if (match) end(resolve, { match }); else if (bad) end(resolve, { error: Number(bad[1]) });
        },
      };
      this.#sock.write(question + '\n');
    });
  }
}
