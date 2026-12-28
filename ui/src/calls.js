// Works out who sent a piece of received text. Hams sign as "THEIRCALL DE MYCALL", so the call after DE is
// the sender. When that isn't clear the answer is a guess for the person to confirm, never a decision.
const CALL = '(?:[A-Z]{1,2}|[0-9][A-Z]|[A-Z][0-9])[0-9]{1,3}[A-Z]{1,4}';
const TOKEN = `(?:[A-Z0-9]{1,4}/)?${CALL}(?:/[A-Z0-9]{1,4})*`;
const EDGE = '(?![A-Z0-9/])', START = '(?<![A-Z0-9/])';

/** W4XAB for "w4xab", "W4XAB/P" or "VE3/W4XAB"; null if there is no callsign in it. */
export function baseCall(text) {
  const parts = String(text ?? '').trim().toUpperCase().split('/').filter(p => new RegExp(`^${CALL}$`).test(p));
  return parts.sort((a, b) => b.length - a.length)[0] ?? null;
}
// One wrong letter apart: probably the same station with a misprint.
const near = (a, b) => a !== b && a.length === b.length && [...a].filter((c, i) => c !== b[i]).length === 1;
const same = (a, b) => a === b || near(a, b);

// Every "[TO] DE FROM". While text is still arriving, a call at the very end may be incomplete, so it waits.
function signed(text, final) {
  const re = new RegExp(`(?:${START}(${TOKEN})[\\s,.]+|(?:${START}CQ[\\s,.]+)+)?${START}DE\\s+(${TOKEN})${EDGE}`, 'g');
  // JTTY, and some contest operators, leave out DE when calling: "CQ W4XAB CQ", "TU W4XAB CQ", "CQ W4XAB".
  const cq = new RegExp(`${START}(?:CQ[\\s,.]+(${TOKEN})${EDGE}(?![\\s,.]+DE\\s)|TU\\s+(${TOKEN})\\s+CQ${EDGE})`, 'g'), all = text.toUpperCase();
  return [...all.matchAll(re), ...all.matchAll(cq)].filter(m => final || m.index + m[0].length < text.length)
    .map(m => (m[0].match(/DE\s+\S+$/) ? { at: m.index, to: baseCall(m[1]), from: baseCall(m[2]) } : { at: m.index, to: null, from: baseCall(m[1] ?? m[2]) }))
    .sort((a, b) => a.at - b.at);
}
/** The last station to sign in this text, for labelling a signal. */
export const lastSender = text => signed(text, false).at(-1)?.from ?? null;

/** Splits text where a second station starts signing, for when one answers before the decoder sees a gap. */
export function turns(text) {
  const cuts = []; let who = null;
  for (const s of signed(text, true)) {
    if (who && !same(who, s.from)) cuts.push(s.at);
    who = s.from;
  }
  return [0, ...cuts].map((at, i) => text.slice(at, cuts[i]).trim()).filter(Boolean);
}

/**
 * { call, me, guess }: call is the chat it belongs in, or null if that isn't clear; me is true if the
 * operator sent it; guess is a callsign to suggest. `known` lists the callsigns that already have chats.
 */
export function whose(text, { mine = null, known = [], final = true } = {}) {
  const all = signed(text, final), votes = new Map();
  if (!all.length) {
    const seen = (text.toUpperCase().match(new RegExp(START + TOKEN + EDGE, 'g')) ?? []).map(baseCall).filter(c => c !== mine);
    return { call: null, me: false, guess: seen.at(-1) ?? null };
  }
  for (const s of all) votes.set(s.from, (votes.get(s.from) ?? 0) + 1);
  const ranked = [...votes].sort((a, b) => b[1] - a[1]), [first, second] = ranked;
  const old = ranked.find(([c]) => c === mine || known.includes(c))?.[0];
  let from = first[0], clear = !second || first[1] > second[1];
  if (!clear && old && ranked.every(([c]) => same(c, old))) { from = old; clear = true; }
  if (clear && first[1] === 1 && from !== old) {
    const usual = [mine, ...known].find(c => c && near(c, from));      // a new call one letter off a familiar one
    if (usual) return { call: null, me: false, guess: usual === mine ? from : usual };
  }
  if (!clear) return { call: null, me: false, guess: from === mine ? null : from };
  if (from !== mine) return { call: from, me: false, guess: null };
  const to = all.map(s => s.to).filter(c => c && c !== mine);
  return { call: to.at(-1) ?? null, me: true, guess: null };
}
