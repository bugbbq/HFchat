// Goes to a station that has just said, with an RSID, which mode it is in, if the operator wants that.
import * as messages from './messages.js';
import { tell } from './notes.jsx';
import { onRsid, select } from './receiver.js';
import { drafts } from './respond.js';
import { follows } from './rsid.js';
import { settings } from './store.js';

onRsid(s => {
  const { rxid, mode, hz } = settings.get(), { view } = messages.chat.get(), listening = view === messages.HEARD || view === messages.ALL;
  if (!follows(rxid, s, { mode, hz, listening, partner: messages.partnerAt({ mode, hz }), draft: drafts.get()[messages.HEARD] })) return;
  select(s.mode, s.hz); tell(`Switched to ${s.mode} at ${s.hz} Hz`, 'A station announced it with an RSID.', 'Go back', () => select(mode, hz));
});
