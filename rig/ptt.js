// Puts the radio on transmit and, above all, takes it off again. It runs as a separate small program with its own
// connection to rigctld, so the radio is released even if HFchat freezes or crashes. It lets go when any of these happens:
//   HFchat says stop; the time given for the message is up; HFchat's "still here" signal stops; HFchat is gone;
//   the connection to rigctld fails (it reconnects just to release the radio, and keeps trying until that works).
import net from 'node:net';

export const LONGEST = 600;                    // seconds, whatever is asked for
const OK = /^RPRT 0\s*$/m, sleep = ms => new Promise(r => setTimeout(r, ms));

/** One connection to rigctld. ask() resolves with { match } or { error }, and rejects if the connection fails. */
class Line {
  #buf = ''; #wait = null; #chain = Promise.resolve(); dead = null;
  constructor(host, port, timeoutMs) {
    this.timeoutMs = timeoutMs;
    this.sock = net.connect({ host, port }); this.sock.setEncoding('utf8'); this.sock.setNoDelay(true);
    this.sock.on('data', d => { this.#buf += d; this.#wait?.check(); });
    this.sock.on('error', e => this.close(e)); this.sock.on('close', () => this.close(new Error('closed')));
  }
  close(e = new Error('closed')) { this.dead ??= e; this.sock.destroy(); this.#wait?.fail(this.dead); }
  ask(question, answer) {
    const one = () => new Promise((done, fail) => {
      if (this.dead) return fail(this.dead);
      const end = (fn, v) => { clearTimeout(timer); this.#wait = null; fn(v); };
      const timer = setTimeout(() => this.close(new Error('timeout')), this.timeoutMs);
      this.#buf = '';
      this.#wait = { fail: e => end(fail, e), check: () => {
        if (!this.#buf.endsWith('\n')) return;
        const match = this.#buf.match(answer), bad = this.#buf.match(/^RPRT (-\d+)/m);
        if (match) end(done, { match }); else if (bad) end(done, { error: Number(bad[1]) });
      } };
      this.sock.write(question + '\n');
    });
    const p = this.#chain.then(one, one); this.#chain = p.catch(() => {}); return p;
  }
  /** Is the radio transmitting? null if it can't say. */
  async keyed(vfo) { const r = await this.ask(`+t${vfo}`, /^PTT:\s*(\d+)[^\n]*\n(?:[^\n]*\n)*?RPRT 0\s*$/m); return r.match ? r.match[1] !== '0' : null; }
}

/**
 * report() is called with { on: true } once the radio is transmitting; { on: false, why } as soon as it is time to stop, so the
 * sound can stop at once; { stuck } if the radio can't be released yet; and { off: true } once it is certainly released.
 */
export class Ptt {
  #line = null; #vfo = ''; #held = false; #busy = false; #stop = ''; #timers = []; #beat = 0; #releasing = null; #until = 0; #from = 0; #last = 0; #alarm = null;
  constructor({ host, port, report = () => {}, beatMs = 3000, retryMs = 500, timeoutMs = 3000, watchMs = 1000 }) { Object.assign(this, { host, port, report, beatMs, retryMs, timeoutMs, watchMs }); }
  get held() { return this.#held; }
  beat() { this.#beat = Date.now(); }

  async #open() {
    this.#line?.close(); const line = this.#line = new Line(this.host, this.port, this.timeoutMs);
    const v = await line.ask('+\\chk_vfo', /^(?:ChkVFO:\s*)?([01])\s*$/m); this.#vfo = v.match?.[1] === '1' ? ' currVFO' : '';
    return line;
  }
  #arm() { clearTimeout(this.#alarm); this.#alarm = setTimeout(() => this.release('The time limit was reached'), Math.max(0, this.#until - Date.now())); }
  /** Allows `seconds` in all, counted from the start, because the message has grown. Never past the longest given to key(). */
  extend(seconds) { if (this.#held && !this.#stop && seconds > 0) { this.#until = Math.max(this.#until, Math.min(this.#last, this.#from + seconds * 1000)); this.#arm(); } }
  /** Starts transmitting, for at most `seconds`, or up to `longest` if extended. Rejects, with the radio left on receive, if anything is wrong. */
  async key(seconds, longest = seconds) {
    if (this.#busy || this.#held) throw new Error('HFchat is already sending');
    if (!(seconds > 0)) throw new Error('No time was given');
    this.#busy = true; this.#stop = '';
    try {
      let line; try {
        // rigctld can drop a connection made just as another one ends. Nothing has been asked of the radio yet, so one more try is safe.
        const look = async () => { line = await this.#open(); return line.keyed(this.#vfo); };
        if (await look().catch(async e => { if (e.message === 'timeout') throw e; await sleep(300); if (this.#stop) throw e; return look(); })) throw Object.assign(new Error('The radio is already transmitting, perhaps from another app'), { plain: true });
      } catch (e) { throw e.plain ? e : new Error("The radio didn't answer, so nothing was sent"); }
      if (this.#stop) throw new Error(this.#stop);
      // From here on the radio may be transmitting, whatever the reply says.
      this.#held = true; this.beat();
      this.#from = Date.now(); this.#last = this.#from + Math.min(Math.max(seconds, longest || 0), LONGEST) * 1000; this.#until = Math.min(this.#last, this.#from + seconds * 1000); this.#arm();
      this.#timers = [setInterval(() => { if (Date.now() - this.#beat > this.beatMs) this.release('HFchat stopped responding'); }, Math.min(250, this.beatMs / 4))];
      const r = await line.ask(`+T${this.#vfo} 1`, OK).catch(() => ({}));
      if (this.#stop) { await this.#releasing; throw new Error(this.#stop); }
      if (!r.match) {
        const why = r.error ? `rigctld refused to put the radio on transmit (Hamlib error ${r.error})` : "The radio didn't go to transmit";
        await this.release(why); throw new Error(why);
      }
      this.report({ on: true }); this.#watch(line);
    } finally { this.#busy = false; if (!this.#held) { this.#line?.close(); this.#line = null; } }
  }
  async #watch(line) {
    for (let quiet = 0; this.#held && !this.#stop;) {
      await sleep(this.watchMs); if (!this.#held || this.#stop) return;
      let on; try { on = await line.keyed(this.#vfo); } catch { return this.release('The connection to the radio was lost'); }
      // Twice, because a radio can take a moment to report the change.
      quiet = on === false ? quiet + 1 : 0; if (quiet > 1) return this.release('The radio went back to receive by itself');
    }
  }
  /** Releases a radio that this object didn't key. */
  rescue() { this.#held = true; return this.release('Sending stopped unexpectedly'); }
  /** For when rigctld is about to end: if the radio is transmitting, for whatever reason, release it first. */
  async releaseIfKeyed(most = 3) {
    for (let tries = 0; tries < most; tries++) {
      try { const line = await this.#open(), on = await line.keyed(this.#vfo); line.close(); this.#line = null; if (on) await this.rescue(); return; } catch { await sleep(this.retryMs); }
    }
  }
  /** Puts the radio back on receive. Doesn't give up. */
  release(why = '') {
    this.#stop ||= why || 'Stopped';
    if (!this.#held) return Promise.resolve();
    return this.#releasing ??= (async () => {
      clearTimeout(this.#alarm); this.#timers.forEach(clearInterval); this.report({ on: false, why });
      for (let tries = 1; ; tries++) {
        try {
          const line = this.#line && !this.#line.dead ? this.#line : await this.#open();      // after any unanswered "transmit"
          const r = await line.ask(`+T${this.#vfo} 0`, OK);
          await sleep(Math.min(200, this.retryMs));
          // Released means it accepted the command and doesn't say it is still transmitting, or it says plainly that it isn't.
          const on = await line.keyed(this.#vfo); if (on || (!r.match && on !== false)) throw new Error('still transmitting');
          break;
        } catch { if (tries === 2) this.report({ stuck: true }); await sleep(this.retryMs); }
      }
      this.#held = false; this.#releasing = null; this.#line?.close(); this.#line = null; this.report({ off: true });
    })();
  }
}

// As the separate program: HFchat sends messages, and losing HFchat means release.
if (process.env.HFCHAT_PTT && process.send) {
  let ptt = null;
  const tell = m => { if (process.connected) process.send(m, () => {}); };
  process.on('message', async m => {
    if (m.beat) ptt?.beat();
    if (m.extend) ptt?.extend(m.extend);
    if (m.stop) ptt?.release(m.stop);
    if (m.key) {
      if (ptt?.held) return tell({ id: m.id, error: 'HFchat is already sending' });
      ptt = new Ptt({ host: m.host, port: m.port, report: tell });
      try { await ptt.key(m.key, m.longest); tell({ id: m.id }); } catch (e) { tell({ id: m.id, error: e.message }); }
    }
    // Used when an earlier copy of this program died while transmitting.
    if (m.rescue) { ptt = new Ptt({ host: m.host, port: m.port, report: tell }); ptt.rescue(); }
  });
  process.on('disconnect', async () => { setTimeout(() => process.exit(1), LONGEST * 1000); await ptt?.release('HFchat closed'); process.exit(0); });
  for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(s, async () => { await ptt?.release('HFchat closed'); process.exit(0); });
}
