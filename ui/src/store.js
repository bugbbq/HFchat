import { useColorScheme } from '@mantine/hooks';
import { useSyncExternalStore } from 'react';
import { STARTERS, WAS } from './macros.js';
import { useScale } from './decibels.js';

/** A small shared state: set() merges, useStore() redraws whoever reads the part that changed. */
export function createStore(state) {
  const watchers = new Set();
  return { get: () => state, set: change => { state = { ...state, ...change }; watchers.forEach(w => w()); }, watch: w => { watchers.add(w); return () => watchers.delete(w); } };
}
export const useStore = (store, pick) => useSyncExternalStore(store.watch, () => pick(store.get()));

/** Asks the main process for something; throws an Error whose message can be shown. */
export async function ask(what, ...args) {
  const { value, error } = await hfchat.ask(what, ...args);
  if (error) throw new Error(error);
  return value;
}

const saved = (() => { try { return JSON.parse(localStorage.getItem('settings')) ?? {}; } catch { return {}; } })();
export const settings = createStore({ mode: 'PSK31', hz: 1500, host: '127.0.0.1', port: '4532', source: '', label: '', call: '', grid: '', name: '', qth: '', antenna: '', zoom: 1, tools: false, squelch: 50, sayDb: true, radio: { model: null, name: '', link: 'serial', device: '', baud: 38400, ptt: 'RIG', pttDevice: '', civ: '', port: 4532 },
  // Whoever set up a rigctld before HFchat could run one keeps it.
  rigBy: Object.keys(saved).length ? 'other' : 'hfchat', macros: null, cloudStation: null, log4om: { on: false, host: '127.0.0.1', port: '2333' }, udp: { on: false, host: '127.0.0.1', port: '' }, look: 'auto', retro: false, wrlBook: null, updates: true, signs: false, conditions: true, spots: true, spotsEvery: 5, spotsOpen: true, spotBand: '', spotMode: '', spotSort: 'new', spotFlip: false, fill: true, rxid: 'name', txid: 'off', wheel: 5, keys: 5, flrig: { host: '127.0.0.1', port: '12345' }, tail: 'k', ownTail: '<NAME>, back to you. <CALL> de <MYCALL> kn', span: 3000, gain: null, afc: true, reach: 50, db: 'fldigi', tidy: 0, updateSeen: '', welcomed: Object.keys(saved).length > 0, sendOn: false, output: '', outputLabel: '', drive: 20, driveByBand: false, drives: {}, limit: 180, ...saved });
// Macros changed before there was one for the signal report get it too, once.
if (saved.macros && !saved.sayDb) { const db = STARTERS.find(m => m.id === 'snr'); if (!saved.macros.some(m => m.id === 'snr')) settings.set({ macros: [...saved.macros, db] }); }
// Macros go out as written since 0.11, so the ones still as they came get the endings HFchat used to add.
if (settings.get().macros) settings.set({ macros: settings.get().macros.map(m => (WAS[m.id] === m.text ? { ...m, text: STARTERS.find(s => s.id === m.id).text } : m)) });
// In 0.11 and 0.12 the 8-bit look was two color schemes of its own.
if (settings.get().look.startsWith('8bit')) settings.set({ look: settings.get().look.slice(5), retro: true });
const scale = () => useScale(settings.get().db); scale(); settings.watch(scale);
settings.watch(() => localStorage.setItem('settings', JSON.stringify(settings.get())));

export const LOOKS = { light: 'Light', dark: 'Dark', auto: 'Same as computer' };
/** 'light' or 'dark': the operator's choice, or the computer's. */
export function useLook() { const look = useStore(settings, s => s.look), system = useColorScheme('light', { getInitialValueInEffect: false }); return look === 'auto' ? system : look; }
export const useRetro = () => useStore(settings, s => s.retro);
