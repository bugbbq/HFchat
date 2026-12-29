// What Hamlib's rigctld offers: its list of radios, what each one needs, and the command line for one. No radio is touched here.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readdir, readlink } from 'node:fs/promises';
import path from 'node:path';

export const BAUDS = [1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200];
/** How the radio is put on transmit: by a CAT command, or by a line of a serial port. */
export const PTT = ['RIG', 'RTS', 'DTR'];

/** The rigctld that comes with HFchat, or else the one installed on this computer. */
export function program(folder) { const own = folder && path.join(folder, 'hamlib', process.platform === 'win32' ? 'rigctld.exe' : 'rigctld'); return own && existsSync(own) ? own : 'rigctld'; }
const run = (file, args, timeout = 15000) => new Promise((done, fail) => execFile(file, args, { timeout, windowsHide: true, maxBuffer: 4e6 }, (e, out) => (e && !out ? fail(e) : done(out))));
const missing = e => (e.code === 'ENOENT' ? new Error("HFchat's copy of Hamlib is missing. Download HFchat again.") : new Error(`Hamlib couldn't start (${e.message.split('\n')[0]})`));

/** From "rigctld -l": [{ id, name, maker, status }], by name. */
export function parseList(text) {
  const lines = text.split(/\r?\n/), head = lines.find(l => /^\s*Rig #\s+Mfg/.test(l)); if (!head) return [];
  const at = ['Mfg', 'Model', 'Version', 'Status', 'Macro'].map(w => head.indexOf(w)), part = (l, i) => l.slice(at[i], at[i + 1]).trim();
  return lines.flatMap(l => { const id = l.match(/^\s*(\d+)\s/); if (!id) return []; const maker = part(l, 0), model = part(l, 1); return [{ id: Number(id[1]), maker, name: model.startsWith(maker) ? model : `${maker} ${model}`, status: part(l, 3) }]; })
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
}
/** From "rigctld -m ID -u": how it connects ('serial', 'network', 'usb', 'none' or 'other') and its speeds. */
export function parseCaps(text) {
  const type = text.match(/^Port type:\s*(.+?)\s*$/m)?.[1] ?? '', speed = text.match(/^Serial speed:\s*(\d+)\.\.(\d+)/m), maker = text.match(/^Mfg name:\s*(.+?)\s*$/m)?.[1] ?? '';
  const link = /RS-232/.test(type) ? 'serial' : /network/i.test(type) ? 'network' : /USB/i.test(type) ? 'usb' : /none/i.test(type) ? 'none' : 'other';
  return { link, icom: /^(Icom|Xiegu)$/i.test(maker), bauds: speed ? BAUDS.filter(b => b >= speed[1] && b <= speed[2]) : BAUDS, baud: speed ? Number(speed[2]) : null };
}
export const radios = file => run(file, ['-l']).then(parseList, e => { throw missing(e); });
export const caps = (file, id) => run(file, ['-m', String(Number(id)), '-u']).then(parseCaps, e => { throw missing(e); });

/** The serial ports Windows knows, from "reg query" and, for their names, from PowerShell's list of devices. */
export function parsePorts(reg, names = '') {
  const label = {}; for (const l of names.split(/\r?\n/)) { const m = l.match(/^\s*(.+?)\s*\((COM\d+)\)\s*$/i); if (m) label[m[2].toUpperCase()] = m[1]; }
  const all = new Set([...reg.matchAll(/REG_SZ\s+(COM\d+)/gi)].map(m => m[1].toUpperCase())); Object.keys(label).forEach(p => all.add(p));
  return [...all].sort((a, b) => a.slice(3) - b.slice(3)).map(p => ({ port: p, label: label[p] ?? '' }));
}
export async function ports() {
  if (process.platform === 'win32') {
    const [reg, names] = await Promise.all([run('reg.exe', ['query', 'HKLM\\HARDWARE\\DEVICEMAP\\SERIALCOMM']).catch(() => ''),
      run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "Get-CimInstance Win32_PnPEntity -Filter \"Name LIKE '%(COM%'\" | ForEach-Object { $_.Name }"]).catch(() => '')]);
    return parsePorts(reg, names);
  }
  if (process.platform === 'darwin') return (await readdir('/dev')).filter(f => /^cu\.(?!Bluetooth|debug|wlan)/.test(f)).map(f => ({ port: `/dev/${f}`, label: '' }));
  const ids = '/dev/serial/by-id', named = {}; for (const f of await readdir(ids).catch(() => [])) named[path.resolve(ids, await readlink(path.join(ids, f)))] = f.replace(/^usb-/, '').replaceAll('_', ' ');
  return (await readdir('/dev')).filter(f => /^tty(USB|ACM)\d+$/.test(f)).map(f => ({ port: `/dev/${f}`, label: named[`/dev/${f}`] ?? '' }));
}

const SERIAL = /^(COM\d{1,3}|\/dev\/[\w.\-/]+)$/i, ADDRESS = /^[\w.\-]+(:\d{1,5})?$/;
/** The arguments for one radio. Throws an Error that says what is wrong with the choices. */
export function command({ model, link, device, baud, ptt = 'RIG', pttDevice, civ, port }) {
  if (!Number.isInteger(model) || model < 1) throw new Error('Choose your radio');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('That port number is not valid');
  if (!PTT.includes(ptt)) throw new Error('Choose how the radio is put on transmit');
  const args = ['-m', String(model), '-T', '127.0.0.1', '-t', String(port), '-P', ptt], dev = String(device ?? '').trim();   // only programs on this computer can reach it
  if (link === 'serial') { if (!SERIAL.test(dev)) throw new Error("Choose the radio's serial port, such as COM5"); if (!BAUDS.includes(baud)) throw new Error('Choose the speed'); args.push('-r', dev, '-s', String(baud)); }
  else if (link === 'network') { if (dev) { if (!ADDRESS.test(dev)) throw new Error('Enter an address, such as 192.168.1.20 or 127.0.0.1:12345'); args.push('-r', dev); } }
  if (ptt !== 'RIG') {
    const line = String(pttDevice || (link === 'serial' ? dev : '')).trim(); if (!SERIAL.test(line)) throw new Error('Choose the serial port that puts the radio on transmit');
    args.push('-p', line); if (link === 'serial' && line === dev) args.push('-C', 'serial_handshake=None');        // the line can't do both jobs
  }
  if (civ) { if (!/^[0-9A-F]{2}$/i.test(civ)) throw new Error('The CI-V address is two characters, such as 94'); args.push('-c', String(parseInt(civ, 16))); }
  return args;
}
/** What went wrong, in words, from rigctld's own messages. */
export function explain(log, { link, device } = {}) {
  log = log.split('\n').filter(l => !/settings/.test(l)).join('\n');                                  // it also mentions a settings file of its own
  // On Windows, Hamlib checks the port first, and says what it found in words of its own.
  if (/serial_open: serial port \S+ is already open/.test(log)) return `Another program is using ${device}. Close it, or pick another port.`;
  if (/serial_open: serial port \S+ does not exist/.test(log)) return `${device} couldn't be opened. Check the cable, and that no other program is using it.`;
  if (/Permission denied|Access is denied|EACCES|busy/i.test(log)) return `Another program is using ${device}. Close it, or pick another port.`;
  if (/No such file|cannot find|ENOENT|IO error|unable to open/i.test(log) && link === 'serial') return `${device} couldn't be opened. Check the cable, and that no other program is using it.`;
  if (/refused|unreachable|resolve|No route/i.test(log)) return `Nothing answered at ${device}.`;
  if (/unknown rig|Unknown rig num/i.test(log)) return "This version of Hamlib doesn't know that radio.";
  return '';
}
