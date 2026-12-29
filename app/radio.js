// Starts and stops rig/serve.js, the separate program that runs rigctld, for the radio picked in Setup.
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { command } from '../rig/hamlib.js';
import { APART } from './transmit.js';

const PROGRAM = fileURLToPath(new URL('../rig/serve.js', import.meta.url));
export class RadioServer {
  #child = null; #gone = Promise.resolve();
  /** onState gets { up, why }, as described in rig/serve.js. */
  constructor(file, onState) { Object.assign(this, { file, onState }); }
  async start(choice) {
    const args = command(choice); this.stop(); const turn = this.turn = {}; await this.#gone; if (this.turn !== turn) return;
    const c = this.#child = fork(PROGRAM, [], { ...APART, env: { ...process.env, HFCHAT_SERVE: '1' } });
    this.#gone = new Promise(done => { c.on('exit', done); c.on('error', done); });
    c.on('message', m => { if (this.#child === c) this.onState(m); });
    c.on('exit', () => { if (this.#child === c) { this.#child = null; this.onState({ up: false, why: 'Starting the radio connection again' }); setTimeout(() => { if (this.turn === turn) this.start(choice).catch(() => {}); }, 300); } });
    c.send({ start: { file: this.file, args, port: choice.port, link: choice.link, device: choice.device } });
  }
  /** Ends it after the radio is back on receive. */
  stop() { this.turn = null; const c = this.#child; this.#child = null; if (c?.connected) c.send({ close: true }, () => {}); }
  /** HFchat is closing: let go, and leave the rest to that program. */
  close() { this.turn = null; const c = this.#child; this.#child = null; if (c?.connected) c.disconnect(); }
  get pid() { return this.#child?.pid; }
}
