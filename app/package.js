// Makes the downloadable app: node app/package.js [win32|darwin|linux] [x64|arm64]   Result goes in dist/
import { readdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { packager } from '@electron/packager';
import { addHamlib } from './hamlib.js';
const [platform = 'win32', arch = 'x64'] = process.argv.slice(2);
const KEEP = [/^\/ui(\/|$)/, /^\/(package\.json|LICENSE|THIRD-PARTY\.md)$/, /^\/app(\/|$)/, /^\/rig(\/|$)/, /^\/engine(\/|$)/];     // engine source goes along, as the GPL asks
const DROP = /^\/ui\/public|^\/engine\/(build(\/|$)|samples)|\.test\.js$|^\/app\/((package|hamlib|smoke|update-smoke|deb)\.js$|icon(\/|$))/;
const [out] = await packager({
  dir: '.', out: 'dist', overwrite: true, name: 'HFchat', platform, arch, prune: false, asar: false, icon: 'app/icon/icon', appBundleId: 'com.bugbbq.hfchat',
  ignore: p => p !== '' && (!KEEP.some(k => k.test(p)) || DROP.test(p)),
  extendInfo: { NSMicrophoneUsageDescription: "HFchat listens to your radio's sound to decode text." },
});
// The other languages only translate the browser engine's own menus, which HFchat does not show.
const locales = path.join(out, 'locales');
if (platform !== 'darwin') for (const f of readdirSync(locales)) if (!f.startsWith('en-US')) rmSync(path.join(locales, f));
// Chromium brings this only for WebGPU, which HFchat doesn't use, and it is a tenth of the download.
if (platform === 'win32') rmSync(path.join(out, 'dxcompiler.dll'));
await addHamlib(path.join(out, platform === 'darwin' ? 'HFchat.app/Contents/Resources' : 'resources', 'hamlib'), platform, arch);
// Macs with Apple chips run nothing unsigned. This signature names nobody, so macOS still asks before the first start.
if (platform === 'darwin' && process.platform === 'darwin') execFileSync('codesign', ['--force', '--deep', '--sign', '-', path.join(out, 'HFchat.app')], { stdio: 'inherit' });
console.log(out);
