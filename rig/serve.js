// Runs rigctld for HFchat. A separate small program, so that rigctld stays up long enough to take the radio off transmit even
// if HFchat crashes. It starts rigctld again if it stops, and ends it once HFchat is gone and the radio is on receive.
import { spawn } from 'node:child_process';
import { access, constants } from 'node:fs/promises';
import net from 'node:net';
import { explain } from './hamlib.js';
import { Ptt } from './ptt.js';

// There, rigctld says nothing about a missing or busy port unless asked for its error messages. Those also mention passing hiccups, which are left out.
const WINDOWS = process.platform === 'win32';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const taken = port => new Promise(done => { const s = net.connect({ host: '127.0.0.1', port }), end = v => { s.destroy(); done(v); }; s.on('connect', () => end(true)); s.on('error', () => end(false)); s.setTimeout(1500, () => end(false)); });

export class Server {
  #child = null; #closed = false; #bad = false; #ended = Promise.resolve(); #ending = null;
  /**
   * report() gets { up: true } when rigctld starts, and { up: false, why } when it can't or has stopped. It also gets { up: true, why }
   * for a fault with the radio's port: rigctld then stays up, and tries again by itself.
   */
  constructor({ file, args, port, link, device, report = () => {}, retryMs = 2000 }) { Object.assign(this, { file, args, port, link, device, report, retryMs }); }
  async start() {
    while (!this.#closed) {
      if (await taken(this.port)) { this.report({ up: false, why: `Another program already runs rigctld on port ${this.port}. Close it, or choose "Another program" in Setup.` }); await sleep(this.retryMs); continue; }
      if (this.#closed) return;
      let log = '', said = ''; const child = this.#child = spawn(this.file, WINDOWS && this.link === 'serial' ? [...this.args, '-vv'] : this.args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      for (const s of [child.stdout, child.stderr]) s.on('data', d => { log = (log + d).slice(-8000); const why = explain(WINDOWS ? log.split('\n').filter(l => /serial_open: serial port|unknown rig/i.test(l)).join('\n') : log, this); if (why && why !== said) { said = why; this.#bad = true; this.report({ up: true, why }); } });
      this.#ended = new Promise(done => { child.on('exit', code => done({ code })); child.on('error', error => done({ error })); });
      const fault = await this.#fault(); this.#bad = !!fault.why; this.report({ up: true, ...fault }); const { code, error } = await this.#ended; this.#child = null;
      if (this.#closed) return;
      this.report({ up: false, why: error ? (error.code === 'ENOENT' ? "HFchat's copy of Hamlib is missing. Download HFchat again." : `Hamlib couldn't start (${error.message})`) : explain(log, this) || `The connection to the radio stopped (${code}). Trying again.` });
      await sleep(this.retryMs);
    }
  }
  /** On Linux and Mac, older versions of rigctld keep their messages to themselves, so look at the port as well. */
  async #fault() {
    if (this.link !== 'serial' || WINDOWS) return {};
    return access(this.device, constants.R_OK | constants.W_OK).then(() => ({}), e => ({ why: e.code === 'EACCES' ? `This computer doesn't let you use ${this.device}. On most Linux systems, add yourself to the dialout group, then sign in again.` : explain(e.code, this) }));
  }
  /** Makes sure the radio is on receive, then ends rigctld. */
  close(waitMs = 0) {
    this.#closed = true;
    // With a fault at the port, nothing gets through to the radio. One try is enough, in case the port has come back since.
    return this.#ending ??= (async () => {
      if (this.#child) {
        await sleep(waitMs);                                                // the program that keyed the radio goes first
        const ptt = new Ptt({ host: '127.0.0.1', port: this.port }); await Promise.race([ptt.releaseIfKeyed(this.#bad ? 1 : 3), this.#ended]);
        this.#child?.kill(); await Promise.race([this.#ended, sleep(2000)]); this.#child?.kill('SIGKILL');
      }
    })();
  }
}

if (process.env.HFCHAT_SERVE && process.send) {
  let server = null; const tell = m => { if (process.connected) process.send(m, () => {}); };
  const end = async wait => { await server?.close(wait); process.exit(0); };
  process.on('message', m => { if (m.start && !server) { server = new Server({ ...m.start, report: tell }); server.start(); } if (m.close) end(0); });
  process.on('disconnect', () => end(1000));
  for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(s, () => end(1000));
}
