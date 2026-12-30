// An estimate of the RST report for a station: readability, strength, tone.
import { doubtful } from './copy.js';

const LETTERS = 12;
/** The same for the tuned signal, from the text it gave and the dB on show. */
export const reportHere = (copy, snr) => (copy && snr !== null ? report([{ ...copy, snr }]) : null);
/**
 * Such as '579' for what one station sent, or null if that is too little to go by. Readability follows the share of doubtful letters.
 * Strength follows the last signal-to-noise ratio, at 6 dB for each S-unit, with an ordinary band's noise taken to be between S5 and S6:
 * the radio's own meter would show everything in the passband together. Nothing here measures the tone, so that is always 9.
 */
export function report(messages) {
  const theirs = messages.filter(m => !m.me && m.text), snr = theirs.filter(m => Number.isFinite(m.snr)).at(-1)?.snr, poor = doubtful(theirs, LETTERS); if (snr === undefined || poor === null) return null;
  const r = poor < .04 ? 5 : poor < .1 ? 4 : poor < .25 ? 3 : poor < .5 ? 2 : 1, s = Math.max(1, Math.min(9, Math.round(5.5 + snr / 6)));
  return `${r}${s}9`;
}
