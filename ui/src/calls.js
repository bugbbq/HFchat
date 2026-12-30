// Works out who sent a piece of received text. Hams sign as "THEIRCALL DE MYCALL", so the call after DE is
// the sender. When that isn't clear the answer is a guess for the person to confirm, never a decision.
const CALL = '(?:[A-Z]{1,2}|[0-9][A-Z]|[A-Z][0-9])[0-9]{1,3}[A-Z]{1,4}';
export const TOKEN = `(?:[A-Z0-9]{1,4}/)?${CALL}(?:/[A-Z0-9]{1,4})*`;
const EDGE = '(?![A-Z0-9/])', START = '(?<![A-Z0-9/])';

/** W4XAB for "w4xab", "W4XAB/P" or "VE3/W4XAB"; null if there is no callsign in it. */
export function baseCall(text) {
  const parts = String(text ?? '').trim().toUpperCase().split('/').filter(p => new RegExp(`^${CALL}$`).test(p));
  return parts.sort((a, b) => b.length - a.length)[0] ?? null;
}
/** Received text without codes that stand for no letter. The reader before 0.8.1 let some through, and they are in saved messages. */
export const readable = text => text.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\ufffd]/g, '');
// One wrong letter apart: probably the same station with a misprint.
const near = (a, b) => a !== b && a.length === b.length && [...a].filter((c, i) => c !== b[i]).length === 1;
/** Is `a` a callsign with its start or end missing? "KD0W" is a piece of "KD0WGB". */
export const piece = (a, b) => !!a && !!b && a.length >= 3 && a.length < b.length && b.length - a.length <= 3 && (b.startsWith(a) || b.endsWith(a));
// One letter lost or added in the middle.
const slip = (a, b) => { const [s, l] = a.length < b.length ? [a, b] : [b, a]; return l.length - s.length === 1 && [...l].some((_, i) => l.slice(0, i) + l.slice(i + 1) === s); };
/** Close enough to be one station, read badly once. */
export const alike = (a, b) => near(a, b) || piece(a, b) || piece(b, a) || slip(a, b);
const same = (a, b) => a === b || near(a, b) || piece(a, b) || piece(b, a);

// FSQ messages begin "from:a1to text", where a1 is a check on the letters of the sender's callsign as written.
export function check(text) { let v = 0; for (const c of text) { v ^= c.charCodeAt(0) & 255; for (let i = 0; i < 8; i++) v = (v << 1 ^ (v & 128 ? 7 : 0)) & 255; } return v.toString(16).padStart(2, '0'); }
const spelled = new Map();                                     // FSQ programs may tell capitals and small letters apart, so keep a callsign as its owner writes it
export const asWritten = call => spelled.get(call) ?? call.toLowerCase();
function fsq(text, final) {
  const out = [];
  for (const m of text.matchAll(/([A-Za-z0-9/]{3,20}):([0-9a-f]{2})[ ]*([A-Za-z0-9/]*)/g)) {
    if (!final && m.index + m[0].length === text.length) continue;
    for (let n = 3; n <= m[1].length; n++) {                   // stray letters may stand before the callsign
      const from = m[1].slice(-n), call = baseCall(from); if (!call || check(from) !== m[2]) continue;
      if (from.length === call.length) spelled.set(call, from);
      out.push({ at: m.index + m[1].length - n, to: new RegExp(`^${TOKEN}$`, 'i').test(m[3]) ? baseCall(m[3]) : null, from: call, cq: /^cqcqcq/i.test(m[3]) }); break;
    }
  }
  return out;
}
// Every "[TO] DE FROM". While text is still arriving, a call at the very end may be incomplete, so it waits.
function signed(text, final) {
  const re = new RegExp(`(?:${START}(${TOKEN})[\\s,.]+|(?:${START}CQ[\\s,.]+)+)?${START}DE\\s+(${TOKEN})${EDGE}`, 'g');
  // JTTY, and some contest operators, leave out DE when calling: "CQ W4XAB CQ", "TU W4XAB CQ", "CQ W4XAB".
  const cq = new RegExp(`${START}(?:CQ[\\s,.]+(${TOKEN})${EDGE}(?![\\s,.]+DE\\s)|TU\\s+(${TOKEN})\\s+CQ${EDGE})`, 'g'), all = text.toUpperCase();
  return [...all.matchAll(re), ...all.matchAll(cq)].filter(m => final || m.index + m[0].length < text.length)
    .map(m => (m[0].match(/DE\s+\S+$/) ? { at: m.index, to: baseCall(m[1]), from: baseCall(m[2]) } : { at: m.index, to: null, from: baseCall(m[1] ?? m[2]) }))
    .concat(fsq(text, final)).sort((a, b) => a.at - b.at);
}
/**
 * What a signal is doing, from its latest text: { kind, call, other }. kind is 'you' (calling the operator), 'cq', 'talk' (in
 * contact with `other`, if that is known), 'me' (the operator's own signal) or 'unknown'.
 */
export function activity(text, mine = null) {
  const all = signed(text, false), last = all.at(-1); if (!last) return { kind: 'unknown', call: null, other: null };
  const call = last.from; if (call === mine) return { kind: 'me', call, other: last.to };
  if (mine && last.to === mine) return { kind: 'you', call, other: null };
  // "CQ POTA CQ POTA de W4XAB": CQ just before the signature, with nobody else's call between.
  const before = text.toUpperCase().slice(Math.max(0, last.at - 40), last.at + 12);
  if (last.cq || !last.to && /(?<![A-Z0-9])CQ(?![A-Z0-9])/.test(before)) return { kind: 'cq', call, other: null };
  const other = last.to ?? all.map(s => s.from).filter(c => c !== call && c !== mine && !alike(c, call)).at(-1) ?? null;
  return { kind: 'talk', call, other: other && !same(other, call) ? other : null };
}
/** Who a message is addressed to, if it says so. */
export const addressed = text => signed(text, true).map(s => s.to).filter(Boolean).at(-1) ?? null;
/** Is a message part of a conversation with the operator? Not if it's a CQ, or for someone else. `talking`: they are in a contact now. */
export function forMe(text, mine, talking) {
  const up = text.toUpperCase(), to = addressed(text); if (mine && (new RegExp(START + mine + EDGE).test(up) || to && alike(to, mine))) return true;
  return !!talking && !to && !new RegExp(`${START}CQ${EDGE}`).test(up);
}

/** Is this someone calling CQ, not a message that only mentions one, and not one to the operator? Also true while it is still arriving. */
export const callingCq = (text, mine) => { const up = text.toUpperCase(); return !(mine && new RegExp(START + mine + EDGE).test(up)) && new RegExp(`^[^A-Z0-9]*CQ${EDGE}|CQ[\\s,.]+(?:CQ|DE)${EDGE}|${START}TU\\s+${TOKEN}\\s+CQ${EDGE}`).test(up); };
/** A station that comes back after a pause can get a second signal from the scanner. Leaves out the earlier ones that have stopped. */
export const latestOnly = signals => signals.filter(s => s.on || !s.call || !signals.some(o => o !== s && o.call === s.call && (o.on || o.last > s.last || (o.last === s.last && o.id > s.id))));

/** Does this text sign `call` more than once? Then it was hardly a misreading. */
const count = (text, call) => (text.toUpperCase().match(new RegExp(START + TOKEN + EDGE, 'g')) ?? []).filter(t => baseCall(t) === call).length;
export const repeats = (text, call) => count(text, call) > 1;

/** Splits text where a second station starts signing, for when one answers before the decoder sees a gap. */
export const turns = text => spans(text).map(([at, end]) => text.slice(at, end).trim());
/** The same as [start, end] pairs. */
export function spans(text) {
  const cuts = []; let who = null;
  for (const s of signed(text, true)) {
    if (who && !same(who, s.from)) cuts.push(s.at);
    who = s.from;
  }
  return [0, ...cuts].map((at, i) => [at, cuts[i] ?? text.length]).filter(([at, end]) => text.slice(at, end).trim());
}

/**
 * { call, me, guess }: call is the chat it belongs in, or null if that isn't clear; me is true if the
 * operator sent it; guess is a callsign to suggest. `known` lists the callsigns that already have chats.
 * `partner` is the station last heard on this same frequency; `talking` means the operator is in a contact with them.
 */
export function whose(text, { mine = null, known = [], final = true, partner = null, talking = false } = {}) {
  let all = signed(text, final); const votes = new Map();
  if (!all.length) {
    const seen = (text.toUpperCase().match(new RegExp(START + TOKEN + EDGE, 'g')) ?? []).map(baseCall).filter(c => c !== mine && !(mine && alike(c, mine)));       // their own call, misread, is still theirs
    // In a contact, unsigned text on the same frequency is the rest of what they were saying, unless it is short and names
    // someone else, or keeps naming them. A callsign or two in a long message is only being talked about, or misread.
    const others = partner ? seen.filter(c => c !== partner && !alike(c, partner)) : seen, called = others.some((c, i) => others.indexOf(c) !== i);
    if (partner && talking && (!others.length || (text.trim().length > 60 && !called))) return { call: partner, me: false, guess: null };
    return { call: null, me: false, guess: seen.at(-1) ?? null };
  }
  // A callsign cut short is the longer one it is part of, if that is signed here too. One read just once, and nearly that of
  // the station already on this frequency, is that station.
  const times = c => count(text, c), froms = [...new Set(all.map(s => s.from))];
  const really = c => {
    if (!c || c === mine) return c;
    const whole = froms.filter(o => o !== mine && piece(c, o)).sort((a, b) => b.length - a.length)[0]; if (whole) c = whole;
    return partner && c !== partner && partner !== mine && alike(c, partner) && times(c) < 2 ? partner : c;
  };
  all = all.map(s => ({ ...s, from: really(s.from) }));
  for (const s of all) votes.set(s.from, (votes.get(s.from) ?? 0) + 1);
  const ranked = [...votes].sort((a, b) => b[1] - a[1]), [first, second] = ranked;
  const old = ranked.find(([c]) => c === mine || known.includes(c))?.[0];
  let from = first[0], clear = !second || first[1] > second[1];
  if (!clear && old && ranked.every(([c]) => same(c, old))) { from = old; clear = true; }
  if (clear && first[1] === 1 && from !== old) {
    const usual = [mine, ...known].find(c => c && (near(c, from) || piece(from, c)));      // a new call one letter off a familiar one, or part of it
    if (usual) return { call: null, me: false, guess: usual === mine ? from : usual };
  }
  if (!clear) return { call: null, me: false, guess: from === mine ? null : from };
  if (from !== mine) return { call: from, me: false, guess: null };
  const to = all.map(s => s.to).filter(c => c && c !== mine);
  return { call: to.at(-1) ?? null, me: true, guess: null };
}
