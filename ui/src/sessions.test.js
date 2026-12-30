import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GAP, SILENT, details, ended, latest, loggedAs, sessions, when } from './sessions.js';
const m = (t, band = '40m', mode = 'PSK31') => ({ id: String(t), t, band, mode, freq: 7070000 });
test('a new session after a long gap, or a change of band or mode', () => {
  const s = sessions([m(0), m(1000), m(GAP + 2000), m(GAP + 3000, '20m'), m(GAP + 4000, '20m', 'JTTY')]);
  assert.deepEqual(s.map(x => [x.id, x.messages.length, x.band, x.mode]), [['0', 2, '40m', 'PSK31'], [String(GAP + 2000), 1, '40m', 'PSK31'], [String(GAP + 3000), 1, '20m', 'PSK31'], [String(GAP + 4000), 1, '20m', 'JTTY']]);
  const c = [{ id: 1, band: '40m', mode: 'PSK31', t_on: 0, t_off: 1000 }];
  assert.deepEqual(s.map(x => loggedAs(x, c)?.id ?? null), [1, null, null, null]);
});
test('dates', () => { const now = new Date(2026, 11, 28, 12).getTime(); assert.equal(when(now - 1000, now).day, 'Today'); assert.equal(when(now - 864e5, now).day, 'Yesterday'); assert.match(when(now - 40 * 864e5, now).day, /Nov/); });
test('details picked out of the text', () => {
  const d = details([{ text: 'N0CALL de W4XAB ur rst 579 579 name is Ruth QTH Dayton grid EM79 k' }, { me: 1, text: 'W4XAB de N0CALL you are 599 name Sam' }]);
  assert.deepEqual(d, { rst_rcvd: '579', rst_sent: '599', name: 'Ruth', grid: 'EM79' });
  assert.deepEqual(details([{ text: 'hello, rain here' }]), { rst_rcvd: '', rst_sent: '', name: '', grid: '' });
});
test('a report given in dB counts too', () => {
  const d = details([{ text: 'N0CALL de W4XAB you are -8 dB here k' }, { me: 1, text: 'W4XAB de N0CALL Your signal here is 12 dB SNR. k' }]);
  assert.equal(d.rst_rcvd, '-08'); assert.equal(d.rst_sent, '+12');
});
test('when a session has ended', () => {
  const s = (...texts) => ({ end: 1000, messages: texts.map(text => ({ text })) });
  for (const t of ['tu 73 W4XAB de N0CALL sk', 'W4XAB de N0CALL SK ', 'de N0CALL SK e t', '73 73 sk sk']) assert.equal(ended(s('hello k', t), 2000), 'sk', t);
  for (const t of ['hello k', 'I will ask', 'my task', 'sky is blue', 'SK sounds like the end but there is more']) assert.equal(ended(s(t), 2000), null, t);
  assert.equal(ended(s('hello k'), 1001 + SILENT), 'quiet');
});
test('coming to a spot shows what was read there only if it is recent', () => {
  const at = (...t) => t.map(x => ({ t: x })), T = 1e9;
  assert.equal(latest(at(T - 2 * SILENT, T - 1000), T).length, 2);                      // still going on: all of it
  assert.deepEqual(latest(at(T - 3 * SILENT, T - SILENT - 1), T), []);                    // long over
  assert.deepEqual(latest(at(T - SILENT - 1, T + 5000), T), at(T + 5000));                // only what came since
  assert.equal(latest(at(T + 1, T + 9 * SILENT), T).length, 2); assert.deepEqual(latest([], T), []);
});
