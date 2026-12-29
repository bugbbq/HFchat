import { ask, createStore, settings, useStore } from './store.js';
import { isDay } from './sun.js';

const GROUP = { '80m': '80m-40m', '60m': '80m-40m', '40m': '80m-40m', '30m': '30m-20m', '20m': '30m-20m', '17m': '17m-15m', '15m': '17m-15m', '12m': '12m-10m', '10m': '12m-10m' };
const feed = createStore({ got: null });
export const getConditions = () => { if (settings.get().conditions) ask('conditions').then(got => feed.set({ got }), () => {}); };
/** What to show per band now: { day, bands: { '20m': 'Good', … } }, or null. */
export function useConditions() {
  const got = useStore(feed, s => s.got), on = useStore(settings, s => s.conditions), grid = useStore(settings, s => s.grid); if (!got || !on) return null;
  const day = isDay(grid), now = got[day ? 'day' : 'night']; return { day, bands: Object.fromEntries(Object.entries(GROUP).map(([band, g]) => [band, now[g]])) };
}
