import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { dictionary, fill } from './fill.js';

const words = dictionary(JSON.parse(readFileSync(new URL('./words.json', import.meta.url), 'utf8')));
/** '_x' is a doubtful x. */
const read = s => { let text = '', doubt = ''; for (let i = 0; i < s.length; i++) { const d = s[i] === '_'; if (d) i++; text += s[i]; doubt += d ? '?' : '.'; } return [text, doubt]; };
const is = (s, want) => assert.deepEqual(fill(...read(s), words), read(want), s), same = s => is(s, s);
test('fills in doubtful letters, and they stay marked', () => {
  is('good to see you ton_mgh_x', 'good to see you ton_igh_t'); is('the ante_#na is a di_xole.', 'the ante_nna is a di_pole.'); is('GOOD EVE_MING FROM HERE', 'GOOD EVE_NING FROM HERE'); is('ok (ton_mght), fine', 'ok (ton_ight), fine');
});
test('puts in a letter that was lost next to a doubtful one', () => { is('the ant_xna is up', 'the ant_e_nna is up'); is('see you to_nght', 'see you to_n_ight'); });
test('doubtful letters that agree count too', () => { is('see you _t_onigh_x', 'see you _t_onigh_t'); is('see you t_o_n_mght', 'see you t_o_n_ight'); });
test('never guesses a plural', () => { same('happy new year_.'); same('two bea_mz here'.replace('_mz', 'm_z')); same('the signa_l_x are strong'); same('nice eveni_ng_e all'); });
test('changes nothing that was clear', () => { same('good to see you tonmght'); same('good to see you tonght'); same('ton_ight'); same('the wea_ther is fine'); });
test('leaves it when several words fit, or too little is clear', () => { same('the _xand is here'); same('_a_b_c_dght'); same('_xe is'); });
test('never touches callsigns, numbers, reports, names or places', () => {
  for (const s of ['W4X_QB de N3RT_X k', 'your report is 5_89', 'grid EM7_x', 'my name is Ma_xk here', 'QTH is Fra_zklin', 'hello Cha_xles how are you', 'ur rst 59_x 599', 'good evening TE_XT here', 'call KXAB_D again', 'here in Ge_xrgia', 'HELLO CHA_XLES HOW ARE YOU', 'NORTH CAR_XLINA']) same(s);
});
test('no marks, nothing to do', () => { assert.deepEqual(fill('tonmght', null, words), ['tonmght', null]); assert.deepEqual(fill('tonmght', '...', words), ['tonmght', '...']); });
