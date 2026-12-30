import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { dictionary, suggest } from './suggest.js';

const words = dictionary(JSON.parse(readFileSync(new URL('./words.json', import.meta.url), 'utf8')));
/** '_x' is a doubtful x. */
const read = s => { let text = '', doubt = ''; for (let i = 0; i < s.length; i++) { const d = s[i] === '_'; if (d) i++; text += s[i]; doubt += d ? '?' : '.'; } return [text, doubt]; };
const say = s => suggest(...read(s), words).map(x => x.word), none = (s, why) => assert.deepEqual(say(s), [], why ?? s);
test('finds the only word that fits', () => {
  assert.deepEqual(say('good to see you ton_mght'), ['tonight']); assert.deepEqual(say('the ante_#na is a di_xole.'), ['antenna', 'dipole']); assert.deepEqual(say('GOOD EVE_MING FROM HERE'), ['EVENING']);
  const [text, doubt] = read('ok ton_mght, fine'), [x] = suggest(text, doubt, words); assert.deepEqual([text.slice(x.at, x.end), x.read, x.word], ['tonmght', 'tonmght', 'tonight']);
});
test('changes nothing that was clear', () => { none('good to see you tonmght', 'a clear misspelling is what was sent'); none('ton_ight'); none('the wea_ther is fine', 'the doubtful letter was right'); });
test('leaves it when several words fit, or too little is clear', () => { none('the _xand is here'); none('_a_b_c_dght'); none('_xe is'); none('t_o_n_mght'); });
test('never touches callsigns, numbers, reports, names or places', () => {
  none('W4X_QB de N3RT_X k'); none('your report is 5_89'); none('grid EM7_x'); none('my name is Ma_xk here'); none('QTH is Fra_zklin'); none('hello Cha_xles how are you'); none('ur rst 59_x 599'); none('good evening TE_XT here'); none('call KXAB_D again');
});
test('no marks, no suggestions', () => { assert.deepEqual(suggest('tonmght', null, words), []); assert.deepEqual(suggest('tonmght', '...', words), []); });
