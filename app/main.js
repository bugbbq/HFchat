// Ragchew desktop app, receive only. The window's page may use the microphone (the radio's sound input)
// and its own files. It has no network access, and no way to key the radio or play sound.
import { app, BrowserWindow, Menu, ipcMain, net, protocol, session } from 'electron';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Rig } from '../rig/rig.js';

const here = path.dirname(fileURLToPath(import.meta.url)), ui = path.join(here, 'ui');
const PAGE = 'app://ragchew/index.html', ours = url => url.startsWith('app://ragchew/');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

app.commandLine.appendSwitch('disable-component-update');  // Ragchew never goes online

let win = null, rig = null;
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

function open() {
  win = new BrowserWindow({
    width: 1100, height: 760, minWidth: 640, minHeight: 480, title: 'Ragchew', backgroundColor: '#101818',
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
  app.whenReady().then(() => {
    protocol.handle('app', req => {
      const file = path.join(ui, path.normalize(decodeURIComponent(new URL(req.url).pathname)));
      return file.startsWith(ui + path.sep) ? net.fetch(pathToFileURL(file).href) : new Response('Not found', { status: 404 });
    });
    const audio = (perm, url, kinds) => perm === 'media' && ours(url) && !kinds.includes('video');
    session.defaultSession.setPermissionRequestHandler((_, perm, done, d) => done(audio(perm, d.requestingUrl ?? '', d.mediaTypes ?? [])));
    session.defaultSession.setPermissionCheckHandler((_, perm, origin, d) => audio(perm, origin.replace(/\/?$/, '/'), [d.mediaType]));
    session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_, done) => done({ cancel: true }));
    if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
    open();
  });
}
