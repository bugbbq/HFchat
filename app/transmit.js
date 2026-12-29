// Starts and talks to rig/ptt.js, the separate program that keys the radio.
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PROGRAM = fileURLToPath(new URL('../rig/ptt.js', import.meta.url));

/** Windows ends a program's children along with it, unless they are detached. These must outlive a crash, to release the radio. */
export const APART = { execArgv: [], detached: true, windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc'] };

/** onState gets { on }, { on: false, why }, { stuck } and { off }, as described in rig/ptt.js. */
export class Transmitter {
  #child = null; #next = 0; #asked = new Map(); #on = false; #at = null;
  constructor(onState) { this.onState = onState; }
  get busy() { return this.#on; }
  #start() {
    if (this.#child?.connected) return this.#child;
    const c = this.#child = fork(PROGRAM, [], { ...APART, env: { ...process.env, HFCHAT_PTT: '1' } });
    c.on('message', m => {
      if (m.id) { const a = this.#asked.get(m.id); this.#asked.delete(m.id); m.error ? a?.fail(new Error(m.error)) : a?.done(); return; }
      if (m.off) this.#on = false;
      this.onState(m);
    });
    const gone = () => {
      if (this.#child !== c) return;
      this.#child = null; for (const a of this.#asked.values()) a.fail(new Error("The part of HFchat that keys the radio stopped")); this.#asked.clear();
      if (this.#on) { this.onState({ on: false, why: 'Sending stopped unexpectedly' }); this.#start().send({ rescue: true, ...this.#at }); }
    };
    c.on('exit', gone); c.on('error', gone);
    return c;
  }
  key({ host, port }, seconds, longest) {
    if (this.#on) return Promise.reject(new Error('HFchat is already sending'));
    this.#on = true; this.#at = { host, port }; const id = ++this.#next;
    return new Promise((done, fail) => { this.#asked.set(id, { done, fail: e => { if (this.#child) this.#on = false; fail(e); } }); this.#start().send({ id, key: seconds, longest, host, port }); });
  }
  extend(seconds) { if (this.#on && this.#child?.connected && seconds > 0) this.#child.send({ extend: seconds }); }
  beat() { if (this.#on && this.#child?.connected) this.#child.send({ beat: true }); }
  stop(why = 'Stopped') { if (this.#on && this.#child?.connected) this.#child.send({ stop: why }); }
  /** Lets the program go; it releases the radio first if it has to. */
  close() { const c = this.#child; this.#child = null; if (c?.connected) c.disconnect(); }
  get pid() { return this.#child?.pid; }
}
