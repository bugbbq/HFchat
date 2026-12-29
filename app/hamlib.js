// Puts Hamlib's rigctld in the packaged app (package.js). For Windows it is Hamlib's own build; for Mac and Linux it is built here from
// Hamlib's source, all in one file, which takes a minute or two the first time. Both downloads are checked against the hashes below,
// which matched on GitHub and SourceForge. Hamlib is free software: the library is LGPL-2.1 and rigctld GPL-2.0, and their licences go along.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { unzipSync } from 'fflate';

const VERSION = '4.7.2', WINDOWS = [`hamlib-w64-${VERSION}.zip`, '8553bc6c5c6032e8debf99c017e98f58fed7e07e7c25d04815dc3e8bbe3304c7'], SOURCE = [`hamlib-${VERSION}.tar.gz`, 'ae1fcf2dbc80ea0786ea8f047b09399c3f7737d1930442f61a031708ed33e88f'];
const store = path.resolve('dist', 'cache');
function download([name, hash]) {
  const file = path.join(store, name); mkdirSync(store, { recursive: true });
  const good = () => existsSync(file) && createHash('sha256').update(readFileSync(file)).digest('hex') === hash;
  if (!good()) execFileSync('curl', ['-fsSL', '--retry', '3', '-o', file, `https://github.com/Hamlib/Hamlib/releases/download/${VERSION}/${name}`]);
  if (!good()) throw new Error("The Hamlib download isn't the expected file");
  return file;
}
function build(platform, arch) {
  const from = path.join(store, `hamlib-${platform}-${arch}`), made = path.join(from, `hamlib-${VERSION}`, 'tests', 'rigctld');
  if (!existsSync(made)) {
    rmSync(from, { recursive: true, force: true }); mkdirSync(from, { recursive: true }); execFileSync('tar', ['xzf', download(SOURCE), '-C', from]);
    const cwd = path.join(from, `hamlib-${VERSION}`), mac = platform === 'darwin' ? ` -arch ${arch === 'x64' ? 'x86_64' : 'arm64'} -mmacosx-version-min=12.0` : '', run = (f, a) => execFileSync(f, a, { cwd, stdio: ['ignore', 'ignore', 'inherit'], maxBuffer: 1e8 });
    run('./configure', ['--disable-shared', '--enable-static', '--without-readline', '--without-libusb', '--without-cxx-binding', '--disable-winradio', '--without-xml-support', `CFLAGS=-O2 -w${mac}`, `LDFLAGS=${mac.trim()}`, ...(mac && arch !== process.arch ? [`--host=${arch === 'x64' ? 'x86_64' : 'aarch64'}-apple-darwin`] : [])]);
    run('make', [`-j${availableParallelism()}`]);
  }
  return made;
}
export async function addHamlib(to, platform, arch) {
  mkdirSync(to, { recursive: true });
  if (platform === 'win32') {
    const wanted = /^[^/]+\/(bin\/(rigctld\.exe|[^/]+\.dll)|(COPYING|LICENSE|AUTHORS)[^/]*)$/, files = Object.entries(unzipSync(readFileSync(download(WINDOWS)), { filter: f => wanted.test(f.name) }));
    if (!files.some(([f]) => f.endsWith('/rigctld.exe'))) throw new Error('The Hamlib download has no rigctld.exe');
    for (const [f, data] of files) writeFileSync(path.join(to, path.basename(f)), data);
  } else if (platform === process.platform) {
    const made = build(platform, arch), top = path.join(path.dirname(made), '..'), file = path.join(to, 'rigctld');
    copyFileSync(made, file); chmodSync(file, 0o755); execFileSync('strip', [file]);
    for (const f of ['COPYING', 'COPYING.LIB', 'AUTHORS', 'LICENSE']) if (existsSync(path.join(top, f))) copyFileSync(path.join(top, f), path.join(to, f));
  } else return console.warn(`Without Hamlib: that has to be built on ${platform}`);
  writeFileSync(path.join(to, 'SOURCE.txt'), `Hamlib ${VERSION}, unchanged. Source: https://github.com/Hamlib/Hamlib/releases/tag/${VERSION}\r\n`);
}
