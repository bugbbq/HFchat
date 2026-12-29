// Fetches Hamlib's own Windows build for the packaged app (package.js). Checked against the hash below, which matched on both
// GitHub and SourceForge. Hamlib is free software: the library is LGPL-2.1 and rigctld GPL-2.0, and their licences go along.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { unzipSync } from 'fflate';

const VERSION = '4.7.2', HASH = '8553bc6c5c6032e8debf99c017e98f58fed7e07e7c25d04815dc3e8bbe3304c7', NAME = `hamlib-w64-${VERSION}`;
export async function addHamlib(to) {
  const store = path.resolve('dist', 'cache'), zip = path.join(store, `${NAME}.zip`); mkdirSync(store, { recursive: true });
  const good = () => existsSync(zip) && createHash('sha256').update(readFileSync(zip)).digest('hex') === HASH;
  if (!good()) execFileSync('curl', ['-fsSL', '-o', zip, `https://github.com/Hamlib/Hamlib/releases/download/${VERSION}/${NAME}.zip`]);
  if (!good()) throw new Error("The Hamlib download isn't the expected file");
  const wanted = /^[^/]+\/(bin\/(rigctld\.exe|[^/]+\.dll)|(COPYING|LICENSE|AUTHORS)[^/]*)$/, files = Object.entries(unzipSync(readFileSync(zip), { filter: f => wanted.test(f.name) }));
  if (!files.some(([f]) => f.endsWith('/rigctld.exe'))) throw new Error('The Hamlib download has no rigctld.exe');
  mkdirSync(to, { recursive: true }); for (const [f, data] of files) writeFileSync(path.join(to, path.basename(f)), data);
  writeFileSync(path.join(to, 'SOURCE.txt'), `Hamlib ${VERSION}, unchanged. Source: https://github.com/Hamlib/Hamlib/releases/tag/${VERSION}\r\n`);
}
