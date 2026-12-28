// Makes the downloadable app: node app/package.js [win32|darwin|linux] [x64|arm64]   Result goes in dist/
import { packager } from '@electron/packager';
const [platform = 'win32', arch = 'x64'] = process.argv.slice(2);
const KEEP = [/^\/package\.json$/, /^\/app(\/|$)/, /^\/rig(\/|$)/, /^\/engine(\/|$)/];     // engine source goes along, as the GPL asks
const DROP = /^\/engine\/(build(\/|$)|samples)|\.test\.js$|^\/app\/package\.js$/;
const [out] = await packager({
  dir: '.', out: 'dist', overwrite: true, name: 'Ragchew', platform, arch, prune: false, asar: false,
  ignore: p => p !== '' && (!KEEP.some(k => k.test(p)) || DROP.test(p)),
  extendInfo: { NSMicrophoneUsageDescription: "Ragchew listens to your radio's sound to decode text." },
});
console.log(out);
