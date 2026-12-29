// Makes the Linux installer from the packaged app: node app/deb.js   It needs dpkg-deb. Result goes in dist/
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const { version } = JSON.parse(readFileSync('package.json', 'utf8')), root = path.resolve('dist', 'deb'), put = (f, text, mode = 0o644) => { const to = path.join(root, f); mkdirSync(path.dirname(to), { recursive: true, mode: 0o755 }); writeFileSync(to, text, { mode }); };
rmSync(root, { recursive: true, force: true }); mkdirSync(path.join(root, 'opt'), { recursive: true });
cpSync('dist/HFchat-linux-x64', path.join(root, 'opt', 'HFchat'), { recursive: true, verbatimSymlinks: true });
chmodSync(path.join(root, 'opt', 'HFchat', 'chrome-sandbox'), 0o4755);                       // Chromium's own sandbox needs this where Ubuntu blocks the other kind
put('usr/bin/hfchat', '#!/bin/sh\nexec /opt/HFchat/HFchat "$@"\n', 0o755);
put('usr/share/applications/hfchat.desktop', '[Desktop Entry]\nType=Application\nName=HFchat\nComment=Casual chat for amateur radio digital modes\nExec=/opt/HFchat/HFchat %U\nIcon=hfchat\nCategories=Network;HamRadio;\nStartupWMClass=HFchat\n');
put('usr/share/icons/hicolor/512x512/apps/hfchat.png', readFileSync('app/icon/icon.png'));
put('DEBIAN/control', `Package: hfchat\nVersion: ${version}\nArchitecture: amd64\nSection: hamradio\nPriority: optional\nMaintainer: HFchat <hfchat@localhost>\nDepends: libasound2 | libasound2t64, libgtk-3-0 | libgtk-3-0t64, libnss3, libgbm1, libxss1 | libxss1t64, libsecret-1-0\nDescription: Casual chat for amateur radio digital modes\n Keyboard-to-keyboard modes in a messaging window, with radio control by Hamlib.\n`);
const file = path.resolve('dist', `HFchat-${version}-linux-x64.deb`); execFileSync('dpkg-deb', ['--root-owner-group', '-Zxz', '--build', root, file], { stdio: 'inherit' }); rmSync(root, { recursive: true, force: true });
