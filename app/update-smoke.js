// Has a packaged app update itself, for real: node app/update-smoke.js FOLDER   FOLDER is what package.js made. It makes an older copy of it, serves
// the app as a release from this computer, asks the older copy to update, and waits until the new version runs in its place.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
const from = path.resolve(process.argv[2]), mac = process.platform === 'darwin', win = process.platform === 'win32', sleep = ms => new Promise(r => setTimeout(r, ms)), OLD = '0.0.1';
const dir = mkdtempSync(path.join(tmpdir(), 'hfchat-update ')), run = (f, a, cwd) => execFileSync(f, a, { cwd, stdio: 'inherit' }), version = JSON.parse(readFileSync('package.json', 'utf8')).version;       // the space is there on purpose
const copy = (a, b) => (mac ? run('ditto', [a, b]) : cpSync(a, b, { recursive: true, verbatimSymlinks: true })), name = mac ? 'HFchat.app' : 'HFchat', top = mac ? path.join(from, name) : from, home = path.join(dir, name), release = path.join(dir, 'release');
mkdirSync(release); copy(top, path.join(release, name)); copy(top, home);
const asset = `HFchat-${version}-${win ? 'windows-x64.zip' : mac ? `mac-${process.arch === 'arm64' ? 'apple-silicon' : 'intel'}.zip` : 'linux-x64.tar.gz'}`, file = path.join(dir, asset);
if (win) run('7z', ['a', '-bso0', '-mx1', file, name], release); else if (mac) run('ditto', ['-c', '-k', '--keepParent', name, file], release); else run('tar', ['czf', file, name], release);
const pack = path.join(home, ...(mac ? ['Contents', 'Resources'] : ['resources']), 'app', 'package.json'); writeFileSync(pack, readFileSync(pack, 'utf8').replace(`"version": "${version}"`, `"version": "${OLD}"`));
if (mac) run('codesign', ['--force', '--deep', '--sign', '-', home]); if (!mac) writeFileSync(path.join(home, 'my notes.txt'), 'mine');
const hash = createHash('sha256').update(readFileSync(file)).digest('hex'), server = createServer((q, r) => { if (q.url === '/latest') r.end(JSON.stringify({ tag_name: `v${version}`, assets: [{ name: asset, size: statSync(file).size, digest: `sha256:${hash}`, browser_download_url: `${base}/${asset}` }] })); else createReadStream(file).pipe(r); });
await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`, data = path.join(dir, 'data');
const exe = mac ? path.join(home, 'Contents', 'MacOS', 'HFchat') : path.join(home, win ? 'HFchat.exe' : 'HFchat'), app = spawn(exe, [`--remote-debugging-port=0`, `--user-data-dir=${data}`, ...(process.platform === 'linux' && (process.env.CI || process.getuid() === 0) ? ['--no-sandbox'] : [])], { stdio: 'ignore', env: { ...process.env, HFCHAT_TEST_RELEASE: base } });
let last = 'starting'; const fail = why => { console.error(`FAILED: ${why}\n${existsSync(path.join(data, 'update')) ? readdirSync(path.join(data, 'update')) : 'no update folder'}\n${mac ? '' : readdirSync(home)}`); app.kill(); process.exit(1); }; setTimeout(() => fail(`nothing after 2 minutes, while ${last}`), 120000);
/** Runs something in the window of whichever version is open now. */
async function ask(code, patience = 5000) {
  let port; try { port = readFileSync(path.join(data, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { return null; }      // each version picks its own
  const page = await fetch(`http://127.0.0.1:${port}/json`, { signal: AbortSignal.timeout(3000) }).then(r => r.json()).then(l => l.find(p => p.url.startsWith('app://')), () => null); if (!page) return null;
  const ws = new WebSocket(page.webSocketDebuggerUrl); return new Promise(done => { setTimeout(() => { done(null); ws.close(); }, patience); ws.onerror = ws.onclose = () => done(null); ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: code, awaitPromise: true, returnByValue: true } })); ws.onmessage = e => { done(JSON.parse(e.data).result?.result?.value ?? null); ws.close(); }; });
}
const say = what => { last = what; console.log(`${(process.uptime()).toFixed(0)}s ${what}`); };
const wait = async (what, code, ok) => { say(what); for (;;) { const v = await ask(code); if (v !== null && ok(v)) return v; await sleep(500); } };
await wait('starting the old version', 'hfchat.ask("version")', v => v.value === OLD); // The page is loaded anew, or it could save its own settings over these. The welcome screen would then hold up the clearing away.
await ask(`localStorage.setItem('settings', '{"welcomed":true,"updates":false,"spots":false}'); setTimeout(() => location.reload(), 50); 1`); await sleep(1500); await wait('past the welcome screen', '!!window.hfchat && JSON.parse(localStorage.settings).welcomed', v => v === true); const gone = new Promise(r => app.on('exit', r));
say('getting the new version'); const got = await ask('hfchat.ask("getUpdate")', 100000); if (got?.value?.phase !== 'ready') fail(JSON.stringify(got)); const t = Date.now();
say('changing over'); const went = await ask('hfchat.ask("applyUpdate")'); if (went?.error) fail(went.error); await gone;
await wait('waiting for the new version', 'hfchat.ask("version")', v => v.value === version); const seconds = ((Date.now() - t) / 1000).toFixed(1);
const radios = await ask('hfchat.ask("radios")'); if (!(radios?.value?.length > 200)) fail('its Hamlib is missing'); if (!mac && readFileSync(path.join(home, 'my notes.txt'), 'utf8') !== 'mine') fail("a file that isn't HFchat's was lost");
say('clearing up'); let left; for (let i = 0; i < 60; i++) { await sleep(500); left = readdirSync(mac ? dir : home).filter(f => /^\.hfchat/i.test(f)); if (existsSync(path.join(data, 'update'))) left.push('update'); if (!left.length) break; } if (left.length) fail(`left behind: ${left}, settings ${await ask('localStorage.settings')}`);
const note = await ask('document.body.innerText.includes("HFchat is now version")'); if (!note) console.log('(The message about the new version had already gone.)');
console.log(`It updated itself from ${OLD} to ${version}, closed for about ${seconds} seconds.`); await ask('hfchat.ask("quit")'); await sleep(1500); process.exit(0);
