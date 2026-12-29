import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { MODES, modeName } from './modes.js';
test('every mode the scanner can name is one the app knows', () => {
  for (const file of ['rsid.h', 'scan.h']) {
    const names = [...readFileSync(new URL(`../../engine/${file}`, import.meta.url), 'utf8').matchAll(/"((?:Q?PSK\d|RTTY-|MT63-|Olivia-|Contestia-|MFSK-|THOR-|DominoEX-)[^"]*)"/g)].map(m => m[1]).filter(n => /\d/.test(n) && !/-\d*\/$/.test(n));
    assert.ok(names.length > 20); for (const n of names) assert.ok(MODES[modeName(n)], `${n} in ${file}`);
  }
});
