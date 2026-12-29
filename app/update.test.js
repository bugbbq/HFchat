import assert from 'node:assert/strict';
import { test } from 'node:test';
import { check, newer } from './update.js';
const says = (body, status = 200) => async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
test('versions are compared as numbers', () => {
  assert.equal(newer('v0.14.0', '0.13.6'), true); assert.equal(newer('0.13.10', '0.13.9'), true); assert.equal(newer('1.0.0', '0.99.99'), true);
  assert.equal(newer('v0.13.6', '0.13.6'), false); assert.equal(newer('0.13.9', '0.14.0'), false); assert.equal(newer('nightly', '0.1.0'), false);
});
test('it finds a newer release, and nothing when this is the latest', async () => {
  assert.equal(await check('0.13.6', says({ tag_name: 'v0.14.0' })), '0.14.0'); assert.equal(await check('0.14.0', says({ tag_name: 'v0.14.0' })), null);
});
test('trouble is said in plain words', async () => {
  await assert.rejects(check('0.1.0', async () => { throw new TypeError('fetch failed'); }), /couldn't be reached/);
  await assert.rejects(check('0.1.0', says('no', 403)), /403/); await assert.rejects(check('0.1.0', says('<html>')), /as expected/);
});
test('nothing about the operator goes along', async () => {
  let sent; await check('0.13.6', async (url, o) => { sent = { url, ...o }; return new Response('{"tag_name":"v0.13.6"}'); });
  assert.equal(new URL(sent.url).search, ''); assert.equal(sent.body, undefined); assert.deepEqual(Object.keys(sent.headers).sort(), ['Accept', 'User-Agent']); assert.equal(sent.headers['User-Agent'], 'HFchat');
});
