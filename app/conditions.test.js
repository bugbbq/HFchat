import assert from 'node:assert/strict';
import test from 'node:test';
import { conditions, read } from './conditions.js';

const band = (n, t, r) => `<band name="${n}" time="${t}">${r}</band>`, G = ['80m-40m', '30m-20m', '17m-15m', '12m-10m'], now = Date.parse('2026-12-29T23:30:00Z');
const feed = (at = ' 29 Dec 2026 2300 GMT') => `<?xml version="1.0"?><solar><solardata><updated>${at}</updated><calculatedconditions>${G.map((g, i) => band(g, 'day', ['Poor', 'Good', 'Good', 'Fair'][i])).join('\n')}${G.map((g, i) => band(g, 'night', ['Good', 'Good', 'Fair', 'Poor'][i])).join('\n')}</calculatedconditions></solardata></solar>`;
test('reads the feed', () => { const c = read(feed(), now); assert.equal(c.day['30m-20m'], 'Good'); assert.equal(c.night['12m-10m'], 'Poor'); });
test('ignores what is old, incomplete or something else', () => { assert.equal(read(feed(' 27 Dec 2026 2300 GMT'), now), null); assert.equal(read('<html>Busy</html>', now), null); assert.equal(read(feed().replace('Fair', 'Splendid'), now), null); });
test('asks once an hour, and sooner again after a failure', async () => {
  let n = 0; const get = async () => { n++; return { ok: true, text: async () => feed() }; }, bad = async () => { n++; throw new Error('offline'); };
  assert.equal(await conditions(bad, now), null); assert.equal(await conditions(get, now + 30000), null); assert.equal(n, 1);
  const [a, b] = await Promise.all([conditions(get, now + 61000), conditions(get, now + 61000)]); assert.equal(a.day['80m-40m'], 'Poor'); assert.equal(a, b); await conditions(get, now + 1800000); assert.equal(n, 2);
  await conditions(get, now + 3700000); assert.equal(n, 3);
});
