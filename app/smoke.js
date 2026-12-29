// Starts a packaged app, checks that its window and its Hamlib work, and takes a picture: node app/smoke.js PROGRAM [PICTURE]
// It uses a new, empty settings folder, connects to no radio and sends nothing.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const [file, picture] = process.argv.slice(2), port = 9333, sleep = ms => new Promise(r => setTimeout(r, ms));
const app = spawn(file, [`--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'hfchat-'))}`, ...(process.env.CI && process.platform === 'linux' ? ['--no-sandbox'] : [])], { stdio: 'inherit' });
const fail = why => { console.error(`FAILED: ${why}`); app.kill(); process.exit(1); }; setTimeout(() => fail('nothing after 90 seconds'), 90000); app.on('exit', c => fail(`it ended by itself (${c})`));
let page; while (!page) { await sleep(500); page = await fetch(`http://127.0.0.1:${port}/json`).then(r => r.json()).then(l => l.find(p => p.url.startsWith('app://')), () => null); }
const ws = new WebSocket(page.webSocketDebuggerUrl), waiting = new Map(); let n = 0; await new Promise(r => { ws.onopen = r; }); ws.onmessage = e => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m.result); };
const call = (method, params = {}) => new Promise(r => { waiting.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const run = async code => { const r = await call('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) fail(r.exceptionDetails.exception?.description ?? 'an error in the page'); return r.result.value; };
let title; for (let i = 0; i < 40 && !title; i++) { await sleep(500); title = await run('document.querySelector("h1")?.innerText'); } if (title !== 'HFchat') fail(`the window shows ${title}`);
const radios = await run('hfchat.ask("radios")'); if (!(radios.value?.length > 200)) fail(`Hamlib: ${radios.error ?? 'no radios'}`);
await sleep(2000); if (picture) writeFileSync(picture, Buffer.from((await call('Page.captureScreenshot')).data, 'base64'));
console.log(`It starts, version ${(await run('hfchat.ask("version")')).value}, with ${radios.value.length} radios in Hamlib.`); app.removeAllListeners('exit'); app.kill(); process.exit(0);
