import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { Store } from './store.js';

test('chats span bands, survive a restart, and go only when deleted', t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'ragchew-')), file = path.join(dir, 'history.db');
  t.after(() => rmSync(dir, { recursive: true }));
  let s = new Store(file);
  const msg = (id, at, call, text, more) => s.save({ id, t: at, call, text, mode: 'PSK31', hz: 1500, ...more });
  msg('a', 1, 'W4XAB', 'on forty', { band: '40m', freq: 7071000, unread: true });
  msg('b', 2, 'K7XDE', '100% copy');
  msg('c', 3, 'W4XAB', 'on twen', { band: '20m', freq: 14071000, unread: true });
  msg('c', 3, 'W4XAB', 'on twenty', { band: '20m', freq: 14071000, unread: true });   // text still arriving
  msg('d', 4, null, 'who is this', { guess: 'K7XDE' });
  s.close(); s = new Store(file);

  assert.deepEqual(s.chats().map(c => [c.call, c.text, c.count, c.unread]), [['W4XAB', 'on twenty', 2, 2], ['K7XDE', '100% copy', 1, 0]]);
  assert.deepEqual(s.bands('W4XAB').sort(), ['20m', '40m']);
  assert.equal(s.heard().length, 4);
  assert.deepEqual(s.find('FORTY'), ['W4XAB']); assert.deepEqual(s.find('k7x'), ['K7XDE']);
  assert.deepEqual(s.find('%'), ['K7XDE']); assert.deepEqual(s.find('_'), []);
  s.seen('W4XAB'); assert.equal(s.chats()[0].unread, 0);
  s.move('d', 'K7XDE'); assert.equal(s.chats()[0].call, 'K7XDE'); assert.equal(s.heard()[3].guess, null);

  s.removeChat('W4XAB');
  assert.deepEqual(s.thread('W4XAB'), []); assert.equal(s.thread('K7XDE').length, 2);
  s.close();
  assert.ok(!readFileSync(file).includes('on forty'), 'deleted text is really gone from the file');
});
test('a whole chat can join another', () => {
  const s = new Store(':memory:'), m = (id, call, t) => s.save({ id, t, call, me: false, text: id });
  m('a', 'KD0WGB', 1); m('b', 'KD0W', 2); m('c', 'KD0WGB', 3); m('d', 'W4XAB', 4); s.moveChat('KD0W', 'KD0WGB');
  assert.deepEqual(s.thread('KD0WGB').map(x => x.id), ['a', 'b', 'c']); assert.deepEqual(s.chats().map(c => c.call), ['W4XAB', 'KD0WGB']); assert.throws(() => s.moveChat('KD0WGB', '')); s.close();
});
