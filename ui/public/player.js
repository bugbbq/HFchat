// Plays a message to the radio. What has not been played yet can be replaced, for text typed while sending.
registerProcessor('player', class extends AudioWorkletProcessor {
  constructor() {
    super(); this.parts = []; this.length = 0; this.at = 0; this.on = false; this.told = 0; this.dead = false;
    this.port.onmessage = ({ data: { sound, from = 0, id, play, stop } }) => {
      if (stop) { this.dead = true; return; }
      if (play) this.on = true;
      if (!sound) return;
      if (from < this.at || from > this.length) return this.port.postMessage({ id, late: true });
      this.parts = this.parts.filter(p => p.from < from).map(p => ({ from: p.from, sound: p.sound.subarray(0, from - p.from) })); this.parts.push({ from, sound });
      this.length = from + sound.length; this.port.postMessage({ id, late: false });
    };
  }
  process(_, [[out]]) {
    if (this.dead) return false;
    if (!this.on) return true;
    for (let i = 0; i < out.length && this.at < this.length;) {
      while (this.parts.length > 1 && this.parts[1].from <= this.at) this.parts.shift();
      const { from, sound } = this.parts[0], n = Math.min(out.length - i, from + sound.length - this.at);
      out.set(sound.subarray(this.at - from, this.at - from + n), i); i += n; this.at += n;
    }
    const done = this.at >= this.length;
    if (done || this.at - this.told >= 2400) { this.told = this.at; this.port.postMessage({ at: this.at, done }); }
    return !done;
  }
});
