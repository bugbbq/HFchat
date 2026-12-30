// Who has been heard lately, as reported to PSK Reporter (pskreporter.info, by Philip Gladstone, N1DQ). It takes one mode per question, and
// answers three questions in five minutes from one internet address (it says so when there are more). So a refresh is three questions, about
// the modes that have waited longest for how busy they are. One the operator is looking for goes first. Nothing about the user goes along.
const FEED = 'https://retrieve.pskreporter.info/query', MINUTE = 60000;
export const ASKS = 3, WAIT = 5 * MINUTE + 5000, KEEP = 15 * MINUTE;
const BUSY = 15 * MINUTE, OFFLINE = MINUTE, OFTEN = 5, RARELY = 240;
/** PSK Reporter's names for the modes, and how often to ask about each, in minutes. */
const TURNS = { PSK31: 5, JTTY: 10, RTTY: 10, 'OLIVIA 8/250': 15, OLIVIA: 15, PSK63: 30 };
export const NAMES = [...Object.keys(TURNS), 'OLIVIA 16/500', 'OLIVIA 8/500', 'OLIVIA 4/250', 'OLIVIA 32/1000', 'CONTESTIA', 'CONTESTIA 8/250', 'CONTESTIA 4/250', 'CONTESTIA 8/500', 'PSK125', 'QPSK31', 'THOR22', 'THOR11', 'THOR16', 'MFSK16', 'MFSK32', 'MFSK', 'DOMINO', 'DOMINOEX', 'FSQ', 'IFKP', 'MT63'];

const plain = s => s.replace(/&(lt|gt|quot|apos|amp);/g, (_, n) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[n]);
/** The reports in an answer, or null if it isn't one. */
export function read(xml, now = Date.now()) {
  if (!/<receptionReports[\s>]/.test(String(xml).slice(0, 500))) return null;
  const out = [];
  for (const [, tag] of String(xml).slice(0, 3000000).matchAll(/<receptionReport\s([^>]*)>/g)) {
    const a = Object.fromEntries([...tag.matchAll(/(\w+)="([^"]*)"/g)].map(([, k, v]) => [k, plain(v).slice(0, 60)]));
    const call = (a.senderCallsign ?? '').toUpperCase(), freq = Number(a.frequency), t = Math.min(now, Number(a.flowStartSeconds) * 1000);
    if (!/^[A-Z0-9/]{3,16}$/.test(call) || !(freq > 1e6 && freq < 5e8) || !(now - t < KEEP) || !a.mode) continue;
    out.push({ call, freq, t, mode: a.mode.toUpperCase(), grid: /^[A-R]{2}\d{2}([A-X]{2})?/i.exec(a.senderLocator ?? '')?.[0].toUpperCase() ?? '', land: a.senderDXCC ?? '' });
  }
  return out;
}
/** The modes to ask about now: those whose wait is longest, measured against how often they should come. */
export function choose(asked, now, want = []) {
  const since = Math.min(now, ...Object.values(asked)), every = n => (want.includes(n) ? OFTEN : TURNS[n] ?? RARELY) * MINUTE;
  // The rare ones, still unasked, take their first turns spread out, so that they don't push the busy ones aside.
  const wait = n => (n in asked ? (now - asked[n]) / every(n) : want.includes(n) || n in TURNS ? Infinity : (now - since) / every(n) + 1 - NAMES.indexOf(n) / NAMES.length);
  return NAMES.map((n, i) => ({ n, i, w: wait(n), first: want.includes(n) })).sort((a, b) => (a.w === b.w ? b.first - a.first || a.i - b.i : b.w - a.w)).slice(0, ASKS).map(x => x.n);
}
const pause = ms => new Promise(done => setTimeout(done, ms));
export function spotter(get = fetch, { clock = Date.now, gap = 300 } = {}) {
  let have = new Map(), asked = {}, at = 0, next = 0, problem = '', asking = null, fresh = true;
  const state = () => { const old = clock() - KEEP; return { at, next, problem, asked: { ...asked }, reports: [...have.values()].flat().filter(r => r.t > old) }; };
  // What was known when HFchat was last closed, so that starting it again asks nothing too soon.
  function recall(s) {
    const now = clock(); if (!Array.isArray(s?.reports) || !(s.next < now + 2 * BUSY)) return;
    at = Number(s.at) || 0; next = s.next; for (const n of NAMES) { if (s.asked?.[n] <= now) asked[n] = s.asked[n]; const l = s.reports.filter(r => r.mode === n); if (l.length) have.set(n, l); }
  }
  async function go(want) {
    let got = 0; next = clock() + WAIT; problem = '';
    for (const mode of choose(asked, clock(), want)) {
      let r; try { r = await get(`${FEED}?${new URLSearchParams({ mode, flowStartSeconds: -KEEP / 1000, rronly: 1, rptlimit: 1000 })}`, { headers: { 'User-Agent': 'HFchat' }, signal: AbortSignal.timeout(15000) }); } catch { problem = 'offline'; next = clock() + (got ? WAIT : OFFLINE); break; }
      const list = r.ok ? read(await r.text().catch(() => ''), clock()) : null;
      if (!list) { problem = 'busy'; const wait = Number(r.headers?.get?.('retry-after')) * 1000; next = clock() + (wait > 0 && wait < 4 * BUSY ? Math.max(wait + 5000, MINUTE) : BUSY); break; }   // perhaps a browser here shows its map too, which counts
      have.set(mode, list); asked[mode] = at = clock(); got++; next = clock() + WAIT; if (gap) await pause(gap);
    }
    if (got) problem = '';
  }
  /** The latest spots. Asks for new ones only if `more`, and never sooner than PSK Reporter allows. `want`: names of modes that go first. */
  return async (more, want = [], before = null) => {
    if (fresh) { fresh = false; if (before) recall(before); }
    if (more && !asking && clock() >= next) asking = go(want).finally(() => { asking = null; }); if (asking) await asking; return state();
  };
}
