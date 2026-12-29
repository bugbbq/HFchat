import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { Store } from './store.js';

test('chats span bands, survive a restart, and go only when deleted', t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'hfchat-')), file = path.join(dir, 'history.db');
  t.after(() => rmSync(dir, { recursive: true }));
  let s = new Store(file);
  const msg = (id, at, call, text, more) => s.save({ id, t: at, call, text, mode: 'PSK31', hz: 1500, ...more });
  msg('a', 1, 'W4XAB', 'on forty', { band: '40m', freq: 7071000, unread: true });
  msg('b', 2, 'K7XDE', '100% copy');
  msg('c', 3, 'W4XAB', 'on twen', { band: '20m', freq: 14071000, unread: true });
  msg('c', 3, 'W4XAB', 'on twenty', { band: '20m', freq: 14071000, unread: true });   // text still arriving
  msg('d', 4, null, 'who is this', { guess: 'K7XDE' }); assert.deepEqual(s.chats(), [], 'hearing a station does not start a chat');
  s.keep('W4XAB', 1); s.keep('K7XDE', 1);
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
  m('a', 'KD0WGB', 1); m('b', 'KD0W', 2); m('c', 'KD0WGB', 3); m('d', 'W4XAB', 4); s.keep('W4XAB', 1); s.keep('KD0WGB', 1); s.keep('KD0W', 1); s.moveChat('KD0W', 'KD0WGB');
  assert.deepEqual(s.thread('KD0WGB').map(x => x.id), ['a', 'b', 'c']); assert.deepEqual(s.chats().map(c => c.call).sort(), ['KD0WGB', 'W4XAB']); assert.throws(() => s.moveChat('KD0WGB', '')); s.close();
});
test('only the operator starts chats, and clearing the rest leaves them alone', () => {
  const s = new Store(':memory:'), m = (id, call, t) => s.save({ id, t, call, me: false, text: id }); s.keep('K7XDE', 5); m('a', 'W4XAB', 9); m('b', null, 10);
  assert.deepEqual(s.chats().map(c => [c.call, c.t, c.count]), [['K7XDE', null, 0]]); m('c', 'K7XDE', 11); s.keep('N0NEW', 20); assert.deepEqual(s.chats().map(c => c.call), ['N0NEW', 'K7XDE']);
  s.removeUnsorted(); assert.deepEqual(s.heard().map(x => x.id), ['c']); s.drop('K7XDE'); assert.equal(s.thread('K7XDE').length, 1); s.close();
});
test('a history file from before 0.8 keeps its chats and contacts', t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'hfchat-')), file = path.join(dir, 'history.db'); t.after(() => rmSync(dir, { recursive: true }));
  const d = new DatabaseSync(file); d.exec(`CREATE TABLE messages (id TEXT PRIMARY KEY, t INTEGER NOT NULL, call TEXT, me INTEGER NOT NULL DEFAULT 0, text TEXT NOT NULL, guess TEXT, unread INTEGER NOT NULL DEFAULT 0, freq INTEGER, band TEXT, mode TEXT, hz REAL) STRICT;
    CREATE TABLE contacts (id INTEGER PRIMARY KEY, call TEXT NOT NULL, t_on INTEGER NOT NULL, t_off INTEGER NOT NULL, freq INTEGER, band TEXT, mode TEXT NOT NULL, rst_sent TEXT, rst_rcvd TEXT, name TEXT, qth TEXT, grid TEXT, notes TEXT, my_call TEXT NOT NULL, my_grid TEXT, qrz TEXT, wrl TEXT) STRICT;
    INSERT INTO messages (id, t, call, text) VALUES ('a', 1, 'KD0WGB', 'hi'); INSERT INTO contacts (call, t_on, t_off, mode, my_call, wrl) VALUES ('KD0WGB', 1, 2, 'PSK31', 'N0CALL', 'sent')`); d.close();
  let s = new Store(file); assert.deepEqual(s.chats().map(c => c.call), ['KD0WGB']); s.uploaded(1, 'cloudlog', 'sent'); s.uploaded(1, 'mode', 'x'); const c = s.contacts()[0]; assert.deepEqual([c.wrl, c.cloudlog, c.log4om, c.mode], ['sent', 'sent', null, 'PSK31']);
  s.drop('KD0WGB'); s.close(); s = new Store(file); assert.deepEqual(s.chats(), [], 'not brought back at the next start'); s.close();
});

test('doubtful letters are saved with a message, also in a file from before they were', t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'hfchat-')), file = path.join(dir, 'history.db'); t.after(() => rmSync(dir, { recursive: true }));
  const old = new DatabaseSync(file); old.exec("CREATE TABLE messages (id TEXT PRIMARY KEY, t INTEGER NOT NULL, call TEXT, me INTEGER NOT NULL DEFAULT 0, text TEXT NOT NULL, guess TEXT, unread INTEGER NOT NULL DEFAULT 0, freq INTEGER, band TEXT, mode TEXT, hz REAL) STRICT; INSERT INTO messages (id, t, call, text) VALUES ('a', 1, 'W4XAB', 'before')"); old.close();
  const s = new Store(file); s.save({ id: 'b', t: 2, call: 'W4XAB', text: 'hel', doubt: '..?' }); s.save({ id: 'b', t: 2, call: 'W4XAB', text: 'hello', doubt: '..?..' });
  assert.deepEqual(s.thread('W4XAB').map(m => [m.text, m.doubt]), [['before', null], ['hello', '..?..']]); s.close();
});
test('emoji, favorites and signal strength are kept, also in a file from before they were', t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'hfchat-')), file = path.join(dir, 'history.db'); t.after(() => rmSync(dir, { recursive: true }));
  const old = new DatabaseSync(file); old.exec("CREATE TABLE chats (call TEXT PRIMARY KEY, t INTEGER NOT NULL) STRICT; INSERT INTO chats VALUES ('W4XAB', 1), ('K7XDE', 2), ('N0CALL', 3)"); old.close();
  let s = new Store(file); s.mark('W4XAB', { emoji: '📻' }); s.mark('W4XAB', { fav: true }); s.mark('nobody', { fav: true }); s.save({ id: 'a', t: 5, call: 'K7XDE', text: 'hi', mode: 'PSK31', hz: 1500, snr: -7.6 });
  s.close(); s = new Store(file); assert.deepEqual(s.chats().map(c => [c.call, c.emoji, c.fav]), [['W4XAB', '📻', 1], ['K7XDE', null, 0], ['N0CALL', null, 0]]); assert.equal(s.thread('K7XDE')[0].snr, -8);
  s.moveChat('W4XAB', 'K7XDE'); const k = s.chats().find(c => c.call === 'K7XDE'); assert.deepEqual([k.emoji, k.fav], ['📻', 1]); s.mark('K7XDE', { emoji: null }); assert.equal(s.chats().find(c => c.call === 'K7XDE').emoji, null); s.close();
});
test('a CQ, or a message for someone else, leaves the chat list alone', t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'hfchat-')), file = path.join(dir, 'history.db'); t.after(() => rmSync(dir, { recursive: true }));
  let s = new Store(file); const m = (id, call, t, text, more) => s.save({ id, t, call, text, ...more }); s.keep('W4XAB', 1); s.keep('K7XDE', 2);
  m('a', 'W4XAB', 3, 'hi there', { unread: true }); m('b', 'K7XDE', 4, 'hello', { unread: true }); m('c', 'W4XAB', 5, 'CQ CQ de W4XAB', { aside: true });
  const list = () => s.chats().map(c => [c.call, c.text, c.t, c.unread]), want = [['K7XDE', 'hello', 4, 1], ['W4XAB', 'hi there', 3, 1]];
  assert.deepEqual(list(), want); assert.equal(s.thread('W4XAB').length, 2, 'still in the chat itself');
  // One saved by an earlier version, when every message counted.
  s.db.exec("UPDATE messages SET aside = 0, unread = 1 WHERE id = 'c'; PRAGMA user_version = 1"); s.close(); s = new Store(file); assert.deepEqual(list(), want); s.close();
});
test('old messages go when asked, but never the log or a favorite', () => {
  const s = new Store(':memory:'), now = Date.UTC(2026, 11, 29), day = 86400000, m = (id, call, days) => s.save({ id, t: now - days * day, call, me: false, text: 'hello', mode: 'PSK31' });
  m('a', 'W4XAB', 40); m('b', 'W4XAB', 2); m('c', 'K7XDE', 40); m('d', 'K1ABC', 40); m('e', null, 8);
  for (const c of ['W4XAB', 'K7XDE', 'K1ABC']) s.keep(c, now - 40 * day); s.keep('N0NEW', now); s.mark('K1ABC', { fav: true });
  s.log({ call: 'K7XDE', t_on: now - 40 * day, t_off: now - 40 * day, mode: 'PSK31', my_call: 'N0CALL' });
  assert.equal(s.expiring(30, now), 3); assert.equal(s.expire(30, now), 4); assert.equal(s.expiring(30, now), 0);
  assert.deepEqual(s.chats().map(c => c.call).sort(), ['K1ABC', 'N0NEW', 'W4XAB']); assert.equal(s.thread('W4XAB').length, 1); assert.equal(s.contacts().length, 1);
  for (const bad of [0, -1, 1.5, NaN, null, '7']) assert.throws(() => s.expire(bad, now)); assert.equal(s.thread('W4XAB').length, 1); s.close();
});
