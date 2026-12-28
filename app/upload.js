// Sends logged contacts to QRZ and World Radio League, and writes ADIF, the file format every logging program reads.
// The only two places Ragchew ever contacts on the internet are the addresses in SITES, and only for a contact the
// operator chose to send, to check a key, or to list the logbooks to choose from.
const SITES = { qrz: 'https://logbook.qrz.com/api', wrl: 'https://api.worldradioleague.com/v1' };
const AGENT = 'Ragchew/0.4 (amateur radio digital chat)';
const GRID = /^[A-R]{2}(\d{2}([A-X]{2}(\d{2})?)?)?$/i;

/** ADIF's names for a mode: ["PSK", "PSK31"], ["OLIVIA", "OLIVIA 8/250"], ["CONTESTI", "CONTESTI 8/500"]. */
export function adifMode(mode) {
  if (/^PSK\d+$/.test(mode)) return ['PSK', mode];
  const m = mode.match(/^(Olivia|Contestia) (.+)$/);
  if (m) { const base = m[1] === 'Olivia' ? 'OLIVIA' : 'CONTESTI'; return [base, `${base} ${m[2]}`]; }
  return [mode.toUpperCase(), null];
}
/** One contact as an ADIF record. ADIF is plain ASCII, so accents are dropped and anything else becomes "?". */
export function adif(c) {
  const on = new Date(c.t_on).toISOString(), off = new Date(c.t_off).toISOString(), [mode, sub] = adifMode(c.mode);
  const date = s => s.slice(0, 10).replaceAll('-', ''), time = s => s.slice(11, 19).replaceAll(':', '');
  const f = { CALL: c.call, QSO_DATE: date(on), TIME_ON: time(on), QSO_DATE_OFF: date(off), TIME_OFF: time(off), BAND: c.band, FREQ: c.freq && (c.freq / 1e6).toFixed(6), MODE: mode, SUBMODE: sub,
    RST_SENT: c.rst_sent, RST_RCVD: c.rst_rcvd, NAME: c.name, QTH: c.qth, GRIDSQUARE: c.grid, COMMENT: c.notes, STATION_CALLSIGN: c.my_call, MY_GRIDSQUARE: c.my_grid };
  return Object.entries(f).filter(([, v]) => v).map(([k, v]) => {
    const s = String(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').replace(/[^\x20-\x7e]/g, '?');
    return `<${k}:${s.length}>${s}`;
  }).join(' ') + ' <EOR>';
}
export const adifFile = list => `Ragchew contact log\n<ADIF_VER:5>3.1.4 <PROGRAMID:7>Ragchew <EOH>\n${list.map(adif).join('\n')}\n`;

function wrlBody(c, logbook) {
  const [mode, sub] = adifMode(c.mode), grid = g => (GRID.test(g ?? '') ? g : null);
  // World Radio League refuses a contact with an empty or unknown field, so only filled ones go.
  const f = { programId: 'ragchew', logbookId: logbook, call: c.call, timestamp: new Date(c.t_on).toISOString().replace(/\.\d+Z$/, 'Z'), freq: c.freq && c.freq / 1e6, band: c.band, mode: mode === 'PSK' ? sub : mode,
    rstSent: c.rst_sent, rstRcvd: c.rst_rcvd, stationCallsign: c.my_call, myGridsquare: grid(c.my_grid), name: c.name, gridsquare: grid(c.grid), qth: c.qth, notes: c.notes };
  return Object.fromEntries(Object.entries(f).filter(([, v]) => v));
}

export class Uploader {
  constructor(sites = SITES) { this.sites = sites; }
  async #call(name, url, options) {
    try {
      const r = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(20000), headers: { 'User-Agent': AGENT, ...options.headers } });
      return { status: r.status, body: (await r.text()).slice(0, 1e6) };
    } catch { throw new Error(`Couldn't reach ${name}. Check your internet connection.`); }
  }
  async #qrz(fields) {
    const r = await this.#call('QRZ', this.sites.qrz, { method: 'POST', body: new URLSearchParams(fields) });
    if (r.status !== 200) throw new Error(`QRZ had a problem (error ${r.status}). Try again later.`);
    // The reason may itself contain "&", so read each field up to the next known one.
    const get = k => { const m = r.body.trim().match(new RegExp(`(?:^|&)${k}=(.*?)(?=&[A-Z_]+=|$)`, 's')); if (!m) return ''; try { return decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch { return m[1]; } };
    const result = get('RESULT') || get('STATUS'), reason = get('REASON').trim();
    if (result === 'AUTH') throw new Error(`QRZ didn't accept the key${reason ? ` (${reason})` : ''}. It needs a QRZ XML subscription or higher.`);
    if (result === 'OK' || result === 'REPLACE' || /duplicate/i.test(reason)) return;
    throw new Error(`QRZ refused it: ${reason || 'no reason given'}`);
  }
  async #wrl(path, key, body) {
    const r = await this.#call('World Radio League', this.sites.wrl + path, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
      headers: { Accept: 'application/json', Authorization: `Bearer ${key}`, ...(body && { 'Content-Type': 'application/json' }) } });
    if (r.status >= 200 && r.status < 300) { try { return JSON.parse(r.body); } catch { return {}; } }
    let e = {}; try { e = JSON.parse(r.body).error ?? {}; } catch { /* not JSON */ }
    if (e.code === 'DUPLICATE_CONTACT') return;
    if (r.status === 401) throw new Error("World Radio League didn't accept the key.");
    if (e.code === 'LOGBOOK_REQUIRED') throw new Error('World Radio League needs to know which logbook to use. Choose one in Settings, under Logging.');
    if (r.status === 404 && e.field === 'logbookId') throw new Error('World Radio League no longer has that logbook. Choose another one.');
    throw new Error(e.message ? `World Radio League refused it: ${e.message}${e.field ? ` (${e.field})` : ''}` : `World Radio League had a problem (error ${r.status}). Try again later.`);
  }
  /** The World Radio League logbooks this key can write to: [{ id, name }]. Locked ones take no contacts, so they are left out. */
  async logbooks(key) {
    const all = []; let cursor = '';
    for (let page = 0; page < 50; page++) {
      const a = await this.#wrl(`/logbooks?limit=100${cursor && `&cursor=${encodeURIComponent(cursor)}`}`, key);
      if (!Array.isArray(a?.data)) throw new Error("World Radio League's list of logbooks couldn't be read.");
      for (const b of a.data) if (b?.id && !b.isLocked) all.push({ id: String(b.id), name: String(b.name || 'Unnamed logbook') });
      const next = a.meta?.nextCursor; if (!next || next === cursor) break; cursor = String(next);
    }
    return all;
  }
  /** Resolves if the logbook has the contact, now or already; otherwise throws an Error to show the operator. */
  send(service, key, contact, logbook) { return service === 'qrz' ? this.#qrz({ KEY: key, ACTION: 'INSERT', ADIF: adif(contact) }) : this.#wrl('/contacts', key, wrlBody(contact, logbook)); }
  /** Checks a key without logging anything. */
  async check(service, key) { await (service === 'qrz' ? this.#qrz({ KEY: key, ACTION: 'STATUS' }) : this.#wrl('/me', key)); }
}
