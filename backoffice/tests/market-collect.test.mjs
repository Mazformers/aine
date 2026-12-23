import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectSite, saveRun, isAllowed, USER_AGENT } from '../../market/collect.mjs';
import { shopFeed, jsonLdPage, sitemapIndex, productSitemap, fakeFetch } from '../../market/fixtures/sites.mjs';

const O = 'https://shop.test';
const now = () => new Date('2026-12-22T01:00:00Z');
const comp = { id: 'c1', name: 'Shop', url: O };
const counter = () => { const s = { n: 0, ms: [] }; s.sleep = async (ms) => { s.n += 1; s.ms.push(ms); }; return s; };

test('robots.txt rules are read the way crawlers read them', () => {
  const txt = 'User-agent: *\nDisallow: /checkout\nDisallow: /*.json$\nAllow: /products.json\n\nUser-agent: OtherBot\nDisallow: /';
  assert.equal(isAllowed(txt, '/checkout/1'), false);
  assert.equal(isAllowed(txt, '/products.json'), true);
  assert.equal(isAllowed(txt, '/meta.json'), false);
  assert.equal(isAllowed(txt, '/products/ava'), true);
  assert.equal(isAllowed('', '/anything'), true);
  assert.match(USER_AGENT, /^AINE-market-watch\/1\.0 \(\+https:\/\/aineandco\.com; no-reply@mail\.aineandco\.com\)$/);
});

test('a shop feed in AUD is collected, every priced option as its own row', async () => {
  const { fetch, asked } = fakeFetch({
    [`${O}/robots.txt`]: { body: 'User-agent: *\nDisallow: /checkout' },
    [`${O}/meta.json`]: { body: { currency: 'AUD' } },
    [`${O}/products.json?limit=250&page=1`]: { body: shopFeed(2) },
    [`${O}/products.json?limit=250&page=2`]: { body: { products: [] } },
  });
  const s = counter();
  const r = await collectSite(comp, { fetch, sleep: s.sleep, now });
  assert.equal(r.method, 'shop-feed');
  assert.equal(r.status, 'ok');
  assert.equal(r.products.length, 2);
  const ring = r.products[0];
  assert.equal(ring.url, `${O}/products/ava-oval`);
  assert.equal(ring.piece, 'ring');
  assert.deepEqual(ring.variants.map((v) => [v.external_id, v.carat, v.metal, v.price_cents, v.complete]), [['11', 1, '18k-yellow', 295000, true], ['12', 1.5, '18k-yellow', 345000, true]]);
  assert.equal(r.products[1].piece, 'bracelet');
  assert.ok(asked.every((a) => a.headers['user-agent'] === USER_AGENT));
  assert.equal(s.n, asked.length - 1, 'waits before every request after the first');
  assert.ok(s.ms.every((ms) => ms === 3000));
});

test('a shop that prices in another currency is not collected', async () => {
  const { fetch } = fakeFetch({
    [`${O}/robots.txt`]: { body: '' },
    [`${O}/meta.json`]: { body: { currency: 'USD' } },
    [`${O}/products.json?limit=250&page=1`]: { body: shopFeed(2) },
  });
  const r = await collectSite(comp, { fetch, sleep: async () => {}, now });
  assert.deepEqual([r.status, r.note, r.products.length], ['not-collected', 'Prices not in AUD', 0]);
});

test('a site whose robots.txt forbids it is left alone', async () => {
  const { fetch, asked } = fakeFetch({ [`${O}/robots.txt`]: { body: 'User-agent: *\nDisallow: /' } });
  const r = await collectSite(comp, { fetch, sleep: async () => {}, now });
  assert.deepEqual([r.status, r.note], ['not-collected', 'robots.txt']);
  assert.equal(asked.length, 1);
});

test('without a shop feed, product pages are read through the sitemap', async () => {
  const { fetch } = fakeFetch({
    [`${O}/robots.txt`]: { body: 'User-agent: *\nAllow: /' },
    [`${O}/products.json?limit=250&page=1`]: { status: 404, body: 'nope' },
    [`${O}/sitemap.xml`]: { body: sitemapIndex(O) },
    [`${O}/sitemap_products_1.xml`]: { body: productSitemap(O) },
    [`${O}/products/round-lab-1ct`]: { body: jsonLdPage('Round 1ct Lab Grown Solitaire Ring', '2100.00') },
    [`${O}/products/pear-lab-2ct`]: { body: jsonLdPage('Pear 2ct Lab Grown Halo Ring', '3900.00') },
  });
  const r = await collectSite(comp, { fetch, sleep: async () => {}, now });
  assert.equal(r.method, 'product-pages');
  assert.equal(r.status, 'ok');
  assert.deepEqual(r.products.map((p) => [p.external_id, p.variants[0].shape, p.variants[0].carat, p.variants[0].metal, p.variants[0].price_cents]), [
    [`${O}/products/round-lab-1ct`, 'round', 1, '18k-yellow', 210000],
    [`${O}/products/pear-lab-2ct`, 'pear', 2, '18k-yellow', 390000],
  ]);
});

test('a site with no product data says so', async () => {
  const { fetch } = fakeFetch({ [`${O}/robots.txt`]: { body: '' } });
  const r = await collectSite(comp, { fetch, sleep: async () => {}, now });
  assert.deepEqual([r.status, r.note, r.method], ['not-collected', 'No product data', 'none']);
});

test('collection stops at 2,000 products a site', async () => {
  const many = { products: Array.from({ length: 250 }, (_, i) => ({ id: i, title: `Round 1ct lab ring 18k ${i}`, handle: `r${i}`, product_type: 'Rings', tags: [], variants: [{ id: i, title: 'x', price: '100' }] })) };
  const routes = { [`${O}/robots.txt`]: { body: '' }, [`${O}/meta.json`]: { body: { currency: 'AUD' } } };
  for (let p = 1; p <= 12; p++) routes[`${O}/products.json?limit=250&page=${p}`] = { body: many };
  const { fetch, asked } = fakeFetch(routes);
  const r = await collectSite(comp, { fetch, sleep: async () => {}, now });
  assert.equal(r.products.length, 2000);
  assert.ok(!asked.some((a) => a.url.endsWith('page=9')));
});

// A tiny in-memory stand-in for the database the job writes to.
function memoryDb() {
  const t = { market_products: [], market_variants: [], market_prices: [], market_runs: [], competitors: [{ id: 'c1', check_requested: true }] };
  let n = 0;
  const matches = (row, f) => Object.entries(f).every(([k, v]) => (Array.isArray(v) ? v.includes(row[k]) : row[k] === v));
  return {
    t,
    async select(table, f = {}) { return t[table].filter((r) => matches(r, f)).map((r) => ({ ...r })); },
    async upsert(table, rows, onConflict) {
      const keys = onConflict.split(',');
      return rows.map((row) => {
        const hit = t[table].find((r) => keys.every((k) => r[k] === row[k]));
        if (hit) { Object.assign(hit, row); return { ...hit }; }
        const fresh = { id: `${table}-${++n}`, ...row };
        t[table].push(fresh);
        return { ...fresh };
      });
    },
    async insert(table, rows) { t[table].push(...rows.map((r) => ({ id: `${table}-${++n}`, ...r }))); },
    async update(table, f, values) { t[table].filter((r) => matches(r, f)).forEach((r) => Object.assign(r, values)); },
  };
}

const product = (id, price, extra = {}) => ({ external_id: id, url: `${O}/products/${id}`, title: `Ring ${id}`, piece: 'ring', variants: [{ external_id: `${id}-v`, title: 'v', shape: 'round', carat: 1, setting: 'solitaire', band: null, metal: '18k-yellow', stone_type: 'laboratory-grown', price_cents: price, currency: 'AUD', complete: true }], ...extra });

test('saving a run records new, removed and re-priced products, and only real price changes', async () => {
  const db = memoryDb();
  const first = await saveRun(db, comp, { method: 'shop-feed', status: 'ok', note: '', products: [product('a', 100000), product('b', 200000), product('c', 300000)] }, now());
  assert.deepEqual(first, { found: 3, added: 3, removed: 0, changed: 0 });
  assert.equal(db.t.market_prices.length, 3);
  const second = await saveRun(db, comp, { method: 'shop-feed', status: 'ok', note: '', products: [product('a', 105000), product('b', 200000)] }, new Date('2026-12-29T01:00:00Z'));
  assert.deepEqual(second, { found: 2, added: 0, removed: 1, changed: 1 });
  assert.equal(db.t.market_prices.length, 4, 'one row for the change, none for the unchanged price');
  assert.ok(db.t.market_products.find((p) => p.external_id === 'c').removed_at);
  const comp1 = db.t.competitors[0];
  assert.deepEqual([comp1.status, comp1.method, comp1.product_count, comp1.check_requested], ['ok', 'shop-feed', 2, false]);
  assert.equal(db.t.market_runs.length, 2);
  await saveRun(db, comp, { method: 'shop-feed', status: 'ok', note: '', products: [product('a', 105000), product('b', 200000), product('c', 300000)] }, new Date('2027-01-05T01:00:00Z'));
  assert.equal(db.t.market_products.find((p) => p.external_id === 'c').removed_at, null, 'back again');
});

test('a run that could not collect leaves the products as they were', async () => {
  const db = memoryDb();
  await saveRun(db, comp, { method: 'shop-feed', status: 'ok', note: '', products: [product('a', 100000)] }, now());
  const r = await saveRun(db, comp, { method: 'none', status: 'error', note: 'Site did not answer', products: [] }, now());
  assert.deepEqual(r, { found: 0, added: 0, removed: 0, changed: 0 });
  assert.equal(db.t.market_products[0].removed_at, null);
  assert.equal(db.t.competitors[0].note, 'Site did not answer');
  assert.equal(db.t.market_runs.at(-1).error, 'Site did not answer');
});

test('the job collects only competitors that are due', async () => {
  const { isDue } = await import('../../market/run.mjs');
  const t = new Date('2026-12-22T01:00:00Z').getTime();
  const day = 86400000;
  assert.equal(isDue({ active: true, last_checked_at: null }, t), true);
  assert.equal(isDue({ active: true, last_checked_at: new Date(t - 2 * day).toISOString() }, t), false);
  assert.equal(isDue({ active: true, last_checked_at: new Date(t - 2 * day).toISOString(), check_requested: true }, t), true);
  assert.equal(isDue({ active: true, last_checked_at: new Date(t - 7 * day).toISOString() }, t), true);
  assert.equal(isDue({ active: false, check_requested: true }, t), false);
});

test('without its two secrets the job stops with a plain message', async () => {
  const { main } = await import('../../market/run.mjs');
  await assert.rejects(main({ env: {} }), /SUPABASE_URL and SUPABASE_SECRET_KEY must be set/);
});
