import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BANDS, median, matrix, aineGuide, changes } from '../src/js/market.js';
import { quote } from '../../src/js/builder/price.js';

test('AÏNE prices in the back office are exact copies of the website builder', async () => {
  for (const f of ['price.js', 'rates.js', 'options.js']) {
    assert.equal(await readFile(`src/js/aine-price/${f}`, 'utf8'), await readFile(`../src/js/builder/${f}`, 'utf8'), f);
  }
});

test('carat bands and medians', () => {
  assert.deepEqual(BANDS.map((b) => b.id), ['0.5', '1', '1.5', '2', '3']);
  assert.equal(BANDS.at(-1).to, Infinity);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([]), null);
});

test('AÏNE guide price comes from the builder, and only where the rate card covers the piece', () => {
  const pick = { piece: 'ring', shape: 'round', setting: 'solitaire', band: 'plain', metal: '18k-yellow', stone_type: 'laboratory-grown' };
  assert.equal(aineGuide(pick, 1.5), quote({ shape: 'round', carat: 1.5, setting: 'solitaire', band: 'plain', metal: '18k-yellow', grams: 3 }) * 100);
  assert.equal(aineGuide({ ...pick, band: 'half-pave' }, 1), quote({ shape: 'round', carat: 1, setting: 'solitaire', band: 'pave', metal: '18k-yellow', grams: 3 }) * 100);
  assert.equal(aineGuide({ ...pick, setting: 'toi-et-moi' }, 1), null);
  assert.equal(aineGuide({ ...pick, piece: 'bracelet' }, 1), null);
  assert.equal(aineGuide({ ...pick, stone_type: 'natural' }, 1), null);
  assert.equal(aineGuide({ ...pick, setting: 'any' }, 1), quote({ shape: 'round', carat: 1, setting: 'solitaire', band: 'plain', metal: '18k-yellow', grams: 3 }) * 100);
});

const competitors = [{ id: 'c1', name: 'One' }, { id: 'c2', name: 'Two' }];
const products = [
  { id: 'p1', competitor_id: 'c1', piece: 'ring', removed_at: null },
  { id: 'p2', competitor_id: 'c2', piece: 'ring', removed_at: null },
  { id: 'p3', competitor_id: 'c1', piece: 'ring', removed_at: '2026-12-01T00:00:00Z' },
];
const v = (id, product_id, carat, price, extra = {}) => ({ id, product_id, shape: 'round', carat, setting: 'solitaire', metal: '18k-yellow', stone_type: 'laboratory-grown', price_cents: price, complete: true, ...extra });
const variants = [
  v('a', 'p1', 1, 300000), v('b', 'p1', 1.2, 340000), v('c', 'p2', 1.1, 400000),
  v('d', 'p2', 1.5, 500000), v('e', 'p1', 1.6, 450000),
  v('gone', 'p3', 1, 100), v('half', 'p1', 1, 1, { complete: false }), v('oval', 'p1', 1, 2, { shape: 'oval' }),
];
const pick = { piece: 'ring', shape: 'round', setting: 'solitaire', band: 'plain', metal: '18k-yellow', stone_type: 'laboratory-grown' };

test('the matrix shows low, typical and high per carat band, only from live, complete, matching pieces', () => {
  const m = matrix({ variants, products, competitors, pick });
  const one = m.rows.find((r) => r.band.id === '1');
  assert.deepEqual([one.n, one.low, one.typical, one.high, one.thin], [3, 300000, 340000, 400000, false]);
  assert.deepEqual(one.byCompetitor, { c1: { n: 2, typical: 320000 }, c2: { n: 1, typical: 400000 } });
  assert.equal(one.aine, aineGuide(pick, 1));
  assert.equal(Math.round(one.gap * 1000) / 1000, Math.round(((one.aine - 340000) / 340000) * 1000) / 1000);
  const oneHalf = m.rows.find((r) => r.band.id === '1.5');
  assert.deepEqual([oneHalf.n, oneHalf.thin, oneHalf.typical], [2, true, 475000]);
  const three = m.rows.find((r) => r.band.id === '3');
  assert.deepEqual([three.n, three.typical, three.gap], [0, null, null]);
});

test('any setting widens the match', () => {
  const vs = [...variants, v('h', 'p2', 1, 600000, { setting: 'halo' })];
  assert.equal(matrix({ variants: vs, products, competitors, pick }).rows[1].n, 3);
  assert.equal(matrix({ variants: vs, products, competitors, pick: { ...pick, setting: 'any' } }).rows[1].n, 4);
});

test('changes list new, removed and re-priced pieces, newest first', () => {
  const prods = [
    { id: 'p1', competitor_id: 'c1', title: 'Ava', first_seen_at: '2026-12-01T00:00:00Z', removed_at: null },
    { id: 'p2', competitor_id: 'c1', title: 'Bea', first_seen_at: '2026-12-20T00:00:00Z', removed_at: null },
    { id: 'p3', competitor_id: 'c1', title: 'Cia', first_seen_at: '2026-11-01T00:00:00Z', removed_at: '2026-12-21T00:00:00Z' },
  ];
  const vars = [{ id: 'va', product_id: 'p1', title: '1ct' }];
  const prices = [
    { variant_id: 'va', price_cents: 200000, seen_at: '2026-12-01T00:00:00Z' },
    { variant_id: 'va', price_cents: 210000, seen_at: '2026-12-19T00:00:00Z' },
  ];
  const out = changes({ products: prods, variants: vars, prices, since: new Date('2026-12-15T00:00:00Z') });
  assert.deepEqual(out.map((c) => [c.kind, c.product.title]), [['removed', 'Cia'], ['new', 'Bea'], ['price', 'Ava']]);
  const p = out.find((c) => c.kind === 'price');
  assert.deepEqual([p.from, p.to, p.pct], [200000, 210000, 0.05]);
});
