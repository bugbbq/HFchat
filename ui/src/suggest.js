// Suggests the word that was probably sent when a few letters in it are doubtful, as a spelling checker does. Only doubtful letters are ever
// changed, and only if a single known word fits the clear ones. Callsigns, numbers, reports, grids, names and places are left alone.
const HAM = 'antenna antennas dipole vertical amplifier transceiver receiver transmitter frequency frequencies bandwidth waterfall propagation sunspot conditions contest activation activator hunter park parks summit logbook callsign repeater keyboard ragchew macro macros digital olivia contestia thor domino fldigi yaesu icom kenwood elecraft flex hamlib watts watt barefoot tuner coax balun beam yagi rotor tower ground radials noise static fading band bands signal signals copy copied solid roger armchair element elements loop endfed wire hello evening morning afternoon tonight thanks weather cloudy sunny rain snow degrees grandkids retired'.split(' ');
export function dictionary({ common, more }) {
  const byLength = new Map(), known = new Set([...common.split(' '), ...more.split(' '), ...HAM]);
  for (const w of new Set([...common.split(' '), ...HAM])) { if (!byLength.has(w.length)) byLength.set(w.length, []); byLength.get(w.length).push(w); }
  return { byLength, known };
}
const AFTER = /^(name|names|op|qth|city|town|handle|de|cq|in|near|from|rst|grid|loc)$/i;   // a name, place or callsign may follow
/** The words to suggest: [{ at, end, word, read }], with places in the text. */
export function suggest(text, doubt, { byLength, known }) {
  if (doubt?.length !== text.length || !doubt.includes('?')) return [];
  const out = [], clear = [...text].filter((c, i) => doubt[i] !== '?' && /[a-z]/i.test(c)).join(''), shouting = clear === clear.toUpperCase(); let careful = 0;
  for (const m of text.matchAll(/\S+/g)) {
    let at = m.index, end = at + m[0].length; const sure = i => doubt[i] !== '?';
    while (at < end && sure(at) && /[("'“]/.test(text[at])) at++; while (end > at && sure(end - 1) && /[.,;:!?)"'”]/.test(text[end - 1])) end--;
    const word = text.slice(at, end), skip = careful > 0; careful = AFTER.test(word) ? 2 : Math.max(0, careful - 1);
    const spots = [...word].map((_, i) => i), firm = spots.filter(i => sure(at + i)); if (skip || word.length < 4 || firm.length === word.length || firm.length < 3 || firm.length < word.length * .6) continue;
    if (!firm.every(i => /[a-z]/i.test(word[i])) || known.has(word.toLowerCase())) continue;
    const upper = firm.every(i => word[i] === word[i].toUpperCase()); if (upper && !shouting) continue;                     // a callsign or an abbreviation
    if (!shouting && sure(at) && /[A-Z]/.test(word[0]) && !/(^|[.!?]\s+)$/.test(text.slice(0, at))) continue;              // a name
    const fits = (byLength.get(word.length) ?? []).filter(w => firm.every(i => w[i] === word[i].toLowerCase())); if (fits.length !== 1) continue;
    const got = [...fits[0]].map((c, i) => (sure(at + i) ? word[i] : upper ? c.toUpperCase() : c)).join('');
    out.push({ at, end, word: got, read: word });
  }
  return out;
}
