// Ragchew desktop app, receive only. The window's page may use the microphone (the radio's sound input)
// and its own files. It has no network access, and no way to key the radio or play sound. This file goes online only to
// send a logged contact to QRZ or World Radio League, check a key, or list logbooks, when the operator asks (upload.js).
import { app, BrowserWindow, dialog, Menu, ipcMain, nativeTheme, net, protocol, safeStorage, session } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Rig } from '../rig/rig.js';
import { Store } from './store.js';
import { Uploader, adifFile } from './upload.js';

const here = path.dirname(fileURLToPath(import.meta.url)), ui = path.join(here, 'ui');
const PAGE = 'app://ragchew/index.html', ours = url => url.startsWith('app://ragchew/');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

app.commandLine.appendSwitch('disable-component-update');  // no downloads in the background

let win = null, rig = null, store = null;
const tell = state => { if (win && !win.isDestroyed()) win.webContents.send('rig', state); };

ipcMain.on('rig', (event, { host, port } = {}) => {
  if (!ours(event.senderFrame?.url ?? '')) return;
  rig?.removeAllListeners(); rig?.stop(); rig = null;
  try {
    rig = new Rig({ host: String(host), port });
    rig.on('change', tell);
    rig.start();
  } catch (e) { tell({ status: 'offline', message: e.message, freq: null, band: null, mode: null, passband: null }); }
});

// Logbook keys are kept encrypted by the computer's own password store. The page can set them but never read them back.
const uploader = new Uploader(), SERVICES = ['qrz', 'wrl'], keyFile = () => path.join(app.getPath('userData'), 'keys.json');
const keys = () => { try { return JSON.parse(readFileSync(keyFile(), 'utf8')); } catch { return {}; } };
const service = s => { if (!SERVICES.includes(s)) throw new Error('Unknown logbook'); return s; };
const key = s => { const k = keys()[service(s)]; if (!k) throw new Error('No key is saved for that logbook'); try { return safeStorage.decryptString(Buffer.from(k, 'base64')); } catch { throw new Error("The saved key can't be read any more. Please enter it again."); } };
async function setKey(s, value) {
  service(s); value = String(value ?? '').trim();
  if (value && (value.length > 500 || /[^\x21-\x7e]/.test(value))) throw new Error("That doesn't look like a key");
  if (value && !safeStorage.isEncryptionAvailable()) throw new Error("This computer can't store the key safely, so it wasn't saved");
  if (value) await uploader.check(s, value);
  const all = keys(); if (value) all[s] = safeStorage.encryptString(value).toString('base64'); else delete all[s];
  writeFileSync(keyFile(), JSON.stringify(all), { mode: 0o600 });
}
async function upload(id, s, logbook) {
  const c = store.contact(id); if (!c) throw new Error('That contact is no longer in the log');
  let result = 'sent'; try { if (s === 'wrl' && !logbook) throw new Error('Choose a World Radio League logbook first.'); await uploader.send(service(s), key(s), c, logbook && String(logbook).slice(0, 100)); } catch (e) { result = e.message; }
  store?.uploaded(id, s, result); return result;
}
async function exportLog() {
  const list = store.contacts(), { canceled, filePath } = await dialog.showSaveDialog(win, { title: 'Export the contact log', defaultPath: 'ragchew-log.adi', filters: [{ name: 'ADIF log', extensions: ['adi'] }] });
  if (canceled) return null;
  await writeFile(filePath, adifFile(list)); return list.length;
}

// The page can ask for these and nothing else.
const ASK = {
  chats: () => store.chats(), heard: () => store.heard(), save: m => store.save(m), move: (id, call) => store.move(id, call),
  thread: call => ({ messages: store.thread(call), bands: store.bands(call) }), find: words => store.find(words),
  seen: call => store.seen(call), remove: id => store.remove(id), removeChat: call => store.removeChat(call), removeUnsorted: () => store.removeUnsorted(),
  tune: (freq, mode) => { if (!rig) throw new Error("The radio isn't connected"); return rig.tune(freq, mode); },
  log: c => store.log(c), contacts: () => store.contacts(), removeContact: id => store.removeContact(id), upload, exportLog, setKey, logbooks: () => uploader.logbooks(key('wrl')),
  keys: () => Object.fromEntries(SERVICES.map(s => [s, !!keys()[s]])),
};
ipcMain.handle('ask', (event, what, ...args) => {
  if (!ours(event.senderFrame?.url ?? '') || !Object.hasOwn(ASK, what)) throw new Error('not allowed');
  // Electron wraps thrown errors in its own wording, so pass the message as data.
  return Promise.resolve().then(() => ASK[what](...args)).then(value => ({ value }), e => ({ error: e.message }));
});

function open() {
  win = new BrowserWindow({
    width: 1240, height: 840, minWidth: 760, minHeight: 480, title: 'Ragchew', backgroundColor: nativeTheme.shouldUseDarkColors ? '#242424' : '#ffffff',
    webPreferences: { preload: path.join(here, 'preload.cjs'), sandbox: true, contextIsolation: true, backgroundThrottling: false, spellcheck: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.on('closed', () => { win = null; });
  win.loadURL(PAGE);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => { rig?.removeAllListeners(); rig?.stop(); });
  app.on('will-quit', () => { store?.close(); store = null; });
  app.whenReady().then(() => {
    protocol.handle('app', req => {
      const file = path.join(ui, path.normalize(decodeURIComponent(new URL(req.url).pathname)));
      return file.startsWith(ui + path.sep) ? net.fetch(pathToFileURL(file).href) : new Response('Not found', { status: 404 });
    });
    const audio = (perm, url, kinds) => perm === 'media' && ours(url) && !kinds.includes('video');
    session.defaultSession.setPermissionRequestHandler((_, perm, done, d) => done(audio(perm, d.requestingUrl ?? '', d.mediaTypes ?? [])));
    session.defaultSession.setPermissionCheckHandler((_, perm, origin, d) => audio(perm, origin.replace(/\/?$/, '/'), [d.mediaType]));
    session.defaultSession.setSpellCheckerEnabled(false);              // it would download dictionaries
    session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_, done) => done({ cancel: true }));
    if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
    const file = path.join(app.getPath('userData'), 'history.db');
    try { store = new Store(file); } catch (e) {
      dialog.showErrorBox("Ragchew couldn't open your saved chats", `Nothing has been deleted. The file is:\n${file}\n\n${e.message}`);
      return app.quit();
    }
    open();
  });
}
