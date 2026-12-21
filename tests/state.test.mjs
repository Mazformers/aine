import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STEPS, parsePreset, createBuilder } from '../src/js/builder/state.js';

test('steps run in order', () => {
  assert.deepEqual(STEPS, ['shape', 'size', 'setting', 'band', 'metal', 'about', 'sent']);
});

test('preset ignores unknown values', () => {
  assert.deepEqual(parsePreset('?shape=ovl&setting=halo'), { setting: 'halo' });
});

test('preset notes go to the about step, capped at 500 characters', () => {
  const p = parsePreset('?shape=emerald&notes=' + encodeURIComponent('A bracelet'));
  assert.equal(p.shape, 'emerald');
  assert.equal(p.notes, 'A bracelet');
  assert.equal(createBuilder(p).state().about.notes, 'A bracelet');
  assert.equal(createBuilder(p).state().selection.notes, undefined);
  assert.equal(parsePreset('?notes=' + 'x'.repeat(600)).notes.length, 500);
});

test('a preset shape starts on the next unset step', () => {
  assert.equal(createBuilder({ shape: 'oval' }).state().step, 'size');
});

test('changing the shape keeps later choices and updates the price', () => {
  const b = createBuilder();
  b.choose('shape', 'oval'); b.next();
  b.choose('size', '1-1.5'); b.next();
  b.choose('setting', 'halo'); b.next();
  const before = b.state().range;
  b.goTo('shape');
  b.choose('shape', 'pear');
  const s = b.state();
  assert.equal(s.selection.setting, 'halo');
  assert.equal(s.selection.size, '1-1.5');
  assert.notDeepEqual(s.range, before);
});

test('back on the first step stays put', () => {
  const b = createBuilder();
  b.back();
  assert.equal(b.state().step, 'shape');
});

test('choose rejects unknown ids', () => {
  const b = createBuilder();
  b.choose('shape', 'triangle');
  assert.equal(b.state().selection.shape, undefined);
});
