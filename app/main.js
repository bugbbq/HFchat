// HFchat desktop app. The window's page may use the radio's sound input and output, and its own files. It has no network
// access. It can ask to transmit, which is checked here and carried out by a separate program (rig/ptt.js) with its own time limit. This file goes online only to
// send a logged contact, check a key, or list logbooks, when the operator asks (upload.js), and to look for a new version (update.js), which can be turned off, and
// to get that version when the operator asks.
import { app, BrowserWindow, dialog, Menu, ipcMain, nativeTheme, net, protocol, safeStorage, session, shell } from 'electron';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { caps, ports, program, radios } from '../rig/hamlib.js';
import { Rig } from '../rig/rig.js';
import { txProblem } from '../rig/bands.js';
import { RadioServer } from './radio.js';
import { Store } from './store.js';
import { conditions } from './conditions.js';
import { spotter } from './spots.js';
import { RELEASES, Updater, check } from './update.js';
import { Transmitter } from './transmit.js';
import { Uploader, adifFile, cloudAddress, sendUdp } from './upload.js';

const here = path.dirname(fileURLToPath(import.meta.url)), ui = path.join(here, 'ui');
// The app was called Ragchew until 0.8. Its page keeps that inner address, which nobody sees, because the settings are stored under it.
const PAGE = 'app://ragchew/index.html', ours = url => url.startsWith('app://ragchew/');
if (!app.commandLine.hasSwitch('user-data-dir')) {
  const now = path.join(app.getPath('appData'), 'hfchat'), before = path.join(app.getPath('appData'), 'ragchew'); let use = now;
  // Bring the old folder along. If it is in use, because the old version is still open, carry on in it and try again next time.
  if (existsSync(before) && !existsSync(path.join(now, 'history.db'))) { try { if (existsSync(now)) renameSync(now, `${now}-empty-${Date.now()}`); renameSync(before, now); } catch { if (existsSync(before)) use = before; } }
  app.setPath('userData', use);
}

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

app.commandLine.appendSwitch('disable-component-update');  // no downloads in the background

let win = null, rig = null, store = null, updater = null;
const hamlib = program(process.resourcesPath), server = new RadioServer(hamlib, state => { trouble = state.why ?? ''; if (rig) tell(rig.state); }); let trouble = '', own = false;
const tx = new Transmitter(state => { if ('on' in state || state.off) rig?.meters(!!state.on); if (win && !win.isDestroyed()) win.webContents.send('tx', state); });
async function transmit({ hz, width, seconds, longest } = {}) {
  const problem = txProblem(rig?.state, Number(hz), Number(width)); if (problem) throw new Error(problem);
  await tx.key({ host: rig.host, port: rig.port }, Number(seconds), Number(longest) || undefined);
}
// With HFchat's own rigctld, say what that is doing rather than that nothing answers.
const tell = state => { if (state.status === 'connected') trouble = ''; if (own && state.status !== 'connected') state = { ...state, message: trouble || (own.model === 4 ? "Waiting for Flrig. Check that it is running and shows your radio's frequency." : state.status === 'no-radio' ? "The radio isn't answering. Check that it is on, and that the port and speed match its CAT settings." : 'Connecting to the radio') }; if (win && !win.isDestroyed()) win.webContents.send('rig', state); };

ipcMain.on('rig', (event, { host, port, radio } = {}) => {
  if (!ours(event.senderFrame?.url ?? '')) return;
  tx.stop('The radio connection was changed'); rig?.removeAllListeners(); rig?.stop(); rig = null; own = radio || false; trouble = '';
  try {
    if (radio) { host = '127.0.0.1'; port = radio.port; server.start(radio).catch(e => { trouble = e.message; if (rig) tell(rig.state); }); } else server.stop();
    rig = new Rig({ host: String(host), port, retryMs: own ? 700 : 3000 });
    rig.on('change', tell); rig.on('meters', m => { if (win && !win.isDestroyed()) win.webContents.send('meters', m); });
    rig.start();
  } catch (e) { own = false; tell({ status: 'offline', message: e.message, freq: null, band: null, mode: null, passband: null }); }
});

// Logbook keys are kept encrypted by the computer's own password store. The page can set them but never read them back.
const spots = spotter(), uploader = new Uploader(), SERVICES = ['qrz', 'wrl', 'cloudlog'], UDP = ['log4om', 'udp'], keyFile = () => path.join(app.getPath('userData'), 'keys.json');
const keys = () => { try { return JSON.parse(readFileSync(keyFile(), 'utf8')); } catch { return {}; } };
const service = s => { if (!SERVICES.includes(s)) throw new Error('Unknown logbook'); return s; };
const key = s => { const k = keys()[service(s)]; if (!k) throw new Error('No key is saved for that logbook'); try { return safeStorage.decryptString(Buffer.from(k, 'base64')); } catch { throw new Error("The saved key can't be read any more. Please enter it again."); } };
async function setKey(s, value) {
  service(s); let url = ''; if (s === 'cloudlog' && value) { url = cloudAddress(String(value.url ?? '')); value = value.key; }
  value = String(value ?? '').trim();
  if (value && (value.length > 500 || /[^\x21-\x7e]/.test(value))) throw new Error("That doesn't look like a key");
  if (value && !safeStorage.isEncryptionAvailable()) throw new Error("This computer can't store the key safely, so it wasn't saved");
  if (url && !value) throw new Error('Enter the key too');
  if (url) value = JSON.stringify({ url, key: value });
  if (value) await uploader.check(s, value);
  const all = keys(); if (value) all[s] = safeStorage.encryptString(value).toString('base64'); else delete all[s];
  writeFileSync(keyFile(), JSON.stringify(all), { mode: 0o600 });
}
async function upload(id, s, logbook) {
  const c = store.contact(id); if (!c) throw new Error('That contact is no longer in the log');
  let result = 'sent'; try { if (UDP.includes(s)) await sendUdp(logbook?.host, logbook?.port, c); else { if (s === 'wrl' && !logbook) throw new Error('Choose a World Radio League logbook first.'); await uploader.send(service(s), key(s), c, logbook && String(logbook).slice(0, 100)); } } catch (e) { result = e.message; }
  store?.uploaded(id, s, result); return result;
}
async function exportLog() {
  const list = store.contacts(), { canceled, filePath } = await dialog.showSaveDialog(win, { title: 'Export the contact log', defaultPath: 'hfchat-log.adi', filters: [{ name: 'ADIF log', extensions: ['adi'] }] });
  if (canceled) return null;
  await writeFile(filePath, adifFile(list)); return list.length;
}

// The page can ask for these and nothing else.
const ASK = {
  radios: () => radios(hamlib), caps: id => caps(hamlib, id), ports, mark: (call, m) => store.mark(call, m), chats: () => store.chats(), keep: call => store.keep(call), drop: call => store.drop(call), heard: () => store.heard(), save: m => store.save(m), move: (id, call) => store.move(id, call), moveChat: (from, to) => store.moveChat(from, to),
  thread: call => ({ messages: store.thread(call), bands: store.bands(call) }), find: words => store.find(words),
  seen: call => store.seen(call), remove: id => store.remove(id), removeChat: call => store.removeChat(call), removeUnsorted: () => store.removeUnsorted(), expiring: days => store.expiring(days), expire: days => store.expire(days),
  key: transmit, unkey: why => tx.stop(why ? String(why).slice(0, 200) : undefined), beat: () => tx.beat(), extend: seconds => tx.extend(Number(seconds)),
  tune: (freq, mode) => { if (tx.busy) throw new Error('HFchat is sending'); if (!rig) throw new Error("The radio isn't connected"); return rig.tune(freq, mode); },
  log: c => store.log(c), contacts: () => store.contacts(), removeContact: id => store.removeContact(id), upload, exportLog, setKey, logbooks: () => uploader.logbooks(key('wrl')), stations: () => uploader.stations(key('cloudlog')),
  edit: what => { if (['undo', 'redo', 'cut', 'copy', 'paste', 'selectAll'].includes(what)) win?.webContents[what](); }, zoom: z => win?.webContents.setZoomFactor(Math.max(.7, Math.min(2, Number(z) || 1))),
  fullScreen: () => win?.setFullScreen(!win.isFullScreen()), quit: () => app.quit(), version: () => app.getVersion(), conditions: () => conditions(), spots: (fresh, want, before) => spots(fresh === true, Array.isArray(want) ? want : [], before), update: () => check(app.getVersion()), canUpdate: () => updater.at.why ?? null, getUpdate: () => updater.prepare(), updateState: () => updater.state, stopUpdate: () => updater.stop(), updateResult: () => updater.result(),
  applyUpdate: async () => { if (tx.busy) throw new Error('HFchat is sending. Wait until it has finished.'); const { relaunch } = await updater.apply(process.argv.slice(1)); if (relaunch) app.relaunch(); setTimeout(() => app.quit(), 100); }, download: () => shell.openExternal(RELEASES),
  qrz: call => { if (!/^[A-Z0-9]{3,12}$/.test(call)) throw new Error('That is not a callsign'); return shell.openExternal(`https://www.qrz.com/db/${call}`); },
  keys: () => Object.fromEntries(SERVICES.map(s => [s, !!keys()[s]])),
};
ipcMain.handle('ask', (event, what, ...args) => {
  if (!ours(event.senderFrame?.url ?? '') || !Object.hasOwn(ASK, what)) throw new Error('not allowed');
  // Electron wraps thrown errors in its own wording, so pass the message as data.
  return Promise.resolve().then(() => ASK[what](...args)).then(value => ({ value }), e => ({ error: e.message }));
});

function open() {
  win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 820, minHeight: 480, title: 'HFchat', backgroundColor: nativeTheme.shouldUseDarkColors ? '#242424' : '#ffffff',
    webPreferences: { preload: path.join(here, 'preload.cjs'), sandbox: true, contextIsolation: true, backgroundThrottling: false, spellcheck: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('render-process-gone', () => tx.stop('The window stopped working'));
  win.webContents.on('did-start-navigation', e => { if (e.isMainFrame && !e.isSameDocument) tx.stop('The window was reloaded'); });
  win.on('closed', () => { win = null; tx.stop('The window was closed'); });
  win.loadURL(PAGE);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => { tx.close(); server.close(); rig?.removeAllListeners(); rig?.stop(); });
  app.on('will-quit', () => { store?.close(); store = null; });
  app.whenReady().then(() => {
    protocol.handle('app', req => {
      const file = path.join(ui, path.normalize(decodeURIComponent(new URL(req.url).pathname)));
      return file.startsWith(ui + path.sep) ? net.fetch(pathToFileURL(file).href) : new Response('Not found', { status: 404 });
    });
    const audio = (perm, url, kinds) => perm === 'media' && ours(url) && !kinds.includes('video');
    const speaker = (perm, url) => perm === 'speaker-selection' && ours(url);
    session.defaultSession.setPermissionRequestHandler((_, perm, done, d) => done(audio(perm, d.requestingUrl ?? '', d.mediaTypes ?? []) || speaker(perm, d.requestingUrl ?? '')));
    session.defaultSession.setPermissionCheckHandler((_, perm, origin, d) => audio(perm, origin.replace(/\/?$/, '/'), [d.mediaType]) || speaker(perm, origin.replace(/\/?$/, '/')));
    session.defaultSession.setSpellCheckerEnabled(false);              // it would download dictionaries
    session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_, done) => done({ cancel: true }));
    if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
    const file = path.join(app.getPath('userData'), 'history.db');
    try { store = new Store(file); } catch (e) {
      dialog.showErrorBox("HFchat couldn't open your saved chats", `Nothing has been deleted. The file is:\n${file}\n\n${e.message}`);
      return app.quit();
    }
    updater = new Updater({ mine: app.getVersion(), dir: path.join(app.getPath('userData'), 'update') });
    open();
  });
}
