// The ham bands, and whether a transmission is allowed as the radio is set now. No Node code: the window uses this too.
const BANDS = [
  ['160m', 1.8, 2], ['80m', 3.5, 4], ['60m', 5.25, 5.45], ['40m', 7, 7.3], ['30m', 10.1, 10.15], ['20m', 14, 14.35],
  ['17m', 18.068, 18.168], ['15m', 21, 21.45], ['12m', 24.89, 24.99], ['10m', 28, 29.7], ['6m', 50, 54],
  ['2m', 144, 148], ['70cm', 420, 450],
];
/** Ham band for a frequency in Hz, or null outside the bands. */
export const bandOf = hz => BANDS.find(([, lo, hi]) => hz >= lo * 1e6 && hz <= hi * 1e6)?.[0] ?? null;

/** Why Ragchew won't transmit a signal `width` Hz wide, `hz` above the dial; or '' if it may. */
export function txProblem(rig, hz, width) {
  if (rig?.status !== 'connected') return "The radio isn't connected";
  if (!/^(PKT)?USB$/.test(rig.mode ?? '')) return `The radio is in ${rig.mode}. Change it to DATA-U or USB to send`;
  if (!(hz >= 200 && hz <= 2800)) return 'Pick a spot between 200 and 2800 Hz to send';
  const band = bandOf(rig.freq);
  if (!band || bandOf(rig.freq + hz - width / 2) !== band || bandOf(rig.freq + hz + width / 2) !== band) return 'This frequency is outside the ham bands';
  return '';
}
