// Sends logged contacts to QRZ, World Radio League and Cloudlog or Wavelog, passes them to other programs as ADIF over UDP
// (Log4OM and many more), and writes ADIF files. HFchat contacts only the addresses in SITES and the ones the operator typed in,
// and only for a contact the operator chose to send, to check a key, or to list what there is to choose from.
import { createSocket } from 'node:dgram';
const SITES = { qrz: 'https://logbook.qrz.com/api', wrl: 'https://api.worldradioleague.com/v1' };
const AGENT = 'HFchat/0.8 (amateur radio digital chat)';
const GRID = /^[A-R]{2}(\d{2}([A-X]{2}(\d{2})?)?)?$/i;

/** ADIF's names for a mode: ["PSK", "PSK31"], ["OLIVIA", "OLIVIA 8/250"], ["CONTESTI", "CONTESTI 8/500"], ["THOR", "THOR22"]. */
export function adifMode(mode) {
  if (/^Q?PSK\d+$/.test(mode)) return ['PSK', mode];
  const [name, speed] = mode.split(' ');
  if (name === 'RTTY' || name === 'MT63') return [name, null];
  if (name === 'MFSK') return ['MFSK', `MFSK${speed}`];
  if (name === 'THOR') return ['THOR', `THOR${speed.toUpperCase()}`];
  if (name === 'DominoEX') return ['DOMINO', `DOM${speed}`];
  if (name === 'FSQ') return ['MFSK', 'FSQCALL'];
  if (name === 'IFKP') return ['MFSK', null];                  // ADIF has no name for it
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
const HEAD = '<ADIF_VER:5>3.1.4 <PROGRAMID:6>HFchat <EOH>\n';
export const adifFile = list => `HFchat contact log\n${HEAD}${list.map(adif).join('\n')}\n`;

function wrlBody(c, logbook) {
  const [mode, sub] = adifMode(c.mode), grid = g => (GRID.test(g ?? '') ? g : null);
  // World Radio League refuses a contact with an empty or unknown field, so only filled ones go.
  const f = { programId: 'hfchat', logbookId: logbook, call: c.call, timestamp: new Date(c.t_on).toISOString().replace(/\.\d+Z$/, 'Z'), freq: c.freq && c.freq / 1e6, band: c.band, mode: mode === 'PSK' ? sub : mode,
    rstSent: c.rst_sent, rstRcvd: c.rst_rcvd, stationCallsign: c.my_call, myGridsquare: grid(c.my_grid), name: c.name, gridsquare: grid(c.grid), qth: c.qth, notes: c.notes };
  return Object.fromEntries(Object.entries(f).filter(([, v]) => v));
}

/** The address of a Cloudlog or Wavelog, as typed or copied from the browser, down to the part before /index.php. */
export function cloudAddress(typed) {
  let u; try { u = new URL(/^https?:\/\//i.test(typed.trim()) ? typed.trim() : `https://${typed.trim()}`); } catch { throw new Error("That doesn't look like a web address"); }
  if (u.username || u.password) throw new Error("Leave the user name and password out of the address");
  return u.origin + u.pathname.replace(/\/index\.php.*$/i, '').replace(/\/+$/, '');
}
/** Passes one contact to another program. UDP gives no answer, so this only says that it was handed over. */
export function sendUdp(host, port, contact) {
  host = String(host ?? '').trim(); port = Number(port);
  if (!host || !(Number.isInteger(port) && port > 0 && port < 65536)) return Promise.reject(new Error('Enter its address and port in Setup, under Logging.'));
  return new Promise((done, fail) => {
    const s = createSocket(host.includes(':') ? 'udp6' : 'udp4'), bad = e => { s.close(); fail(new Error(`It couldn't be passed on to ${host} port ${port} (${e.code ?? e.message}).`)); };
    s.once('error', bad); s.send(HEAD + adif(contact), port, host, e => { if (e) return bad(e); s.close(); done(); });
  });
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
    if (e.code === 'LOGBOOK_REQUIRED') throw new Error('World Radio League needs to know which logbook to use. Choose one in Setup, under Logging.');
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
  // Cloudlog's own wording for problems is kept. Its key goes in the address when listing stations: its API has no other way.
  async #cloud(saved, path, body) {
    const { url, key } = JSON.parse(saved), r = await this.#call('Cloudlog', `${url}/index.php/api/${path(encodeURIComponent(key))}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, ...body }) } : {});
    let a = null; try { a = JSON.parse(r.body); } catch { /* not JSON */ }
    if (r.status >= 200 && r.status < 300 && a) return a;
    if (a?.reason) throw new Error(/api key/i.test(a.reason) ? "Cloudlog didn't accept the key. It has to allow both reading and writing." : `Cloudlog refused it: ${a.reason}`);
    throw new Error(r.status === 200 ? "There's no Cloudlog at that address." : `Cloudlog had a problem (error ${r.status}). Check the address.`);
  }
  /** The station locations in a Cloudlog account: [{ id, name }], the one in use first. */
  async stations(saved) {
    const a = await this.#cloud(saved, k => `station_info/${k}`); if (!Array.isArray(a)) throw new Error("There's no Cloudlog at that address.");
    return a.filter(s => s?.station_id).sort((x, y) => (y.station_active ? 1 : 0) - (x.station_active ? 1 : 0)).map(s => ({ id: String(s.station_id), name: [s.station_profile_name, s.station_callsign].filter(Boolean).join(', ') || `Station ${s.station_id}` }));
  }
  async #toCloud(saved, c, station) {
    if (!station) throw new Error('Choose a Cloudlog station in Setup, under Logging.');
    const a = await this.#cloud(saved, () => 'qso', { station_profile_id: station, type: 'adif', string: adif(c) }), why = (a.messages ?? []).join(' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!(a.imported_count > 0) && !/duplicate/i.test(why)) throw new Error(`Cloudlog refused it: ${why || 'no reason given'}`);
  }
  /** Resolves if the logbook has the contact, now or already; otherwise throws an Error to show the operator. */
  send(service, key, contact, logbook) { return service === 'cloudlog' ? this.#toCloud(key, contact, logbook) : service === 'qrz' ? this.#qrz({ KEY: key, ACTION: 'INSERT', ADIF: adif(contact) }) : this.#wrl('/contacts', key, wrlBody(contact, logbook)); }
  /** Checks a key without logging anything. */
  async check(service, key) { await (service === 'cloudlog' ? this.stations(key) : service === 'qrz' ? this.#qrz({ KEY: key, ACTION: 'STATUS' }) : this.#wrl('/me', key)); }
}
