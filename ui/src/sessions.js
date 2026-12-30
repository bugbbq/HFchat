// Groups a chat into sessions, the way a phone puts a date between conversations: a new one starts after half an
// hour's silence, or when the band or mode changes. One session is one contact to log.
export const GAP = 30 * 60 * 1000;

export function sessions(messages) {
  const out = [];
  for (const m of messages) {
    const s = out.at(-1);
    if (s && m.t - s.end < GAP && s.band === m.band && s.mode === m.mode) { s.messages.push(m); s.end = m.t; s.freq ??= m.freq; }
    else out.push({ id: m.id, start: m.t, end: m.t, band: m.band, mode: m.mode, freq: m.freq, messages: [m] });
  }
  return out;
}
export const SILENT = 10 * 60 * 1000;
// "SK" ends a contact. The decoder may add a stray letter or two after it.
const over = text => /(^|\s)sk\W*$/i.test(text) || /(^|\s)SK\s.{0,3}$/.test(text) || /\b73\b.*\ssk\b/i.test(text);
/** Is this session finished? 'sk' if one of them signed off, 'quiet' if nothing came for ten minutes, or null. */
export const ended = (s, now = Date.now()) => (s.messages.slice(-3).some(m => over(m.text)) ? 'sk' : now - s.end > SILENT ? 'quiet' : null);
/** What was read on a spot, without what was already over for ten minutes when the operator came there at `since`. */
export const latest = (messages, since) => { const old = messages.filter(m => m.t <= since).at(-1); return old && since - old.t > SILENT ? messages.filter(m => m.t > since) : messages; };
/** The logged contact that covers a session, if there is one. */
export const loggedAs = (s, contacts) => contacts.find(c => c.band === s.band && c.mode === s.mode && c.t_on <= s.end + 60000 && c.t_off >= s.start - 60000) ?? null;

export function when(t, now = Date.now()) {
  const d = new Date(t), n = new Date(now), y = new Date(now); y.setDate(y.getDate() - 1);
  const same = o => d.toDateString() === o.toDateString();
  return { day: same(n) ? 'Today' : same(y) ? 'Yesterday' : d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: d.getFullYear() === n.getFullYear() ? undefined : 'numeric' }),
    time: d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) };
}
/** What the messages themselves say about the contact. Only a starting point: the operator checks it before saving. */
export function details(messages) {
  const theirs = messages.filter(m => !m.me).map(m => m.text).join(' '), mine = messages.filter(m => m.me).map(m => m.text).join(' ');
  const rst = s => s.match(/\b(?:RST|RSQ|UR|YOUR|YOU ARE|YOU['’]RE|REPORT)\b[\s:,=]*(?:RST|RSQ|IS|ARE)?[\s:,=]*([1-5][1-9N][1-9N])\b/i)?.[1].toUpperCase().replaceAll('N', '9') ?? '';
  const name = theirs.match(/\b(?:my name is|name is|name hr is|name hr|name:|name|op is|op:)\s+([A-Za-z][a-z]{1,14}|[A-Z]{2,15})\b/i)?.[1] ?? '';
  const grid = theirs.match(/\b(?:grid|loc|locator|qra)\b[\s:]*(?:is|sq|square)?[\s:]*([A-R]{2}\d{2}(?:[A-X]{2})?)\b/i)?.[1].toUpperCase() ?? '';
  // Many give the signal-to-noise ratio instead, such as "-8 dB".
  const db = s => { const m = s.match(/(?:^|[\s:=])([+-]?)\s?(\d{1,2})\s?dB\b/i); return m ? `${m[1] || '+'}${m[2].padStart(2, '0')}` : ''; };
  return { rst_rcvd: rst(theirs) || db(theirs), rst_sent: rst(mine) || db(mine), name: /^(is|hr|here|de)$/i.test(name) ? '' : name && name[0].toUpperCase() + name.slice(1).toLowerCase(), grid };
}
