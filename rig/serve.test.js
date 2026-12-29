// HFchat's own rigctld. Tests marked "real rigctld" are skipped if Hamlib is not installed; HFCHAT_RIGCTLD can name one to use.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import net from 'node:net';
import { test } from 'node:test';
import { caps, command, explain, parseCaps, parseList, parsePorts, radios } from './hamlib.js';
import { Server } from './serve.js';

const FILE = process.env.HFCHAT_RIGCTLD || 'rigctld', have = spawnSync(FILE, ['--version']).status === 0, real = { skip: !have && 'Hamlib is not installed' };
const sleep = ms => new Promise(r => setTimeout(r, ms)), free = () => new Promise(done => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });
/** Asks rigctld whether the radio transmits, over and over, until it is gone. */
function watch(port) {
  const seen = []; let gone; const end = new Promise(done => { gone = done; }), s = net.connect({ host: '127.0.0.1', port }); s.on('error', () => {}); s.on('close', () => { clearInterval(timer); gone(); });
  const timer = setInterval(() => s.write('+t\n'), 20); s.on('data', d => { for (const m of String(d).matchAll(/PTT: (\d)/g)) seen.push(Number(m[1])); }); return { seen, end, ask: q => s.write(`${q}\n`) };
}
const until = async (f, ms = 12000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error('took too long'); await sleep(20); } };

test('reads the list of radios', () => {
  const l = parseList(['noise', ' Rig #  Mfg                    Model                   Version         Status      Macro\r', '  1042  Yaesu                  FTDX-10                 20241118.9      Stable      RIG_MODEL_FTDX10\r', '     4  FLRig                  FLRig                   20260130.0      Stable      RIG_MODEL_FLRIG\r', '  2048  FlexRadio/Apache       PowerSDR                20231107.0      Beta        RIG_MODEL_POWERSDR\r'].join('\n'));
  assert.deepEqual(l, [{ id: 2048, maker: 'FlexRadio/Apache', name: 'FlexRadio/Apache PowerSDR', status: 'Beta' }, { id: 4, maker: 'FLRig', name: 'FLRig', status: 'Stable' }, { id: 1042, maker: 'Yaesu', name: 'Yaesu FTDX-10', status: 'Stable' }]); assert.deepEqual(parseList(''), []);
});
test('reads what a radio needs', () => {
  assert.deepEqual(parseCaps('Mfg name:\tYaesu\r\nPort type:\tRS-232\r\nSerial speed: 4800..38400 baud, 8N2, ctrl=CTS/RTS\r\n'), { link: 'serial', icom: false, bauds: [4800, 9600, 19200, 38400], baud: 38400 });
  assert.equal(parseCaps('Port type:\tNetwork link\n').link, 'network'); assert.equal(parseCaps('Mfg name:\tIcom\nPort type:\tRS-232\n').icom, true);
});
test('names the serial ports', () => {
  const reg = '\r\nHKEY_LOCAL_MACHINE\\HARDWARE\\DEVICEMAP\\SERIALCOMM\r\n    \\Device\\Silabser0    REG_SZ    COM10\r\n    \\Device\\Silabser1    REG_SZ    COM5\r\n';
  assert.deepEqual(parsePorts(reg, 'Silicon Labs Dual CP2105 USB to UART Bridge: Enhanced COM Port (COM5)\r\n'), [{ port: 'COM5', label: 'Silicon Labs Dual CP2105 USB to UART Bridge: Enhanced COM Port' }, { port: 'COM10', label: '' }]); assert.deepEqual(parsePorts(''), []);
});
test('makes the command, and refuses anything odd', () => {
  const ft = { model: 1042, link: 'serial', device: 'COM5', baud: 38400, port: 4532 };
  assert.deepEqual(command(ft), ['-m', '1042', '-T', '127.0.0.1', '-t', '4532', '-P', 'RIG', '-r', 'COM5', '-s', '38400']);
  assert.deepEqual(command({ ...ft, ptt: 'RTS' }).slice(-4), ['-p', 'COM5', '-C', 'serial_handshake=None']); assert.deepEqual(command({ ...ft, ptt: 'DTR', pttDevice: 'COM6' }).slice(-2), ['-p', 'COM6']);
  assert.deepEqual(command({ ...ft, civ: '94' }).slice(-2), ['-c', '148']); assert.deepEqual(command({ model: 4, link: 'network', device: '127.0.0.1:12345', port: 4532 }).slice(-2), ['-r', '127.0.0.1:12345']);
  for (const bad of [{ model: 0 }, { model: '1' }, { device: '' }, { device: '-C x' }, { device: 'COM5 --help' }, { baud: 5 }, { ptt: 'x' }, { port: 0 }, { civ: 'zz' }]) assert.throws(() => command({ ...ft, ...bad }), Error, JSON.stringify(bad));
  assert.equal(explain('/root/.config/hamlib_settings: No such file or directory', ft), ''); assert.equal(explain('', {}), '');
  assert.match(explain('rig_open: error = IO error', ft), /COM5 couldn't be opened/);
});
test('real rigctld: lists radios and what they need', real, async () => { const l = await radios(FILE); assert.ok(l.length > 200); assert.ok(l.some(r => r.id === 1042 && /FTDX-10/.test(r.name))); assert.equal((await caps(FILE, 1042)).link, 'serial'); });
test('real rigctld: runs, starts again if it stops, and releases the radio before it ends', real, async () => {
  const port = await free(), said = [], s = new Server({ file: FILE, args: command({ model: 1, link: 'none', port }), port, report: m => said.push(m), retryMs: 200 }); s.start(); await until(() => said.length); await sleep(700);
  const w = watch(port); await until(() => w.seen.length); w.ask('+T 1'); await until(() => w.seen.at(-1) === 1); await s.close(); await w.end; assert.equal(w.seen.at(-1), 0, 'on receive before rigctld ended');
});
test('real rigctld: says so when the port is taken, or the serial port is not there', real, async t => {
  const other = net.createServer(() => {}).listen(0, '127.0.0.1'); await new Promise(r => other.once('listening', r)); t.after(() => other.close()); let said = [];
  const a = new Server({ file: FILE, args: [], port: other.address().port, report: m => said.push(m) }); a.start(); await until(() => said.length); assert.match(said[0].why, /already runs rigctld/); await a.close();
  said = []; const gone = { link: 'serial', device: process.platform === 'win32' ? 'COM99' : '/dev/ttyUSB99' }, port = await free(), b = new Server({ file: FILE, args: command({ model: 1042, baud: 38400, port, ...gone }), port, ...gone, report: m => said.push(m) }); b.start(); t.after(() => b.close());
  await until(() => said.some(m => m.why), 20000); assert.match(said.find(m => m.why).why, /couldn't be opened/); await b.close();
});
test('real rigctld: if HFchat is killed while sending, the radio is released, and then rigctld ends', real, async () => {
  const port = await free(), here = new URL('.', import.meta.url).href;
  const app = `import { RadioServer } from '${here}../app/radio.js'; import { Transmitter } from '${here}../app/transmit.js';
    const s = new RadioServer(process.env.FILE, m => { if (m.up) setTimeout(async () => { const t = new Transmitter(() => {}); setInterval(() => t.beat(), 200); await t.key({ host: '127.0.0.1', port: ${port} }, 60); console.log('sending'); }, 1200); }); await s.start({ model: 1, link: 'none', port: ${port} }); setInterval(() => {}, 1000);`;
  const p = spawn(process.execPath, ['--input-type=module', '-e', app], { env: { ...process.env, FILE }, stdio: ['ignore', 'pipe', 'inherit'] }); let out = ''; p.stdout.on('data', d => { out += d; }); await until(() => out.includes('sending'));
  const w = watch(port); await until(() => w.seen.at(-1) === 1); const t0 = Date.now(); p.kill('SIGKILL'); await until(() => w.seen.at(-1) === 0); const ms = Date.now() - t0; assert.ok(ms < 3000, `${ms} ms`); await w.end; assert.equal(w.seen.at(-1), 0); assert.ok(Date.now() - t0 < 8000);
});
