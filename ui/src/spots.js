// Who has been spotted by others. Keeps the list current while the operator wants it, and no more often than PSK Reporter allows.
import { rx } from './receiver.js';
import { checked, spotsFrom, wanted } from './spotting.js';
import states from './states.json';
import { ask, createStore, settings } from './store.js';

const FILE = 'spots', old = (() => { try { const s = JSON.parse(localStorage.getItem(FILE)); return Array.isArray(s?.reports) && s.next < Date.now() + 1000000 ? s : null; } catch { return null; } })();
/** at: when they came. next: the soonest PSK Reporter may be asked again. now: when the list was worked out. */
export const spots = createStore({ at: 0, next: 0, problem: '', asked: {}, reports: [], ...old, busy: false, list: [], now: Date.now() });
const publish = () => { const now = Date.now(); spots.set({ now, list: spotsFrom(spots.get().reports, { mine: settings.get().call, now, states }) }); };
export const EVERY = [[5, 'Every 5 minutes'], [10, 'Every 10 minutes'], [15, 'Every 15 minutes'], [0, 'Only when I refresh']];
/** When the next refresh comes by itself, or null if only the operator does it. */
export function due({ at, next, problem }, every) { return !every ? null : problem ? next : Math.max(next, at + every * 60000); }
export const canRefresh = (s, now = Date.now()) => !s.busy && now >= s.next;
export async function refreshSpots() {
  if (!canRefresh(spots.get())) return;
  spots.set({ busy: true });
  try {
    const { spotMode, mode } = settings.get(), got = await ask('spots', true, wanted(spotMode, mode), old); spots.set(got); localStorage.setItem(FILE, JSON.stringify(got));
  } catch { spots.set({ problem: 'offline', next: Date.now() + 60000 }); }
  spots.set({ busy: false }); publish();
}
export function startSpots() {
  publish(); let n = 0, mine = settings.get().call, looking = settings.get().spotMode;
  settings.watch(() => { const { call, spotMode, spotsEvery, spots: show } = settings.get(); if (call !== mine) { mine = call; publish(); }
    if (spotMode !== looking) { looking = spotMode; if (looking && show && spotsEvery && !checked(spots.get().asked).has(looking)) refreshSpots(); } });    // the operator's own station goes at once
  setInterval(() => {
    const s = settings.get(); if (!s.spots || !s.welcomed) return;
    const t = due(spots.get(), s.spotsEvery); if (t !== null && Date.now() >= t) refreshSpots(); else if (++n % 10 === 0) publish();
  }, 1000);
}
/** The signal of a station that is being heard here right now. */
export const hearing = (signals, base) => (rx.get().source.startsWith('practice:') ? null : signals.find(s => s.on && s.call === base) ?? null);
