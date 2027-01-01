// Reads the radio's frequency and mode from a Hamlib rigctld server, which other apps can share.
// It asks the questions in ASK, and tune() changes frequency and mode when the operator picks a band.
// Those are the only things this file ever sends. Transmitting is ptt.js's job.
import { EventEmitter } from 'node:events';
import net from 'node:net';
import { bandOf } from './bands.js';
export { bandOf };

const ASK = Object.freeze({
  vfoMode: '+\\chk_vfo',  // was rigctld started with --vfo? If so the next two must name a VFO
  freq: '+f',
  mode: '+m',
  keyed: '+t',            // is the radio transmitting? Asked only before tuning
  level: '+l',            // the radio's meters. Asked only while HFchat is sending
});

/**
 * Emits 'change' with { status, message, freq, band, mode, passband } whenever any of them changes.
 * status: 'connecting' | 'connected' | 'no-radio' (rigctld is there, the radio is not answering) | 'offline'
 * 'meters' comes with { swr, alc } while meters(true) holds: the SWR, and the ALC from 0 to 1, or null for one this radio or program doesn't give.
 * freq is in Hz. The radio values are null unless status is 'connected', so old readings never look current.
 */
export class Rig extends EventEmitter {
  #sock = null; #timer = null; #running = false; #buf = ''; #wait = null; #last = ''; #job = null; #wake = null; #metering = false;
  state = { status: 'offline', message: 'Not started', freq: null, band: null, mode: null, passband: null };

  constructor({ host = '127.0.0.1', port = 4532, pollMs = 1000, retryMs = 3000, timeoutMs = 10000, meterMs = 400 } = {}) {
    super();
    Object.assign(this, { host, port: Number(port), pollMs, retryMs, timeoutMs, meterMs });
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
    this.#job?.fail(new Error('The connection to the radio was lost')); this.#job = null; this.#wake?.();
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
    const deaf = new Set();                                     // meters that failed once. Trying again could hold up the command to stop sending.
    while (sock === this.#sock) {
      if (this.#job) await this.#move(vfo);
      const f = await this.#ask(ASK.freq + vfo, /^Frequency:\s*(\d+)[^\n]*\n(?:[^\n]*\n)*?RPRT 0\s*$/m);
      const m = f.match && await this.#ask(ASK.mode + vfo, /^Mode:\s*(\S+)\s*\nPassband:\s*(-?\d+)\s*\n(?:[^\n]*\n)*?RPRT 0\s*$/m);
      if (f.match && m.match) {
        const freq = Number(f.match[1]);
        this.#set('connected', 'Connected', { freq, band: bandOf(freq), mode: m.match[1], passband: Number(m.match[2]) });
      } else {
        this.#set('no-radio', `rigctld is running, but the radio isn't answering (Hamlib error ${(f.match ? m : f).error}). Is it on and plugged in?`);
      }
      for (const until = Date.now() + this.pollMs; sock === this.#sock && !this.#job && Date.now() < until;) {
        if (this.#metering) await this.#look(vfo, deaf);
        if (!this.#job) await new Promise(r => { this.#wake = r; this.#timer = setTimeout(r, Math.max(0, this.#metering ? this.meterMs : until - Date.now())); });
      }
    }
  }

  /** Starts or stops reading the radio's meters. */
  meters(on) { if (this.#metering === on) return; this.#metering = on; clearTimeout(this.#timer); this.#wake?.(); }
  async #look(vfo, deaf) {
    const now = { swr: null, alc: null };
    for (const k of ['swr', 'alc']) {
      if (deaf.has(k) || !this.#metering) continue;
      const r = await this.#ask(`${ASK.level}${vfo} ${k.toUpperCase()}`, /^get_level:[^\n]*\n(?:Level Value:\s*)?(-?\d+(?:\.\d+)?)\s*\n(?:[^\n]*\n)*?RPRT 0\s*$/m), v = r.match && Number(r.match[1]);
      if (r.match) now[k] = k === 'swr' ? Math.max(1, v) : Math.max(0, Math.min(1, v)); else deaf.add(k);
    }
    if (this.#metering) this.emit('meters', now);
  }

  /** Moves the radio to freq (Hz) and mode (a Hamlib name such as PKTUSB). Never while it is transmitting. */
  tune(freq, mode) {
    if (!Number.isInteger(freq) || !bandOf(freq)) return Promise.reject(new Error('That frequency is outside the ham bands'));
    if (!/^[A-Z]{2,8}$/.test(mode)) return Promise.reject(new Error('Unknown radio mode'));
    if (this.state.status !== 'connected') return Promise.reject(new Error("The radio isn't connected"));
    this.#job?.fail(new Error('Replaced by a newer choice'));
    return new Promise((done, fail) => { this.#job = { freq, mode, done, fail }; clearTimeout(this.#timer); this.#wake?.(); });
  }

  async #move(vfo) {
    const job = this.#job, ok = /^RPRT 0\s*$/m;
    const keyed = await this.#ask(ASK.keyed + vfo, /^PTT:\s*(\d+)[^\n]*\n(?:[^\n]*\n)*?RPRT 0\s*$/m);
    let problem = keyed.match && keyed.match[1] !== '0' ? 'The radio is transmitting, so HFchat left it alone' : '';
    if (!problem && !(await this.#ask(`+F${vfo} ${job.freq}`, ok)).match) problem = "The radio didn't accept that frequency";
    // -1 leaves the filter width as the operator set it.
    if (!problem && !(await this.#ask(`+M${vfo} ${job.mode} -1`, ok)).match) problem = `The frequency changed, but the radio didn't accept the mode ${job.mode}`;
    if (this.#job === job) this.#job = null;
    problem ? job.fail(new Error(problem)) : job.done();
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
