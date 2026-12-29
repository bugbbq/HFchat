// Band conditions as worked out by Paul Herrman, N0NBH, at hamqsl.com, from the sun's activity: good, fair or poor for four groups of
// bands, by day and by night. Asked for only when someone looks, and at most once an hour. Nothing about the user goes along.
const FEED = 'https://www.hamqsl.com/solarxml.php', HOUR = 3600000, GROUPS = ['80m-40m', '30m-20m', '17m-15m', '12m-10m'], RATES = ['Good', 'Fair', 'Poor'];

/** Reads the feed: { day: { '80m-40m': 'Fair', … }, night: { … } }, or null if it isn't what we expect or is more than a day old. */
export function read(xml, now = Date.now()) {
  const out = { day: {}, night: {} };
  for (const [, tag, rate] of String(xml).slice(0, 50000).matchAll(/<band\s([^>]*)>\s*(\w+)/g)) {
    const name = /name="([^"]*)"/.exec(tag)?.[1], time = /time="([^"]*)"/.exec(tag)?.[1];
    if (GROUPS.includes(name) && Object.hasOwn(out, time) && RATES.includes(rate)) out[time][name] = rate;
  }
  if (!GROUPS.every(g => out.day[g] && out.night[g])) return null;
  const [, day, month, year, time] = /<updated>\s*(\d+) (\w{3}) (\d{4}) (\d{4})/.exec(xml) ?? [], t = day ? Date.parse(`${day} ${month} ${year} ${time.slice(0, 2)}:${time.slice(2)} UTC`) : NaN;
  return now - t > 24 * HOUR ? null : out;
}
let have = null, asked = -Infinity, asking = null;
/** The latest conditions, or null if there are none to be had. */
export function conditions(get = fetch, now = Date.now()) {
  if (now - asked < HOUR) return asking ?? have;
  asked = now;
  return asking = (async () => {
    try { const r = await get(FEED, { headers: { 'User-Agent': 'HFchat' }, signal: AbortSignal.timeout(10000) }); have = r.ok ? read(await r.text(), now) : null; } catch { have = null; asked = now - HOUR + 60000; }   // offline: try again in a minute
    asking = null; return have;
  })();
}
