// Macros: saved text with fldigi's variables in it. The names mean what they mean in fldigi: RST is the report you give, MYRST the one you got.
const pad = n => String(n).padStart(2, '0'), DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function stamp(format, t, utc) {
  const d = utc ? { y: t.getUTCFullYear(), mo: t.getUTCMonth(), d: t.getUTCDate(), w: t.getUTCDay(), h: t.getUTCHours(), m: t.getUTCMinutes(), s: t.getUTCSeconds() } : { y: t.getFullYear(), mo: t.getMonth(), d: t.getDate(), w: t.getDay(), h: t.getHours(), m: t.getMinutes(), s: t.getSeconds() };
  const f = { Y: d.y, y: pad(d.y % 100), m: pad(d.mo + 1), d: pad(d.d), H: pad(d.h), I: pad(d.h % 12 || 12), M: pad(d.m), S: pad(d.s), p: d.h < 12 ? 'AM' : 'PM', a: DAYS[d.w].slice(0, 3), A: DAYS[d.w], b: MONTHS[d.mo].slice(0, 3), B: MONTHS[d.mo], x: `${pad(d.mo + 1)}/${pad(d.d)}/${pad(d.y % 100)}`, Z: utc ? 'UTC' : 'local', '%': '%' };
  return format.replace(/%(.)/g, (all, k) => f[k] ?? all);
}
/** tag: [what it is, in words; what to call it when it is missing] */
export const TAGS = {
  CALL: ['Their callsign', 'their callsign'], NAME: ['Their name', 'their name'], QTH: ['Their town', 'their town'], LOC: ['Their grid square', 'their grid square'], RST: ['The report you give them', 'the report you give them'], SNR: ['Their signal, in dB', 'their signal in dB'], MYRST: ['The report they gave you', 'the report they gave you'],
  MYCALL: ['Your callsign', 'your callsign'], MYNAME: ['Your name', 'your name'], MYQTH: ['Your town', 'your town'], MYLOC: ['Your grid square', 'your grid square'], ANTENNA: ['Your antenna', 'your antenna'],
  FREQ: ['Frequency, in MHz', 'the frequency'], BAND: ['Band', 'the band'], MODE: ['Mode', 'the mode'], ZT: ['Time, UTC'], ZD: ['Date, UTC'], ZDT: ['Date and time, UTC'], LT: ['Time, local'], LD: ['Date, local'], LDT: ['Date and time, local'], VER: ['This app and its version'],
};
const TIMES = { LDT: ['%x %H:%M %Z'], ZDT: ['%x %H:%MZ', 1], LT: ['%H%ML'], ZT: ['%H%MZ', 1], LD: ['%Y-%m-%d'], ZD: ['%Y-%m-%d', 1] };
const NOTHING = /^(TX|RX|TX\/RX|CLRTX)$/;                    // sending starts and ends by itself here
const TAG = /<(!?@?\/?[A-Z#][A-Z0-9/+]*)(?::([^>]*))?>/g;
/** { text, missing, unknown }: the text with everything known filled in. What isn't known yet stays in it as a variable. */
export function expand(text, known, now = new Date()) {
  const missing = [], unknown = [];
  const out = text.replace(TAG, (all, tag, more) => {
    if (NOTHING.test(tag)) return '';
    if (TIMES[tag]) return stamp(more?.replace(/^"|"$/g, '') || TIMES[tag][0], now, TIMES[tag][1]);
    if (!TAGS[tag] || more !== undefined) { unknown.push(all); return all; }
    if (known[tag]) return known[tag];
    missing.push(tag); return all;
  });
  return { text: out.replace(/^[ \t]+|[ \t]+$/g, ''), missing: [...new Set(missing)], unknown: [...new Set(unknown)] };
}
export const list = words => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);
/** now: send at once; otherwise the text goes in the message box. */
export const STARTERS = [
  { id: 'cq', title: 'CQ', text: 'CQ CQ CQ de <MYCALL> <MYCALL> <MYCALL> pse k', now: true },
  { id: 'answer', title: 'Answer', text: '<CALL> <CALL> de <MYCALL> <MYCALL> k', now: true },
  { id: 'report', title: 'Report', text: "Thanks for the call. You're <RST> <RST>. Name is <MYNAME>, in <MYQTH>. How copy? k", now: true },
  { id: 'snr', title: 'SNR', text: 'Your signal here is <SNR> dB SNR.', now: true },
  { id: 'station', title: 'Station', text: 'Antenna here is <ANTENNA>. Grid is <MYLOC>.', now: true },
  { id: 'again', title: 'Say again', text: 'Sorry, I missed some of that. Please say again. k', now: true },
  { id: '73', title: '73', text: 'Thanks for the chat, <NAME>! 73 <CALL> de <MYCALL> sk', now: true },
  { id: 'qrz', title: 'QRZ?', text: 'QRZ? de <MYCALL> <MYCALL> k', now: true },
];
/** The macros with "k" or "btu" at their end changed to `tail`. Calls to everyone keep their "k". */
export const retail = (macros, tail) => macros.map(m => (/^\s*(CQ|QRZ)\b/i.test(m.text) ? m : { ...m, text: m.text.replace(/(\s)(k|btu)(\s*)$/i, (_, a, was, b) => a + (was === was.toUpperCase() ? tail.toUpperCase() : tail) + b) }));
/** The same macros before 0.11, when HFchat still put callsigns and "k" around them. */
export const WAS = { answer: '<CALL> <CALL> de <MYCALL> <MYCALL>', report: "Thanks for the call. You're <RST> <RST>. Name is <MYNAME>, in <MYQTH>. How copy?", again: 'Sorry, I missed some of that. Please say again.', 73: 'Thanks for the chat, <NAME>! 73 sk' };
