import { useSyncExternalStore } from 'react';

/** A small shared state: set() merges, useStore() redraws whoever reads the part that changed. */
export function createStore(state) {
  const watchers = new Set();
  return { get: () => state, set: change => { state = { ...state, ...change }; watchers.forEach(w => w()); }, watch: w => { watchers.add(w); return () => watchers.delete(w); } };
}
export const useStore = (store, pick) => useSyncExternalStore(store.watch, () => pick(store.get()));

/** Asks the main process for something; throws an Error whose message can be shown. */
export async function ask(what, ...args) {
  const { value, error } = await ragchew.ask(what, ...args);
  if (error) throw new Error(error);
  return value;
}

const saved = (() => { try { return JSON.parse(localStorage.getItem('settings')) ?? {}; } catch { return {}; } })();
export const settings = createStore({ mode: 'PSK31', hz: 1500, host: '127.0.0.1', port: '4532', source: '', label: '', call: '', grid: '', look: 'dark', ...saved });
settings.watch(() => localStorage.setItem('settings', JSON.stringify(settings.get())));
