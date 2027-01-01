import { asWritten, check } from './calls.js';
import { expand } from './macros.js';
// How a typed message goes out on the air: who it's for and who it's from, in the style each mode's users expect.
const SWAP = { '\u2018': "'", '\u2019': "'", '\u201c': '"', '\u201d': '"', '\u2013': '-', '\u2014': '-', '\u2026': '...' };
// Letter by letter, so that each one sent can be traced back to the one typed.
const JTTY = /[^A-Z0-9 +\-./?!"#$%,&*()_'=[\]{}<>|:;]/g, RTTY = /[^A-Z0-9 \-'!&#()"./,;:?$]/g;
export const capitals = mode => /^(JTTY|RTTY)/.test(mode);
function plain(typed, mode) {
  let text = ''; const at = []; let i = 0;
  for (const c of typed) {
    let out = /\s/.test(c) ? ' ' : SWAP[c] ?? c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/gu, '?');
    if (out === ' ' && (!text || text.endsWith(' '))) out = '';
    if (capitals(mode)) out = out.toUpperCase();
    if (mode === 'JTTY') out = out.replace(JTTY, '#'); else if (mode.startsWith('RTTY')) out = out.replace(/[=_]/g, '-').replace(RTTY, '?');
    for (const o of out) { text += o; at.push(i); }
    i += c.length;
  }
  if (text.endsWith(' ')) { text = text.slice(0, -1); at.pop(); }
  return { text, at };
}
/** Has this text its own signature already? */
export const signs = (typed, mine) => new RegExp(`(^|\\s)((DE|CQ)\\s+${mine}(\\s|$)|${mine}:[0-9a-f]{2})`, 'i').test(typed.replace(/\s+/g, ' ').trim());

/**
 * { text, at }: what goes out, and for each letter of it the place in `typed` it came from (-1 before it, Infinity after).
 * `tail`, such as "k", tells the other station it is their turn, unless the text already says it is ending; JTTY marks the end of a message itself. FSQ puts the sender
 * first, with a check code, and then who it is for, so that FSQCALL shows the message to that station.
 */
export function compose(typed, { to = null, mine, mode, bare = signs(typed, mine), tail = 'k' }) {
  const jtty = mode === 'JTTY', fsq = mode.startsWith('FSQ'), de = capitals(mode) ? 'DE' : 'de', end = plain(tail, mode).text, k = end && ` ${end}`, body = plain(typed, mode); if (!body.text) return { text: '', at: [] };
  if (bare) return body;
  const over = jtty || fsq || /(^|\s)((k|kn|sk|bk|ar|cl)|btu(\s\S+)?)[.!]?$/i.test(body.text);
  const before = fsq ? `${hail(mine)}${to ? asWritten(to) : 'allcall'} ` : to ? `${to} ${de} ${mine} ` : '', after = (to || fsq ? '' : ` ${de} ${mine}`) + (over ? '' : k);
  return { text: before + body.text + after, at: [...Array(before.length).fill(-1), ...body.at, ...Array(after.length).fill(Infinity)] };
}
/** What goes out around the typed text, to show beside it: { before, after, body } with body the length of the text between. */
export function frame(typed, opts) {
  const { text, at } = compose(typed.trim() ? typed : 'x', opts), before = at.filter(i => i === -1).length, after = at.filter(i => i === Infinity).length;
  return { before: text.slice(0, before), after: typed.trim() ? text.slice(text.length - after) : '', body: text.length - before - after };
}
const hail = mine => `${mine.toLowerCase()}:${check(mine.toLowerCase())}`;
export const cq = (mine, mode) => (mode.startsWith('FSQ') ? `${hail(mine)}cqcqcq` : mode.startsWith('RTTY') ? `CQ CQ CQ DE ${mine} ${mine} ${mine} K` : mode === 'JTTY' ? `CQ ${mine} CQ` : `CQ CQ CQ de ${mine} ${mine} ${mine} pse k`);
/** How a message to this station ends, from what the operator chose. What isn't known yet, such as a name, is left out with the comma after it. */
export const ending = (tail, known) => (!known.CALL && /<CALL>/i.test(tail) ? 'k' : expand(tail, known).text.replace(/<[^>]*>[,;:]?\s*/g, '').replace(/\s+/g, ' ').trim());
