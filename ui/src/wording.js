// How a typed message goes out on the air: who it's for and who it's from, in the style each mode's users expect.
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...').replace(/\s+/g, ' ').trim().replace(/[^\x20-\x7e]/g, '?');

/** Text that already signs itself is left alone. "k" means "your turn"; JTTY marks the end of a message itself, and has capitals only. */
export function frame(text, to, mine, mode) {
  const jtty = mode === 'JTTY'; text = plain(text); if (!text) return '';
  if (jtty) text = text.toUpperCase().replace(/[^A-Z0-9 +\-./?!"#$%,&*()_'=[\]{}<>|:;]/g, '#');
  if (new RegExp(`(^|\\s)(DE|CQ)\\s+${mine}(\\s|$)`, 'i').test(text)) return text;
  if (jtty) return to ? `${to} DE ${mine} ${text}` : `${text} DE ${mine}`;
  return to ? `${to} de ${mine} ${text} k` : `${text} de ${mine} k`;
}
export const cq = (mine, mode) => (mode === 'JTTY' ? `CQ ${mine} CQ` : `CQ CQ CQ de ${mine} ${mine} ${mine} pse k`);
