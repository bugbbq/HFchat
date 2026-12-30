// Turns reports from PSK Reporter into spots: one for each station, with its band, HFchat's name for the mode, and where it is.
import { bandOf } from '../../rig/bands.js';
import { NAMES as FEED } from '../../app/spots.js';
import { baseCall } from './calls.js';
import { BANDS, GROUPS, MODES, callingHz } from './modes.js';

export const KEEP = 15 * 60000, AIR = 10 * 60000;            // how long a spot is listed, and says that someone is on the air
const squeeze = s => s.toUpperCase().replace(/[\s_-]/g, ''), NAMES = new Map(Object.keys(MODES).map(m => [squeeze(m), m]));
export const familyOf = mode => GROUPS.find(g => g.modes.includes(mode))?.name ?? null;
/** HFchat's mode for a name such as "THOR11" or "OLIVIA 8/250". `sure` is false if it names only the family; then it is the usual size. */
export function modeOf(name) {
  const s = squeeze(name).replace(/^BPSK/, 'PSK').replace(/^DOM(INO)?(EX)?(?=\d|$)/, 'DOMINOEX'), mode = NAMES.get(s); if (mode) return { mode, sure: true };
  const g = GROUPS.find(g => g.name.toUpperCase() === s); return g ? { mode: g.usual, sure: false } : null;
}
/** PSK Reporter's names for what the operator is looking for: the mode family chosen in the list, and the mode in use. */
export const wanted = (family, mode) => FEED.filter(n => { const m = modeOf(n); return familyOf(m.mode) === family || (m.sure && m.mode === mode); });
/** The mode families that PSK Reporter was asked about lately enough for their spots to count. */
export const checked = (asked, now = Date.now()) => new Set(Object.entries(asked).filter(([, t]) => now - t < KEEP).map(([n]) => familyOf(modeOf(n)?.mode)));
let map = null;
/** The US state a grid square is in, or '' if a short one spans several. `data` is states.json: a letter for each cell of 5' by 2.5'. */
export function stateOf(grid, data) {
  if (!/^[A-R]{2}\d{2}/.test(grid)) return '';
  if (map?.data !== data) { let last = ''; map = { data, rows: data.rows.split('|').map(r => (last = r === '=' ? last : r).replace(/(\D)(\d+)/g, (_, c, n) => c.repeat(n))) }; }
  const n = i => grid.charCodeAt(i) - 65, x0 = (n(0) * 20 + grid[2] * 2 - 180 + 126) * 12, y0 = (n(1) * 10 + +grid[3] - 90 - 24) * 24, at = (x, y) => map.rows[y]?.[x] ?? '.';
  const name = c => data.names[c.charCodeAt(0) - (c < 'a' ? 65 : 71)];
  if (grid.length >= 6) {                                      // a cell that is mostly water belongs to the nearest land
    for (let d = 0; d <= 3; d++) for (let y = -d; y <= d; y++) for (let x = -d; x <= d; x++) { const c = at(x0 + n(4) + x, y0 + n(5) + y); if (c !== '.') return name(c); }
    return '';
  }
  const count = {}; let all = 0; for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) { const c = at(x0 + x, y0 + y); if (c !== '.') { all++; count[c] = (count[c] ?? 0) + 1; } }
  const [c, most] = Object.entries(count).sort((a, b) => b[1] - a[1])[0] ?? []; return most > all * .85 ? name(c) : '';
}
const LANDS = { 'Fed. Rep. of Germany': 'Germany', 'European Russia': 'Russia', 'Asiatic Russia': 'Russia', 'Republic of Korea': 'South Korea' };
const middle = list => { const s = [...list].sort((a, b) => a - b); return s[s.length >> 1]; };
/** The spots, newest first. Leaves out the operator's own station, and what HFchat has no mode or band for. */
export function spotsFrom(reports, { mine = '', now = Date.now(), states = null } = {}) {
  const by = new Map();
  for (const r of reports) {
    const m = modeOf(r.mode), band = bandOf(r.freq), base = baseCall(r.call); if (!m || !base || base === baseCall(mine) || !BANDS.includes(band) || now - r.t > KEEP) continue;
    if (!by.has(base)) by.set(base, []); by.get(base).push({ ...r, ...m, band, family: familyOf(m.mode) });
  }
  return [...by].map(([base, list]) => {
    const last = list.reduce((a, b) => (b.t > a.t ? b : a)), same = list.filter(r => r.band === last.band && r.family === last.family && last.t - r.t < 600000), named = same.filter(r => r.sure).sort((a, b) => b.t - a.t)[0] ?? last;
    // Several people heard the same transmission, each a few hertz off. Some report only their dial, in whole kilohertz.
    const heard = same.filter(r => last.t - r.t < 180000).map(r => r.freq), fine = heard.filter(f => f % 1000), grid = list.map(r => r.grid).sort((a, b) => b.length - a.length)[0] ?? '';
    const where = last.land === 'United States' && states ? stateOf(grid, states) : '';
    return { base, call: last.call, band: last.band, mode: named.mode, sure: named.sure, family: last.family, freq: middle(fine.length ? fine : heard), t: last.t, place: where || (LANDS[last.land] ?? last.land) };
  }).sort((a, b) => b.t - a.t || (a.call < b.call ? -1 : 1));
}
/** What the list shows, for the chosen band and mode family ('' for all), and how many there would be for each other choice. */
export function pickSpots(spots, { band = '', family = '', sort = 'new', flip = false }) {
  const inBand = spots.filter(s => !band || s.band === band), inMode = spots.filter(s => !family || s.family === family), tally = (list, key) => list.reduce((n, s) => ({ ...n, [s[key]]: (n[s[key]] ?? 0) + 1 }), {});
  const d = flip ? -1 : 1, shown = inBand.filter(s => !family || s.family === family).sort((a, b) => (sort === 'band' ? d * (BANDS.indexOf(a.band) - BANDS.indexOf(b.band)) || b.t - a.t : d * (b.t - a.t)));
  return { shown, bands: tally(inMode, 'band'), families: tally(inBand, 'family'), inBand: inBand.length, inMode: inMode.length };
}
/** Where to put the radio to hear a spot, and where it is in the sound then. The dial stays, or goes to the mode's usual place, if the spot is heard from there. */
export function aimAt(spot, rig) {
  const half = MODES[spot.mode].width / 2, fits = dial => dial && spot.freq - dial >= 250 + half && spot.freq - dial <= 2750 - half, usual = callingHz(spot.mode, spot.band);
  const dial = fits(rig.freq) && /USB/.test(rig.mode ?? '') ? rig.freq : fits(usual) ? usual : Math.round((spot.freq - 1500) / 10) * 10;
  return { dial, hz: Math.round(spot.freq - dial) };
}
/** The label of a spot's mode: only the family, if that is all that was reported. */
export const modeLabel = s => (s.sure ? s.mode : s.family);
export const age = (t, now = Date.now()) => { const m = Math.floor((now - t) / 60000); return m < 1 ? 'now' : `${m} min`; };
