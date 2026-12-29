// Is there a newer HFchat to download? This only reads the latest release's version number from GitHub, and sends nothing about the operator.
export const RELEASES = 'https://github.com/bugbbq/HFchat/releases/latest';
const LATEST = 'https://api.github.com/repos/bugbbq/HFchat/releases/latest';
const parts = v => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(v).trim())?.slice(1).map(Number) ?? null;

/** Is version a newer than version b? No if either can't be read. */
export function newer(a, b) {
  const x = parts(a), y = parts(b); if (!x || !y) return false;
  const i = x.findIndex((n, k) => n !== y[k]); return i >= 0 && x[i] > y[i];
}
/** The newer version, such as "0.15.0", or null if this is the latest one. */
export async function check(mine, get = fetch) {
  let r; try { r = await get(LATEST, { headers: { 'User-Agent': 'HFchat', Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(15000) }); } catch { throw new Error("GitHub couldn't be reached. Check your internet connection."); }
  if (!r.ok) throw new Error(`GitHub didn't answer as expected (${r.status}). Try again later.`);
  const tag = (await r.json().catch(() => null))?.tag_name; if (!parts(tag)) throw new Error("GitHub didn't answer as expected. Try again later.");
  return newer(tag, mine) ? parts(tag).join('.') : null;
}
