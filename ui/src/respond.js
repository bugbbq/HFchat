// Going from hearing a station to talking with it.
import { HEARD, chat, keep, open } from './messages.js';
import { rx, select } from './receiver.js';
import { createStore, settings } from './store.js';
import { blocked, send, tx } from './transmit.js';

export const drafts = createStore({});                       // unsent text, for each chat
const there = s => { const now = settings.get(); return now.mode === s.mode && Math.abs(now.hz - s.hz) < 3; };
/** Shows what is being said on a signal, without starting a chat. */
export function listenIn(s) { if (!there(s)) select(s.mode, s.hz); open(HEARD); }
/** Puts the station on the chat list and opens it there. Sends nothing. */
export async function openChat(s) { if (!there(s)) select(s.mode, s.hz); await keep(s.call); open(s.call); }
/**
 * The same, and calls them. If they are still sending, or sending isn't possible yet, the call waits in the message box
 * instead, so that nobody is talked over.
 */
export async function respond(s) {
  const mine = settings.get().call, words = `${s.call} ${s.call} de ${mine} ${mine}`; await openChat(s);
  if (!mine || tx.get().phase !== 'idle') return;
  // Give the decoder a moment to put what they just said into the chat.
  for (let i = 0; i < 10 && !(chat.get().live || chat.get().thread.length); i++) await new Promise(r => setTimeout(r, 100));
  const sending = chat.get().active || rx.get().signals.some(x => x.on && x.mode === s.mode && Math.abs(x.hz - s.hz) < 20);
  if (sending || blocked(settings.get(), rx.get(), tx.get())) return drafts.set({ [s.call]: drafts.get()[s.call] || words });
  const left = await send(words, s.call, s.call, true, `respond ${s.call}`); if (left) drafts.set({ [s.call]: [left, drafts.get()[s.call]].filter(Boolean).join(' ') });
}
