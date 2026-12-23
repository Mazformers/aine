import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderMarket, marketCsv, DEFAULT_PICK } from '../src/js/views/market.js';
import { renderNav } from '../src/js/views/nav.js';
import { parseRoute } from '../src/js/router.js';

const now = new Date('2026-12-22T01:00:00Z');
const market = {
  competitors: [
    { id: 'c1', name: 'One Jewellers', url: 'https://one.com.au', method: 'shop-feed', status: 'ok', active: true, last_checked_at: '2026-12-21T17:00:00Z', product_count: 3 },
    { id: 'c2', name: 'Two & Co', url: 'https://two.com.au', method: 'none', status: 'not-collected', note: 'robots.txt', active: false, last_checked_at: '2026-12-20T17:00:00Z', product_count: 0 },
  ],
  products: [
    { id: 'p1', competitor_id: 'c1', title: 'Ava Round Solitaire', url: 'https://one.com.au/products/ava', piece: 'ring', first_seen_at: '2026-12-01T00:00:00Z', removed_at: null },
    { id: 'p2', competitor_id: 'c1', title: 'Bea, "the" ring', url: 'https://one.com.au/products/bea', piece: 'ring', first_seen_at: '2026-12-20T00:00:00Z', removed_at: null },
  ],
  variants: [
    { id: 'v1', product_id: 'p1', title: '1ct', shape: 'round', carat: 1, setting: 'solitaire', metal: '18k-yellow', stone_type: 'laboratory-grown', price_cents: 300000, currency: 'AUD', complete: true },
    { id: 'v2', product_id: 'p2', title: '1.2ct', shape: 'round', carat: 1.2, setting: 'solitaire', metal: '18k-yellow', stone_type: 'laboratory-grown', price_cents: 340000, currency: 'AUD', complete: true },
    { id: 'v3', product_id: 'p1', title: '?', shape: null, carat: null, setting: null, metal: null, stone_type: null, price_cents: 100000, currency: 'AUD', complete: false },
  ],
  prices: [
    { variant_id: 'v1', price_cents: 285700, seen_at: '2026-12-01T00:00:00Z' },
    { variant_id: 'v1', price_cents: 300000, seen_at: '2026-12-19T00:00:00Z' },
  ],
  runs: [],
};
const render = (tab, extra = {}) => renderMarket({ tab, market, pick: DEFAULT_PICK, filters: {}, days: 7, now, ...extra });

test('the market screen has four tabs', () => {
  assert.deepEqual(parseRoute('#market'), { name: 'market', tab: 'matrix' });
  assert.deepEqual(parseRoute('#market/changes'), { name: 'market', tab: 'changes' });
  assert.deepEqual(parseRoute('#market/nonsense'), { name: 'market', tab: 'matrix' });
  const html = render('matrix');
  for (const [id, label] of [['matrix', 'Matrix'], ['changes', 'Changes'], ['products', 'Products'], ['competitors', 'Competitors']]) assert.match(html, new RegExp(`href="#market/${id}"[^>]*>${label}<`));
  assert.match(html, /href="#market\/matrix" aria-current="page"/);
});

test('the matrix starts on a laboratory-grown round solitaire in 18K yellow gold', () => {
  assert.deepEqual(DEFAULT_PICK, { piece: 'ring', shape: 'round', setting: 'solitaire', band: 'plain', metal: '18k-yellow', stone_type: 'laboratory-grown' });
  const html = render('matrix');
  for (const h of ['Carat', 'Market low', 'Typical', 'High', 'Count', 'AÏNE guide', 'Gap', 'One Jewellers', 'Two &amp; Co']) assert.ok(html.includes(`>${h}<`) || html.includes(`>${h} <`), h);
  assert.ok(html.includes('rate card, placeholder'));
  assert.match(html, /<tr[^>]*data-band="1"[^>]*>[\s\S]*?\$3,000[\s\S]*?\$3,200[\s\S]*?\$3,400/);
  assert.match(html, /<tr[^>]*data-band="1"[^>]*class="[^"]*thin/);
  assert.match(html, /<select id="m-shape" name="shape">[\s\S]*<option value="round" selected>Round<\/option>/);
});

test('changes read in plain words', () => {
  const html = render('changes');
  assert.ok(html.includes('Price up 5%'));
  assert.ok(html.includes('$2,857 to $3,000'));
  assert.ok(html.includes('New'));
  assert.match(html, /data-action="market-days" data-days="30"/);
});

test('products list with filters, links out, and flags what needs a look', () => {
  const html = render('products');
  assert.match(html, /<a href="https:\/\/one.com.au\/products\/ava" target="_blank" rel="noopener">Ava Round Solitaire<\/a>/);
  assert.ok(html.includes('Needs a look'));
  assert.match(html, /data-action="download-market"/);
  const filtered = render('products', { filters: { complete: 'yes' } });
  assert.doesNotMatch(filtered, /Needs a look<\/td>/);
});

test('competitors: add, pause, resume, check now; the reason a site is not collected', () => {
  const html = render('competitors');
  assert.match(html, /<form[^>]*data-form="add-competitor"/);
  assert.match(html, /name="name"[\s\S]*name="url"/);
  assert.match(html, /data-action="pause" data-id="c1"[^>]*data-write/);
  assert.match(html, /data-action="resume" data-id="c2"[^>]*data-write/);
  assert.match(html, /data-action="check-now" data-id="c1"[^>]*data-write/);
  assert.ok(html.includes('Not collected: robots.txt'));
  assert.ok(html.includes('Shop feed'));
});

test('the CSV quotes what needs quoting', () => {
  const csv = marketCsv([{ competitor: 'One', title: 'Bea, "the" ring', piece: 'ring', shape: 'round', carat: 1.2, setting: 'solitaire', band: '', metal: '18k-yellow', stone_type: 'laboratory-grown', price_aud: 3400, url: 'https://x' }]);
  assert.equal(csv, 'competitor,title,piece,shape,carat,setting,band,metal,stone_type,price_aud,url\nOne,"Bea, ""the"" ring",ring,round,1.2,solitaire,,18k-yellow,laboratory-grown,3400,https://x\n');
});

test('the menu has Market', () => {
  const members = [{ email: 'you@aine.test', name: 'You', initials: 'YO' }];
  const nav = renderNav({ route: { name: 'market', tab: 'matrix' }, member: members[0], members, online: true, syncedAt: null });
  assert.match(nav, /<a href="#market" aria-current="page">Market<\/a>/);
  assert.match(nav, /<a class="tab" href="#market" aria-current="page">Market<\/a>/);
});
