// Fills in letters that were heard badly or not at all, with a word list, as a spelling checker finds words: "ton_gh_" can only be "tonight".
// Clear letters are never changed, so what someone misspelled stays as it was sent. A word is filled in only if a single one fits. The letters
// put in keep the mark of a doubtful letter. Callsigns, numbers, reports, grids, names and places are left alone.
const HAM = 'antenna antennas dipole vertical amplifier transceiver receiver transmitter frequency frequencies bandwidth waterfall propagation sunspot conditions contest activation activator hunter park parks summit logbook callsign repeater keyboard ragchew macro macros digital olivia contestia thor domino fldigi yaesu icom kenwood elecraft flex hamlib watts watt barefoot tuner coax balun beam yagi rotor tower ground radials noise static fading band bands signal signals copy copied solid roger armchair element elements loop endfed wire hello evening morning afternoon tonight thanks weather cloudy sunny rain snow degrees grandkids retired'.split(' ');
// Names and places are never filled in. They are here so that a word that may be one of them is left alone.
const NAMES = 'aaron adam alan albert alex alice allan allen alfred amanda amy andrea andrew andy angela anita anna anne anthony antonio arnold arthur austin barbara barry beth betty bill billy bobby brad bradley brandon brenda brent brian bruce bryan carl carlos carol caroline cathy charles charlie chris christine christopher cindy clarence claude clint connie craig curt curtis cynthia dale daniel danny darrell dave david dean deborah debbie dennis derek diana diane donald donna doug douglas duane dwight earl eddie edgar edward edwin eileen elaine eric ernest eugene evelyn floyd francis frank fred frederick gary gene george gerald gilbert glen glenn gordon greg gregory harold harry harvey helen henry herbert herman howard hugh isaac jack jacob jake james jamie jane janet jason jeff jeffrey jennifer jeremy jerome jerry jesse jessica jill jimmy joan joanne joel john johnny jonathan jorge jose joseph joshua joyce juan judith judy julia julie justin karen karl kathy keith kelly kenneth kent kerry kevin kirk kurt kyle lance larry laura lawrence leon leonard leroy leslie lester lewis linda lisa lloyd louis lucas luis luke lynn manuel marcus margaret maria marie mario marion martha martin marty marvin mary matt matthew maurice melvin michael michelle mike mitch nancy nathan neil nelson nicholas nick nicole norman oliver oscar pablo pamela patricia patrick paul paula pedro peggy peter phil philip phillip rachel ralph ramon randall randy raymond rebecca reginald ricardo richard rick rita robert roberta rodney roger roland ronald ronnie rose ross roy russell ruth ryan sally samuel sandra sandy sarah scott sean shane shannon sharon shawn sheila shirley simon stanley stephen steve steven stewart stuart susan teresa terry theodore theresa thomas timothy todd tommy tony tracy travis troy tyler vernon victor vincent virgil virginia wade wallace walter wanda warren wayne wendy wesley willard william willie zachary'.split(' ');
const PLACES = 'alabama alaska arizona arkansas california carolina colorado connecticut dakota delaware florida georgia hawaii idaho illinois indiana iowa kansas kentucky louisiana maine maryland massachusetts michigan minnesota mississippi missouri montana nebraska nevada hampshire jersey mexico york ohio oklahoma oregon pennsylvania rhode tennessee texas utah vermont washington wisconsin wyoming canada ontario quebec alberta manitoba england scotland ireland wales france germany spain italy portugal belgium holland netherlands denmark norway sweden finland poland austria switzerland greece russia ukraine japan china india australia zealand brazil argentina chile cuba america europe africa asia london paris berlin chicago boston dallas houston atlanta denver detroit miami orlando tampa phoenix seattle portland asheville charlotte raleigh nashville memphis austin columbus cleveland cincinnati pittsburgh philadelphia'.split(' ');
export function dictionary({ common, more }) {
  const byLength = new Map(), known = new Set([...common.split(' '), ...more.split(' '), ...HAM]), names = new Set([...NAMES, ...PLACES]);
  for (const w of new Set([...common.split(' '), ...HAM, ...names])) { if (!byLength.has(w.length)) byLength.set(w.length, []); byLength.get(w.length).push(w); }
  return { byLength, known, names };
}
const AFTER = /^(name|names|op|qth|city|town|handle|de|cq|in|near|from|rst|grid|loc)$/i;   // a name, place or callsign may follow
const odd = c => /[^a-z]/i.test(c);
/** The text and its marks, with the letters filled in: what is shown. What was received stays as it is in the saved message. */
export function fill(text, doubt, { byLength, known, names }) {
  if (doubt?.length !== text.length || !doubt.includes('?')) return [text, doubt];
  let t = '', d = '', from = 0, careful = 0; const clear = [...text].filter((c, i) => doubt[i] !== '?' && !odd(c)).join(''), shouting = clear === clear.toUpperCase();
  for (const m of text.matchAll(/\S+/g)) {
    let at = m.index, end = at + m[0].length; const sure = i => doubt[i] !== '?';
    while (at < end && sure(at) && /[("'“]/.test(text[at])) at++; while (end > at && /[.,;:!?)"'”]/.test(text[end - 1])) end--;
    const word = text.slice(at, end), low = word.toLowerCase(), skip = careful > 0; careful = AFTER.test(word) ? 2 : Math.max(0, careful - 1);
    const spots = [...word].map((_, i) => i), firm = spots.filter(i => sure(at + i)); if (skip || word.length < 5 || firm.length === word.length || firm.length < 2) continue;
    if (firm.some(i => odd(word[i])) || known.has(low)) continue;
    const upper = firm.every(i => word[i] === word[i].toUpperCase()); if (upper && !shouting) continue;                     // a callsign or an abbreviation
    if (!shouting && sure(at) && /[A-Z]/.test(word[0]) && !/(^|[.!?]\s+)$/.test(text.slice(0, at))) continue;              // a name
    // Each way to line the word up: letter i of the word is letter i, or i + 1 after a lost letter, which must be next to a doubtful one. Clear letters
    // must agree. Of the doubtful ones more than half are right too, so the word that agrees with most of them wins, if none comes close.
    const fit = lost => (byLength.get(word.length + (lost >= 0)) ?? []).filter(w => firm.every(i => w[i + (lost >= 0 && i >= lost)] === low[i])).map(w => ({ w, lost, off: spots.filter(i => w[i + (lost >= 0 && i >= lost)] !== low[i]).length + (lost >= 0) }));
    const gaps = [...spots, word.length].filter(i => (i > 0 && !sure(at + i - 1)) || (i < word.length && !sure(at + i)));
    const fits = [-1, ...gaps].flatMap(fit).sort((a, b) => a.off - b.off), [best] = fits, next = fits.find(f => f.w !== best.w);
    if (!best || best.off > word.length / 3 || names.has(best.w) || (next && next.off - best.off < (firm.length < word.length * .6 ? 2 : 1))) continue;
    const { w, lost } = best, back = i => (lost < 0 || i < lost ? i : i === lost ? -1 : i - 1), kept = i => back(i) >= 0 && sure(at + back(i));
    if (w.endsWith('s') && !kept(w.length - 1) && known.has(w.slice(0, -1))) continue;                                     // one or many? That is not for HFchat to guess
    t += text.slice(from, at) + [...w].map((c, i) => (kept(i) ? word[back(i)] : upper ? c.toUpperCase() : c)).join(''); d += doubt.slice(from, at) + [...w].map((_, i) => (kept(i) ? '.' : '?')).join(''); from = end;
  }
  return [t + text.slice(from), d + doubt.slice(from)];
}
