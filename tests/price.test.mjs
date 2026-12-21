import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OPTIONS } from '../src/js/builder/options.js';
import { quote, guideRange, formatRange } from '../src/js/builder/price.js';

test('quote reproduces the rate card for a Debel-like ring', () => {
  const spec = { shape: 'oval', carat: 4, setting: 'halo', band: 'plain', metal: '18k-yellow', grams: 4.5 };
  assert.equal(quote(spec, { melee: { count: 38, mm: 1.4 } }), 7700);
});

test('guideRange is null until a shape is chosen', () => {
  assert.equal(guideRange({}), null);
});

test('guideRange with a shape returns a real range', () => {
  const r = guideRange({ shape: 'round' });
  assert.ok(r.low < r.high);
});

test('10K gold is cheaper than platinum', () => {
  const base = { shape: 'round', size: 'under-1', setting: 'solitaire', band: 'plain' };
  assert.ok(guideRange({ ...base, metal: '10k-yellow' }).low < guideRange({ ...base, metal: 'platinum' }).low);
});

test('not sure widens the range', () => {
  const base = { shape: 'oval', setting: 'halo', band: 'plain', metal: '18k-white' };
  const sure = guideRange({ ...base, size: '1-1.5' });
  const unsure = guideRange({ ...base, size: 'unsure' });
  assert.ok(unsure.low <= sure.low && unsure.high >= sure.high);
  assert.ok(unsure.high - unsure.low > sure.high - sure.low);
});

test('formatRange writes Australian dollars', () => {
  assert.equal(formatRange({ low: 6950, high: 9600 }), '$6,950 to $9,600 AUD');
  assert.equal(formatRange({ low: 7700, high: 7700 }), '$7,700 AUD');
});

test('options carry the exact ids and a not sure choice', () => {
  const ids = (k) => OPTIONS[k].map((o) => o.id);
  assert.deepEqual(ids('shape'), ['round', 'oval', 'emerald', 'pear', 'cushion', 'radiant', 'princess', 'marquise', 'asscher', 'heart', 'unsure']);
  assert.deepEqual(ids('size'), ['under-1', '1-1.5', '1.5-2', '2-3', '3-plus', 'unsure']);
  assert.deepEqual(ids('setting'), ['solitaire', 'hidden-halo', 'halo', 'three-stone', 'bezel', 'unsure']);
  assert.deepEqual(ids('band'), ['plain', 'pave', 'split', 'unsure']);
  assert.deepEqual(ids('metal'), ['10k-yellow', '10k-rose', '10k-white', '14k-yellow', '14k-rose', '14k-white', '18k-yellow', '18k-rose', '18k-white', 'platinum', 'unsure']);
});
