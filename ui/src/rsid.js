// RSID, the short burst of tones that says which mode a message is in: when to send one, and when to follow one.
const NONE = /^(JTTY|FSQ .*|MFSK 4|IFKP (0\.5|2))$/;
/** Has this mode an RSID? */
export const hasRsid = mode => !NONE.test(mode);
export const RECEIVE = [['name', 'Name the signal, but stay where I am'], ['near', 'Switch to it if it is close to my signal'], ['any', 'Switch to it anywhere on the waterfall'], ['off', 'Ignore it']];
export const SEND = [['off', 'Never'], ['cq', 'Only when I call CQ'], ['always', 'With every message']];
export const NEAR = 200, WIDTH = 172;                          // Hz: what counts as close, and how wide a burst is
// As in fldigi: these are easily told by ear and eye, and share crowded places where a burst this wide would be in the way.
const PLAIN = /^(PSK31|RTTY .*)$/;
/** Does this message go out with an RSID before it? */
export const announces = (choice, mode, text) => hasRsid(mode) && !PLAIN.test(mode) && (choice === 'always' || (choice === 'cq' && /^\s*CQ\b/i.test(text)));
/** Should HFchat go to a signal that has just sent an RSID? Never away from a chat, a contact or something half written. */
export function follows(choice, signal, { mode, hz, listening, partner, draft }) {
  if (!['near', 'any'].includes(choice) || !listening || partner || draft?.trim()) return false;
  const off = Math.abs(signal.hz - hz); return (signal.mode !== mode || off > 3) && (choice === 'any' || off <= NEAR);
}
