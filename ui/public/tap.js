// Brings incoming sound from 48,000 samples a second down to the decoder's 8,000 and passes it on.
// The filter keeps 0-3400 Hz and removes everything that would fold back as a false signal; the browser's
// own rate conversion does not. This node's output stays silent.
const STEP = 6, TAPS = 385, MID = (TAPS - 1) / 2, CUT = 3900 / 48000;
const fir = Float64Array.from({ length: TAPS }, (_, i) => {
  const t = i - MID, sinc = t ? Math.sin(2 * Math.PI * CUT * t) / (Math.PI * t) : 2 * CUT;
  return sinc * (.42 - .5 * Math.cos(2 * Math.PI * i / (TAPS - 1)) + .08 * Math.cos(4 * Math.PI * i / (TAPS - 1)));
});
registerProcessor('tap', class extends AudioWorkletProcessor {
  constructor() {
    super();
    this.past = new Float32Array(TAPS * 2); this.at = 0; this.phase = 0;   // written twice, so any TAPS in a row are contiguous
    this.out = new Float32Array(1024); this.n = 0;
    this.to = []; this.port.onmessage = e => { this.to = e.data; };
  }
  process([input]) {
    for (const v of input[0] ?? []) {
      this.past[this.at] = this.past[this.at + TAPS] = v;
      this.at = (this.at + 1) % TAPS;
      if (++this.phase < STEP) continue;
      this.phase = 0;
      let sum = 0;
      for (let i = 0; i < TAPS; i++) sum += fir[i] * this.past[this.at + i];
      this.out[this.n++] = sum;
      if (this.n === 1024) { for (const p of this.to) p.postMessage(this.out); this.n = 0; }
    }
    return true;
  }
});
