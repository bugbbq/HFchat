// The transmit switch must always let go. A stand-in rigctld that remembers whether the radio is transmitting.
import assert from 'node:assert/strict';
import { fork, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import net from 'node:net';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Transmitter } from '../app/transmit.js';
import { txProblem } from './bands.js';
import { Ptt } from './ptt.js';
const FILE = process.env.HFCHAT_RIGCTLD || 'rigctld';

const sleep = ms => new Promise(r => setTimeout(r, ms)), until = async (f, ms = 6000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error('took too long'); await sleep(5); } };
async function radio(t, { vfo = 0 } = {}) {
  const r = { on: false, heard: [], down: false, mute: false, refuse: 0, socks: new Set(), port: 0 };
  const server = net.createServer(s => {
    if (r.down) return s.destroy(); r.socks.add(s); s.on('error', () => {});
    s.on('data', d => { for (const l of String(d).trim().split('\n')) {
      r.heard.push(l); if (r.mute) continue;
      if (l.includes('chk_vfo')) s.write(`ChkVFO: ${vfo}\n`);
      else if (r.none && /^\+t/i.test(l)) { s.write(l[1] === 'T' ? 'set_ptt: 1\nRPRT -1\n' : r.asked ? 'get_ptt:\nPTT: 0\nRPRT 0\n' : 'get_ptt:\nRPRT -11\n'); r.asked = true; }
      else if (l.startsWith('+T')) { if (l.endsWith('0') && r.refuse-- > 0) { s.write('set_ptt:\nRPRT -5\n'); continue; } r.on = l.endsWith('1'); if (r.on && r.lost) { r.mute = true; setTimeout(() => { r.mute = false; }, 500); continue; } s.write('set_ptt:\nRPRT 0\n'); }
      else if (l.startsWith('+t')) s.write(`get_ptt:\nPTT: ${+r.on}\nRPRT 0\n`);
    } });
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening'); r.port = server.address().port;
  t.after(() => { r.socks.forEach(s => s.destroy()); server.close(); });
  r.cut = () => { r.down = true; r.socks.forEach(s => s.destroy()); r.socks.clear(); };
  return r;
}
const make = (t, r, more) => { const said = [], p = new Ptt({ host: '127.0.0.1', port: r.port, report: m => said.push(m), beatMs: 400, retryMs: 20, timeoutMs: 200, watchMs: 40, ...more }); p.said = said; const beat = setInterval(() => p.beating !== false && p.beat(), 50); t.after(() => clearInterval(beat)); return p; };

test('keys, then releases on request', async t => {
  for (const vfo of [0, 1]) { const r = await radio(t, { vfo }), p = make(t, r); await p.key(5); assert.ok(r.on); await p.release('Stopped'); assert.equal(r.on, false); assert.equal(p.held, false);
    assert.deepEqual(p.said, [{ on: true }, { on: false, why: 'Stopped' }, { off: true }]); assert.ok(r.heard.includes(vfo ? '+T currVFO 1' : '+T 1')); }
});
test('a message can grow, but not past the longest allowed at the start', async t => {
  const r = await radio(t), p = make(t, r), t0 = Date.now(); await p.key(.4, .9); p.extend(.7); await sleep(550); assert.equal(p.held, true, 'the longer time counts');
  p.extend(60); await until(() => !p.held); const took = Date.now() - t0; assert.ok(took > 800 && took < 1500, `${took} ms`); assert.match(p.said[1].why, /time limit/);
  const q = make(t, r); await q.key(.4); q.extend(60); const t1 = Date.now(); await until(() => !q.held); assert.ok(Date.now() - t1 < 1000); q.extend(5); assert.equal(q.held, false); assert.equal(r.on, false);
});
test('releases when the time is up', async t => { const r = await radio(t), p = make(t, r); await p.key(.3); await until(() => !p.held); assert.equal(r.on, false); assert.match(p.said[1].why, /time limit/); });
test('releases when HFchat freezes', async t => { const r = await radio(t), p = make(t, r); await p.key(60); p.beating = false; await until(() => !p.held); assert.equal(r.on, false); assert.match(p.said[1].why, /responding/); });
test('releases after losing the connection, once it is back', async t => {
  const r = await radio(t), p = make(t, r); await p.key(60); r.cut(); await until(() => p.said.some(m => m.stuck)); assert.match(p.said[1].why, /lost/); assert.ok(r.on && p.held); r.down = false; await until(() => !p.held); assert.equal(r.on, false);
});
test('keeps trying when the radio refuses to stop', async t => { const r = await radio(t), p = make(t, r); await p.key(60); r.refuse = 4; await p.release('Stopped'); assert.equal(r.on, false); assert.ok(p.said.some(m => m.stuck)); });
test('releases if the reply to "transmit" never comes', async t => {
  const r = await radio(t), p = make(t, r); r.lost = true;
  await assert.rejects(p.key(60), /didn't/); assert.equal(p.held, false); assert.equal(r.on, false); assert.ok(r.heard.includes('+T 1'));
});
test('stop pressed while it is still starting', async t => { const r = await radio(t), p = make(t, r), s = p.key(60); p.release('Stopped'); await assert.rejects(s, /Stopped/); await sleep(100); assert.equal(r.on, false); assert.equal(p.held, false); });
test('leaves a radio alone that another app has on transmit', async t => { const r = await radio(t), p = make(t, r); r.on = true; await assert.rejects(p.key(5), /already transmitting/); assert.ok(r.on); assert.ok(!r.heard.some(l => l.startsWith('+T'))); });
test('notices the radio going back to receive by itself', async t => { const r = await radio(t), p = make(t, r); await p.key(60); r.on = false; await until(() => !p.held); assert.match(p.said[1].why, /by itself/); });
test('no radio, nothing sent', async t => { const r = await radio(t), p = make(t, r); r.cut(); await assert.rejects(p.key(5), /didn't answer/); assert.equal(p.held, false); });

test('the separate program: releases when HFchat is killed outright', async t => {
  const r = await radio(t), code = `import { Transmitter } from ${JSON.stringify(new URL('../app/transmit.js', import.meta.url).href)}; const x = new Transmitter(() => {}); await x.key({ host: '127.0.0.1', port: ${r.port} }, 60); setInterval(() => x.beat(), 200); console.log('keyed');`;
  const app = spawn(process.execPath, ['--input-type=module', '-e', code]); await once(app.stdout, 'data'); await sleep(300); assert.ok(r.on);
  app.kill('SIGKILL'); await until(() => !r.on, 2500); await sleep(600);
});
test('the separate program: if it is killed itself, another one releases the radio', async t => {
  const r = await radio(t), said = [], x = new Transmitter(m => said.push(m)), beat = setInterval(() => x.beat(), 200); t.after(() => { clearInterval(beat); x.close(); });
  await x.key({ host: '127.0.0.1', port: r.port }, 60); assert.ok(r.on); process.kill(x.pid, 'SIGKILL'); await until(() => !r.on); await until(() => !x.busy); assert.match(said.find(m => m.on === false).why, /unexpectedly/);
  await x.key({ host: '127.0.0.1', port: r.port }, 60); x.stop(); await until(() => !x.busy); assert.equal(r.on, false);           // and works again
  r.on = true; await assert.rejects(x.key({ host: '127.0.0.1', port: r.port }, 60), /already/); assert.equal(x.busy, false);
});
test('real rigctld', { skip: spawnSync(FILE, ['--version']).error && 'Hamlib not installed' }, async t => {
  for (const extra of [[], ['--vfo']]) {
    const port = 45420 + extra.length, d = spawn(FILE, ['-m', '1', '-P', 'RIG', '-T', '127.0.0.1', '-t', port, ...extra], { stdio: 'ignore' }); t.after(() => d.kill('SIGKILL'));
    const answers = () => new Promise(done => { const s = net.connect(port, '127.0.0.1', () => { s.destroy(); done(true); }).on('error', () => done(false)); }); for (let i = 0; i < 100 && !await answers(); i++) await sleep(100);
    const p = make(t, { port }, { timeoutMs: 2000 }), ask = async () => { const s = net.connect(port, '127.0.0.1'); s.write(`+t${extra.length ? ' currVFO' : ''}\n`); const [d] = await once(s, 'data'); s.destroy(); return /PTT: 1/.test(d); };
    await p.key(10); assert.equal(await ask(), true); await p.release('Stopped'); assert.equal(await ask(), false);
  }
});
test('a radio without push-to-talk: says so and carries on', async t => {
  const r = await radio(t); r.none = true;                                  // the replies are those of Hamlib 4.5.5
  const p = make(t, r); await assert.rejects(p.key(10), /refused to put the radio on transmit/); assert.equal(p.held, false);
});
test('when sending is allowed', () => {
  const ok = { status: 'connected', mode: 'PKTUSB', freq: 14070000 }; assert.equal(txProblem(ok, 1500, 31), '');
  assert.match(txProblem({ status: 'offline' }, 1500, 31), /isn't connected/); assert.match(txProblem({ ...ok, mode: 'PKTLSB' }, 1500, 31), /PKTLSB/); assert.match(txProblem({ ...ok, freq: 14349000 }, 1500, 31), /outside/); assert.match(txProblem(ok, 2900, 31), /2800/); assert.match(txProblem({ ...ok, freq: 9e6 }, 1500, 31), /outside/);
});
