import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { change, swap } from './swap.js';
import { check, fetchFile, newer, place } from './update.js';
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

test('it knows how each kind of copy can be replaced', () => {
  const at = (platform, arch, exe, ok = true) => place({ platform, arch, exe, canWrite: () => ok, has: () => true });
  assert.deepEqual(at('win32', 'x64', 'C:\\Users\\me\\HFchat\\HFchat.exe'), { kind: 'folder', root: 'C:\\Users\\me\\HFchat', file: 'windows-x64.zip' });
  assert.deepEqual(at('linux', 'x64', '/home/me/HFchat/HFchat'), { kind: 'folder', root: '/home/me/HFchat', file: 'linux-x64.tar.gz' });
  assert.equal(at('linux', 'x64', '/opt/HFchat/HFchat', false).kind, 'deb');
  assert.deepEqual(at('darwin', 'arm64', '/Applications/HFchat.app/Contents/MacOS/HFchat'), { kind: 'app', root: '/Applications/HFchat.app', file: 'mac-apple-silicon.zip' });
  assert.equal(at('darwin', 'x64', '/Applications/HFchat.app/Contents/MacOS/HFchat').file, 'mac-intel.zip');
  assert.match(at('darwin', 'arm64', '/private/var/folders/x/AppTranslocation/1/d/HFchat.app/Contents/MacOS/HFchat').why, /Applications/);
  assert.match(at('win32', 'x64', 'C:\\Program Files\\HFchat\\HFchat.exe', false).why, /may not change/);
});
const folder = () => mkdtempSync(path.join(tmpdir(), 'hfchat-update-'));
test('a download counts only if it is exactly the file in the release', async () => {
  const dir = folder(), body = Buffer.from('a new version'), digest = `sha256:${createHash('sha256').update(body).digest('hex')}`, url = 'https://github.com/bugbbq/HFchat/releases/download/v1.0.0/x.zip', to = path.join(dir, 'x');
  const a = { size: body.length, digest, browser_download_url: url }, get = b => async () => new Response(b); let part = 0;
  await fetchFile(a, to, { get: get(body), onPart: p => { part = p; } }); assert.equal(readFileSync(to, 'utf8'), 'a new version'); assert.equal(part, 1);
  await assert.rejects(fetchFile(a, to, { get: get('a bad version') }), /one piece/); await assert.rejects(fetchFile(a, to, { get: get('a new') }), /one piece/); await assert.rejects(fetchFile(a, to, { get: get('a new version, and more') }), /larger/);
  await assert.rejects(fetchFile({ ...a, digest: null }, to, { get: get(body) }), /checksum/); await assert.rejects(fetchFile({ ...a, browser_download_url: 'https://example.com/x.zip' }, to, { get: get(body) }), /address/);
  rmSync(dir, { recursive: true });
});
function install() {
  const root = folder(), next = path.join(root, '.hfchat-next'), last = path.join(root, '.hfchat-last'), put = (f, text) => { mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, text); };
  put(path.join(root, 'HFchat'), 'old'); put(path.join(root, 'resources', 'app'), 'old'); put(path.join(root, 'my notes.txt'), 'mine'); put(path.join(next, 'HFchat'), 'new'); put(path.join(next, 'resources', 'app'), 'new'); put(path.join(next, 'added'), 'new');
  return { job: { kind: 'folder', root, next, last, pid: 2 ** 30 }, read: f => { try { return readFileSync(path.join(root, f), 'utf8'); } catch { return null; } } };
}
test('the new version takes the place of the old one, and other files stay', () => {
  const { job, read } = install(); swap(job); assert.deepEqual(['HFchat', 'resources/app', 'added', 'my notes.txt'].map(read), ['new', 'new', 'new', 'mine']); rmSync(job.root, { recursive: true });
});
test('if a step fails, everything goes back as it was', async () => {
  for (let bad = 1; bad <= 5; bad++) {
    const { job, read } = install(); let n = 0; const move = (a, b) => { if (++n === bad) throw new Error('in use'); renameSync(a, b); };
    assert.throws(() => swap(job, move), /in use/); assert.deepEqual(['HFchat', 'resources/app', 'added', 'my notes.txt'].map(read), ['old', 'old', null, 'mine'], `step ${bad}`);
    assert.deepEqual(await change(job), { ok: true }); assert.equal(read('HFchat'), 'new'); rmSync(job.root, { recursive: true });       // and the next try works
  }
});
test('nothing is changed while HFchat is still open', async () => {
  const { job, read } = install(); assert.equal((await change({ ...job, pid: process.pid }, { patience: 300 })).stay, true); assert.equal(read('HFchat'), 'old'); assert.ok(existsSync(job.next)); rmSync(job.root, { recursive: true });
});
