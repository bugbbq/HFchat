// Puts a new version of HFchat in place of the old one, then opens it. update.js starts it, from the new version's own files, as the old one
// closes. Everything is moved, not overwritten: if any step fails, all of it is moved back and the old version opens again.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const sleep = ms => new Promise(r => setTimeout(r, ms));
/** One try. The old parts go to `last`, the ones from `next` take their place. Files of the operator's own in that folder stay. */
export function swap({ kind, root, next, last }, move = renameSync) {
  const done = [], go = (a, b) => { move(a, b); done.push([a, b]); };
  try {
    if (!existsSync(next)) throw new Error('The new version is missing');
    rmSync(last, { recursive: true, force: true });
    if (kind === 'app') { go(root, last); go(next, root); return; }
    mkdirSync(last); for (const f of readdirSync(next)) { const now = path.join(root, f); if (existsSync(now)) go(now, path.join(last, f)); go(path.join(next, f), now); }
  } catch (e) { for (const [a, b] of done.reverse()) for (let i = 0; ; i++) { try { move(b, a); break; } catch (x) { if (i > 20) throw new Error(`${x.message}. The old version is in ${last}.`); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250); } } throw e; }
}
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
export async function change(job, { patience = 60000, move } = {}) {
  const end = Date.now() + patience; let why = '';
  while (alive(job.pid)) { if (Date.now() > end) return { ok: false, why: "HFchat didn't close", stay: true }; await sleep(200); }
  // The programs that watch over the radio may take a few seconds more to let go of their files.
  for (;;) { try { swap(job, move); return { ok: true }; } catch (e) { why = e.message; if (Date.now() > end) return { ok: false, why }; await sleep(1000); } }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const job = JSON.parse(process.argv[2]), r = await change(job), { ELECTRON_RUN_AS_NODE: _, ...env } = process.env;
  try { writeFileSync(job.note, JSON.stringify({ ok: r.ok, why: r.why, from: job.from, to: job.to })); } catch {}
  if (!r.stay) {
    const c = job.kind === 'app' ? spawn('/usr/bin/open', ['-n', job.root, '--args', ...job.args], { detached: true, stdio: 'ignore', env }) : spawn(path.join(job.root, job.exe), job.args, { detached: true, stdio: 'ignore', cwd: job.root, env });
    await new Promise(d => { c.once('spawn', d); c.once('error', d); }); c.unref();
  }
  process.exit(0);
}
