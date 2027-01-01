// The signal report's scale. HFchat measures, keeps and compares signals with the noise taken in 2500 Hz. fldigi measures each mode in
// its own way, which for PSK gives far higher numbers.
// Left, signals of a known strength in 2500 Hz; right, what fldigi 4.2.03 shows for them. Olivia, Contestia, MFSK and THOR aren't here, as they
// read within 4 dB of it, and nor is RTTY: there fldigi shows about -7 for every good signal, which tells nobody anything.
const SHOWN = [
  [/^Q?PSK31$/, [[-12, 11], [-6, 16], [0, 21], [6, 26], [12, 29]]], [/^Q?PSK63$/, [[-4, 20], [4, 26], [12, 30]]], [/^Q?PSK125$/, [[-4, 23], [4, 29], [12, 30]]], [/^Q?PSK\d/, [[-12, 27], [-6, 29], [0, 31]]],
  [/^MT63/, [[4, 15], [12, 17], [20, 19]]], [/^DominoEX/, [[-12, -17], [-6, -12], [0, -5], [6, -3], [12, 3], [20, 6]]],
];
let scale = 'fldigi';
export const useScale = s => { scale = s; };
/** The dB to show for a signal measured at `snr`. */
export function onShow(snr, mode = '', as = scale) {
  const points = as === 'fldigi' && Number.isFinite(snr) ? SHOWN.find(([m]) => m.test(mode))?.[1] : null; if (!points) return snr;
  const [lo, a] = points[0], [hi, b] = points.at(-1); if (snr <= lo) return Math.round(snr - lo + a); if (snr >= hi) return b;
  const i = points.findIndex(([x]) => x > snr), [x0, y0] = points[i - 1], [x1, y1] = points[i]; return Math.round(y0 + (snr - x0) / (x1 - x0) * (y1 - y0));
}
