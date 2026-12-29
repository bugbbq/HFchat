// How a typed message goes out on the air: who it's for and who it's from, in the style each mode's users expect.
const SWAP = { '\u2018': "'", '\u2019': "'", '\u201c': '"', '\u201d': '"', '\u2013': '-', '\u2014': '-', '\u2026': '...' };
// Letter by letter, so that each one sent can be traced back to the one typed.
function plain(typed, jtty) {
  let text = ''; const at = []; let i = 0;
  for (const c of typed) {
    let out = /\s/.test(c) ? ' ' : SWAP[c] ?? c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/gu, '?');
    if (out === ' ' && (!text || text.endsWith(' '))) out = '';
    if (jtty) out = out.toUpperCase().replace(/[^A-Z0-9 +\-./?!"#$%,&*()_'=[\]{}<>|:;]/g, '#');
    for (const o of out) { text += o; at.push(i); }
    i += c.length;
  }
  if (text.endsWith(' ')) { text = text.slice(0, -1); at.pop(); }
  return { text, at };
}
/** Has this text its own signature already? */
export const signs = (typed, mine) => new RegExp(`(^|\\s)(DE|CQ)\\s+${mine}(\\s|$)`, 'i').test(typed.replace(/\s+/g, ' ').trim());

/**
 * { text, at }: what goes out, and for each letter of it the place in `typed` it came from (-1 before it, Infinity after).
 * "k" means "your turn", unless the text already says it is ending; JTTY marks the end of a message itself, and has capitals only.
 */
export function compose(typed, { to = null, mine, mode, bare = signs(typed, mine) }) {
  const jtty = mode === 'JTTY', body = plain(typed, jtty); if (!body.text) return { text: '', at: [] };
  if (bare) return body;
  const over = jtty || /(^|\s)(k|kn|sk|bk|ar|cl)[.!]?$/i.test(body.text), before = to ? `${to} ${jtty ? 'DE' : 'de'} ${mine} ` : '', after = (to ? '' : ` ${jtty ? 'DE' : 'de'} ${mine}`) + (over ? '' : ' k');
  return { text: before + body.text + after, at: [...Array(before.length).fill(-1), ...body.at, ...Array(after.length).fill(Infinity)] };
}
/** What goes out around the typed text, to show beside it: { before, after, body } with body the length of the text between. */
export function frame(typed, opts) {
  const { text, at } = compose(typed.trim() ? typed : 'x', opts), before = at.filter(i => i === -1).length, after = at.filter(i => i === Infinity).length;
  return { before: text.slice(0, before), after: typed.trim() ? text.slice(text.length - after) : '', body: text.length - before - after };
}
export const cq = (mine, mode) => (mode === 'JTTY' ? `CQ ${mine} CQ` : `CQ CQ CQ de ${mine} ${mine} ${mine} pse k`);
