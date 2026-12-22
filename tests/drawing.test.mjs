import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderDrawing, STONE_PATHS } from '../src/js/builder/drawing.js';
import { OPTIONS } from '../src/js/builder/options.js';

const shapes = OPTIONS.shape.map((o) => o.id).filter((id) => id !== 'unsure');

test('every shape has its own stone path', () => {
  const paths = shapes.map((s) => STONE_PATHS[s]);
  assert.equal(new Set(paths).size, shapes.length);
  for (const s of shapes) assert.match(renderDrawing({ shape: s }), new RegExp(`data-shape="${s}"`));
});

test('metal colours the band and setting', () => {
  const svg = renderDrawing({ shape: 'oval', metal: '18k-rose' });
  assert.ok(svg.includes('data-shape="oval"'));
  assert.ok(svg.includes('#D9A891'));
});

test('an empty selection draws dashed defaults', () => {
  assert.ok(renderDrawing({}).includes('data-unsure="true"'));
});

test('halo differs from solitaire', () => {
  assert.notEqual(renderDrawing({ shape: 'round', setting: 'halo' }), renderDrawing({ shape: 'round', setting: 'solitaire' }));
});

test('the drawing is one labelled svg', () => {
  const svg = renderDrawing({ shape: 'oval', setting: 'halo', metal: '18k-yellow' });
  assert.match(svg, /^<svg[^>]*role="img"[^>]*>/);
  assert.equal((svg.match(/<svg/g) || []).length, 1);
  assert.match(svg, /aria-label="[^"]*oval[^"]*"/i);
  assert.ok(svg.trimEnd().endsWith('</svg>'));
});
