import assert from 'node:assert/strict';
import { once } from 'node:events';
import http from 'node:http';
import { test } from 'node:test';
import { Uploader, adif, adifFile, adifMode } from './upload.js';

const C = { call: 'W4XAB', t_on: Date.UTC(2026, 11, 28, 23, 58, 5), t_off: Date.UTC(2026, 11, 29, 0, 9, 0), freq: 7071500, band: '40m', mode: 'Olivia 8/250', rst_sent: '599', rst_rcvd: null, name: 'José', qth: '', grid: 'EM73', notes: 'fun <chat>', my_call: 'N0CALL', my_grid: null };
async function site(t, answer) {
  const got = [], server = http.createServer(async (q, r) => { let b = ''; for await (const d of q) b += d; got.push({ url: q.url, method: q.method, auth: q.headers.authorization, agent: q.headers['user-agent'], body: b }); const [s, text] = answer(got.at(-1)); r.writeHead(s).end(text); });
  server.listen(0, '127.0.0.1'); await once(server, 'listening'); t.after(() => server.close());
  const at = `http://127.0.0.1:${server.address().port}`; return { got, up: new Uploader({ qrz: at + '/api', wrl: at + '/v1' }) };
}
test('ADIF', () => {
  assert.equal(adif(C), '<CALL:5>W4XAB <QSO_DATE:8>20261228 <TIME_ON:6>235805 <QSO_DATE_OFF:8>20261229 <TIME_OFF:6>000900 <BAND:3>40m <FREQ:8>7.071500 <MODE:6>OLIVIA <SUBMODE:12>OLIVIA 8/250 <RST_SENT:3>599 <NAME:4>Jose <GRIDSQUARE:4>EM73 <COMMENT:10>fun <chat> <STATION_CALLSIGN:6>N0CALL <EOR>');
  assert.deepEqual([adifMode('PSK31'), adifMode('Contestia 8/500'), adifMode('JTTY')], [['PSK', 'PSK31'], ['CONTESTI', 'CONTESTI 8/500'], ['JTTY', null]]);
  assert.match(adifFile([C, C]), /<EOH>\n<CALL.*<EOR>\n<CALL.*<EOR>\n$/s);
});
test('QRZ: what is sent, and each kind of answer', async t => {
  let answer = 'RESULT=OK&LOGID=1&COUNT=1'; const { got, up } = await site(t, () => [200, answer]);
  await up.send('qrz', 'KEY-1', C);
  const f = new URLSearchParams(got[0].body); assert.deepEqual([...f.keys()], ['KEY', 'ACTION', 'ADIF']); assert.equal(f.get('ADIF'), adif(C)); assert.match(got[0].agent, /^Ragchew\//);
  answer = 'RESULT=FAIL&REASON=Unable to add QSO to database: duplicate&EXTENDED='; await up.send('qrz', 'k', C);
  answer = 'RESULT=FAIL&REASON=bad band & mode'; await assert.rejects(up.send('qrz', 'k', C), /refused it: bad band & mode/);
  answer = 'RESULT=AUTH&REASON=invalid api key'; await assert.rejects(up.check('qrz', 'k'), /didn't accept the key/);
});
test('World Radio League: what is sent, and each kind of answer', async t => {
  let answer = [201, '{"data":{"id":"x"},"error":null}']; const { got, up } = await site(t, () => answer);
  await up.send('wrl', 'wrl_live_1', C, 'book-1');
  assert.equal(got[0].url, '/v1/contacts'); assert.equal(got[0].auth, 'Bearer wrl_live_1');
  assert.deepEqual(JSON.parse(got[0].body), { programId: 'ragchew', logbookId: 'book-1', call: 'W4XAB', timestamp: '2026-12-28T23:58:05Z', freq: 7.0715, band: '40m', mode: 'OLIVIA', rstSent: '599', stationCallsign: 'N0CALL', name: 'José', gridsquare: 'EM73', notes: 'fun <chat>' });
  answer = [409, '{"error":{"code":"DUPLICATE_CONTACT"}}']; await up.send('wrl', 'k', C);
  answer = [422, '{"error":{"code":"VALIDATION_ERROR","message":"Not a band.","field":"band"}}']; await assert.rejects(up.send('wrl', 'k', C), /refused it: Not a band\. \(band\)/);
  answer = [401, '{}']; await assert.rejects(up.check('wrl', 'k'), /didn't accept the key/); assert.equal(got.at(-1).url, '/v1/me'); assert.equal(got.at(-1).method, 'GET');
  answer = [502, '<html>']; await assert.rejects(up.send('wrl', 'k', C), /error 502/);
});
test('World Radio League: the logbooks to choose from', async t => {
  let pages = { '/v1/logbooks?limit=100': '{"data":[{"id":"b1","name":"Home","isLocked":false},{"id":"b2","name":"Old","isLocked":true}],"meta":{"count":2,"limit":100,"nextCursor":"a+b="},"error":null}',
    '/v1/logbooks?limit=100&cursor=a%2Bb%3D': '{"data":[{"id":"b3","name":"POTA 2026"}],"meta":{"nextCursor":null},"error":null}' };
  const { got, up } = await site(t, q => (pages ? [200, pages[q.url]] : [200, '{"data":null}']));
  assert.deepEqual(await up.logbooks('k'), [{ id: 'b1', name: 'Home' }, { id: 'b3', name: 'POTA 2026' }]);
  assert.equal(got[0].auth, 'Bearer k'); assert.ok(got.every(q => q.method === 'GET'));
  pages = null; await assert.rejects(up.logbooks('k'), /couldn't be read/);
});
test('World Radio League: logbook problems', async t => {
  let answer = [422, '{"error":{"code":"LOGBOOK_REQUIRED","message":"x","field":"logbookId"}}']; const { up } = await site(t, () => answer);
  await assert.rejects(up.send('wrl', 'k', C), /which logbook to use/);
  answer = [404, '{"error":{"code":"NOT_FOUND","message":"No such logbook.","field":"logbookId"}}']; await assert.rejects(up.send('wrl', 'k', C, 'gone'), /no longer has that logbook/);
});
test('no internet', () => assert.rejects(new Uploader({ qrz: 'http://127.0.0.1:1', wrl: 'http://127.0.0.1:1' }).send('qrz', 'k', C), /Couldn't reach QRZ/));
