// New versions of HFchat. Looking for one only reads the latest release from GitHub, and sends nothing about the operator. When the operator
// asks, it also downloads that version, checks it, and hands over to swap.js, which puts it in place once HFchat has closed.
import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createWriteStream, existsSync, rmSync, writeFileSync } from 'node:fs';
import { cp, mkdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export const RELEASES = 'https://github.com/bugbbq/HFchat/releases/latest';
const LATEST = 'https://api.github.com/repos/bugbbq/HFchat/releases/latest';
const FILES = 'https://github.com/bugbbq/HFchat/releases/download/';
// The automatic tests serve a release from this same computer, and only there.
const TEST = /^http:\/\/127\.0\.0\.1:\d+$/.exec(process.env.HFCHAT_TEST_RELEASE ?? '')?.[0];
const parts = v => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(v).trim())?.slice(1).map(Number) ?? null;

/** Is version a newer than version b? No if either can't be read. */
export function newer(a, b) {
  const x = parts(a), y = parts(b); if (!x || !y) return false;
  const i = x.findIndex((n, k) => n !== y[k]); return i >= 0 && x[i] > y[i];
}
/** The latest release: { version, files }. */
async function latest(get) {
  let r; try { r = await get(TEST ? `${TEST}/latest` : LATEST, { headers: { 'User-Agent': 'HFchat', Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(15000) }); } catch { throw new Error("GitHub couldn't be reached. Check your internet connection."); }
  if (!r.ok) throw new Error(`GitHub didn't answer as expected (${r.status}). Try again later.`);
  const j = await r.json().catch(() => null); if (!parts(j?.tag_name)) throw new Error("GitHub didn't answer as expected. Try again later.");
  return { version: parts(j.tag_name).join('.'), files: Array.isArray(j.assets) ? j.assets : [] };
}
/** The newer version, such as "0.15.0", or null if this is the latest one. */
export async function check(mine, get = fetch) { const { version } = await latest(get); return newer(version, mine) ? version : null; }

/**
 * How this copy of HFchat can be replaced: { kind, root, file } or { why }. `root` is what gets replaced: the folder HFchat is in, or the
 * Mac app itself. A copy installed as a Linux package is replaced by its package.
 */
export function place({ platform = process.platform, arch = process.arch, exe = process.execPath, canWrite = writable, has = existsSync } = {}) {
  const p = platform === 'win32' ? path.win32 : path.posix;
  if (platform === 'darwin') {
    const root = exe.match(/^(.*\.app)\/Contents\/MacOS\//)?.[1], file = `mac-${arch === 'arm64' ? 'apple-silicon' : 'intel'}.zip`;
    if (!root) return { why: "HFchat isn't running as an app" };
    if (exe.includes('/AppTranslocation/')) return { why: 'macOS runs HFchat from a protected copy. Move HFchat to your Applications folder, open it there, and try again.' };
    return canWrite(p.dirname(root)) ? { kind: 'app', root, file } : { why: `HFchat may not change ${p.dirname(root)}` };
  }
  const root = p.dirname(exe); if (arch !== 'x64' || !['win32', 'linux'].includes(platform)) return { why: "There's no ready-made version for this computer" };
  if (platform === 'linux' && root === '/opt/HFchat') return has('/usr/bin/pkexec') && has('/usr/bin/dpkg') ? { kind: 'deb', root, file: 'linux-x64.deb' } : { why: 'This copy was installed as a package. Install the new package the same way.' };
  return canWrite(root) ? { kind: 'folder', root, file: platform === 'win32' ? 'windows-x64.zip' : 'linux-x64.tar.gz' } : { why: `HFchat may not change its own folder, ${root}` };
}
function writable(dir) { const f = path.join(dir, `.hfchat-${process.pid}`); try { writeFileSync(f, ''); rmSync(f); return true; } catch { return false; } }

const run = (file, args) => new Promise((done, fail) => execFile(file, args, { windowsHide: true, maxBuffer: 1e7 }, e => (e ? fail(e) : done())));
/** Saves one file of a release, and makes sure it is exactly the file GitHub has: its size and SHA-256 have to match. */
export async function fetchFile(asset, to, { onPart = () => {}, signal, get = fetch } = {}) {
  const hash = /^sha256:([0-9a-f]{64})$/.exec(asset.digest ?? '')?.[1]; if (!hash || !(asset.size > 0)) throw new Error("GitHub gave no checksum for the new version, so it wasn't used");
  if (!String(asset.browser_download_url).startsWith(TEST ? `${TEST}/` : FILES)) throw new Error('The download address is not the expected one');
  const r = await get(asset.browser_download_url, { headers: { 'User-Agent': 'HFchat' }, signal }); if (!r.ok || !r.body) throw new Error(`The download failed (${r.status})`);
  const sum = createHash('sha256'); let size = 0;
  await pipeline(Readable.fromWeb(r.body), async function* (parts) { for await (const c of parts) { size += c.length; if (size > asset.size) throw new Error('The download is larger than it should be'); sum.update(c); onPart(size / asset.size); yield c; } }, createWriteStream(to), { signal });
  if (size !== asset.size || sum.digest('hex') !== hash) throw new Error("The download didn't arrive in one piece. Try again.");
}

/** Gets a new version ready and puts it in place. `dir` is a folder of its own in HFchat's data; `state` is what the window shows. */
export class Updater {
  state = { phase: 'none', part: 0, version: null }; #stop = null; #ready = null;
  constructor({ mine, dir, at = place(), get = fetch }) { Object.assign(this, { mine, dir, at, get }); }
  #is(phase, more) { this.state = { ...this.state, phase, ...more }; }
  /** Downloads, checks and unpacks the latest version. Nothing of the running one is touched yet. */
  async prepare() {
    if (['loading', 'unpacking'].includes(this.state.phase)) throw new Error('The new version is already on its way');
    if (this.at.why) throw new Error(this.at.why);
    const stop = this.#stop = new AbortController(); this.#ready = null; this.#is('loading', { part: 0 });
    try {
      const { version, files } = await latest(this.get); if (!newer(version, this.mine)) throw new Error('You have the latest version');
      this.#is('loading', { version }); const asset = files.find(f => f.name === `HFchat-${version}-${this.at.file}`); if (!asset) throw new Error("The new version isn't there for this computer yet");
      await rm(this.dir, { recursive: true, force: true, maxRetries: 5 }); await mkdir(this.dir, { recursive: true });
      const got = path.join(this.dir, asset.name); await fetchFile(asset, got, { signal: stop.signal, get: this.get, onPart: part => { this.state.part = part; } });
      this.#is('unpacking'); const { kind, root } = this.at; let fresh = null;
      if (kind !== 'deb') {
        const out = path.join(this.dir, 'new'); await mkdir(out); fresh = path.join(out, kind === 'app' ? 'HFchat.app' : 'HFchat');
        if (kind === 'app') await run('/usr/bin/ditto', ['-x', '-k', got, out]); else await run(process.platform === 'win32' ? path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar', ['-xf', got, '-C', out]);
        await rm(got); const inside = JSON.parse(await readFile(path.join(fresh, ...(kind === 'app' ? ['Contents', 'Resources'] : ['resources']), 'app', 'package.json'), 'utf8'));
        if (inside.version !== version) throw new Error(`The download holds version ${inside.version}, not ${version}`);
        // A copy next to the running version, so that changing over only takes a few renames.
        const next = nextTo(kind, root); await rm(next, { recursive: true, force: true }); if (kind === 'app') await run('/usr/bin/ditto', [fresh, next]); else await cp(fresh, next, { recursive: true, verbatimSymlinks: true });
      }
      if (stop.signal.aborted) throw new Error('Stopped');
      this.#ready = { version, got, fresh }; this.#is('ready');
    } catch (e) { this.#is('none', { part: 0 }); this.clean(); throw stop.signal.aborted ? new Error('The update was stopped') : e.code === 'ENOSPC' ? new Error("There isn't enough room on the disk") : e.name === 'TypeError' ? new Error('The download broke off. Check your internet connection.') : e; }
    return this.state;
  }
  stop() { this.#stop?.abort(); }
  /** Changes over. Resolves once HFchat should close: a helper then finishes the job and opens the new version. */
  async apply(args = []) {
    if (this.state.phase !== 'ready') throw new Error("The new version isn't ready"); const { got, fresh, version } = this.#ready, { kind, root } = this.at;
    if (kind === 'deb') { try { await run('/usr/bin/pkexec', ['/usr/bin/dpkg', '-i', got]); } catch { throw new Error("The new package wasn't installed. Nothing has changed."); } return { relaunch: true }; }
    const name = path.basename(process.execPath), inside = kind === 'app' ? path.join(fresh, 'Contents') : fresh, exe = kind === 'app' ? path.join(inside, 'MacOS', name) : path.join(inside, name), helper = path.join(inside, kind === 'app' ? 'Resources' : 'resources', 'app', 'app', 'swap.js');
    const job = { kind, root, next: nextTo(kind, root), last: lastOf(kind, root), exe: name, pid: process.pid, from: this.mine, to: version, note: path.join(this.dir, 'result.json'), args };
    const c = spawn(exe, [helper, JSON.stringify(job)], { detached: true, windowsHide: true, stdio: 'ignore', cwd: this.dir, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
    await new Promise((done, fail) => { c.once('spawn', done); c.once('error', () => fail(new Error("The update couldn't be started. Nothing has changed."))); }); c.unref(); return { relaunch: false };
  }
  /** What the last change-over did, once: { ok, from, to, why } or null. Clears away what it left. */
  async result() {
    let r = null; try { r = JSON.parse(await readFile(path.join(this.dir, 'result.json'), 'utf8')); } catch {}
    if (r) await rm(path.join(this.dir, 'result.json'), { force: true }); setTimeout(() => this.clean(), 8000).unref?.(); return r;      // the helper needs a moment to end
  }
  clean() {
    if (this.state.phase !== 'none') return; const gone = f => rm(f, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }).catch(() => {});
    gone(this.dir); if (this.at.root && this.at.kind !== 'deb') { gone(nextTo(this.at.kind, this.at.root)); if (existsSync(this.at.root)) gone(lastOf(this.at.kind, this.at.root)); }
  }
}
const beside = (kind, root, name) => (kind === 'app' ? path.join(path.dirname(root), `.HFchat-${name}.app`) : path.join(root, `.hfchat-${name}`)), nextTo = (kind, root) => beside(kind, root, 'next'), lastOf = (kind, root) => beside(kind, root, 'last');
