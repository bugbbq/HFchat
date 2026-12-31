import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { MODES, engineName } from './modes.js';
import { announces, follows, hasRsid } from './rsid.js';

test('the modes with an RSID are those the engine has a number for', () => {
  const known = [...readFileSync(new URL('../../engine/rsid.h', import.meta.url), 'utf8').matchAll(/\{\d+, "([^"]+)"\}/g)].map(m => m[1]);
  for (const m of Object.keys(MODES)) assert.equal(hasRsid(m), known.includes(engineName(m)), m);
});
test('sends one only when asked to', () => {
  assert.equal(announces('off', 'THOR 11', 'CQ CQ'), false); assert.equal(announces('cq', 'THOR 11', 'CQ CQ de W4XAB'), true); assert.equal(announces('cq', 'THOR 11', 'W4XAB de K7XDE, heard your CQ'), false);
  assert.equal(announces('always', 'THOR 11', 'hello'), true); for (const m of ['JTTY', 'PSK31', 'RTTY 45', 'FSQ 3']) assert.equal(announces('always', m, 'CQ'), false);
});
test('follows one only while listening', () => {
  const at = { mode: 'PSK31', hz: 1500, listening: true, partner: null, draft: '' }, s = { mode: 'Olivia 8/250', hz: 1600 };
  assert.equal(follows('near', s, at), true); assert.equal(follows('any', { ...s, hz: 700 }, at), true); assert.equal(follows('near', { ...s, hz: 700 }, at), false); assert.equal(follows('near', { mode: 'PSK31', hz: 1501 }, at), false);
  for (const c of ['name', 'off']) assert.equal(follows(c, s, at), false); for (const no of [{ listening: false }, { partner: 'W4XAB' }, { draft: 'hello' }]) assert.equal(follows('any', s, { ...at, ...no }), false);
});
