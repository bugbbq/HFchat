// Makes the downloadable app: node app/package.js [win32|darwin|linux] [x64|arm64]   Result goes in dist/
import { readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { packager } from '@electron/packager';
import { addHamlib } from './hamlib.js';
const [platform = 'win32', arch = 'x64'] = process.argv.slice(2);
const KEEP = [/^\/ui(\/|$)/, /^\/package\.json$/, /^\/app(\/|$)/, /^\/rig(\/|$)/, /^\/engine(\/|$)/];     // engine source goes along, as the GPL asks
const DROP = /^\/ui\/public|^\/engine\/(build(\/|$)|samples)|\.test\.js$|^\/app\/(package|hamlib)\.js$/;
const [out] = await packager({
  dir: '.', out: 'dist', overwrite: true, name: 'HFchat', platform, arch, prune: false, asar: false,
  ignore: p => p !== '' && (!KEEP.some(k => k.test(p)) || DROP.test(p)),
  extendInfo: { NSMicrophoneUsageDescription: "HFchat listens to your radio's sound to decode text." },
});
// The other languages only translate the browser engine's own menus, which HFchat does not show.
const locales = path.join(out, 'locales');
if (platform !== 'darwin') for (const f of readdirSync(locales)) if (!f.startsWith('en-US')) rmSync(path.join(locales, f));
if (platform === 'win32') await addHamlib(path.join(out, 'resources', 'hamlib'));
console.log(out);
