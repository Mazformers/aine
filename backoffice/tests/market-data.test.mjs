import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createData, OfflineError, originOf } from '../src/js/data.js';
import { createCache } from '../src/js/cache.js';
import { fakeClient } from './fake-client.mjs';

const setup = (online = true) => {
  const client = fakeClient({ members: [{ email: 'you@aine.test', name: 'You', initials: 'YO' }], competitors: [{ id: 'c1', name: 'Vyor', url: 'https://vyor.com.au', active: true }], market_products: [], market_variants: [], market_prices: [], market_runs: [] });
  const data = createData({ client, cache: createCache('memory'), isOnline: () => online, actor: () => 'you@aine.test', images: {}, fetchThumb: async () => '' });
  return { client, data };
};

test('a website address is saved as its home page', () => {
  assert.equal(originOf('vyor.com.au/collections/rings'), 'https://vyor.com.au');
  assert.equal(originOf('http://Shop.com.au/'), 'https://shop.com.au');
  assert.equal(originOf(' https://www.kateandkole.com.au '), 'https://www.kateandkole.com.au');
  for (const bad of ['', 'not a site', 'ftp://x.com']) assert.throws(() => originOf(bad), /Enter a website address, for example vyor.com.au/);
});

test('competitors are added, paused and checked on request', async () => {
  const { client, data } = setup();
  await data.addCompetitor({ name: ' Kate & Kole ', url: 'kateandkole.com.au/shop' });
  const added = client.tables.competitors.at(-1);
  assert.deepEqual([added.name, added.url, added.check_requested], ['Kate & Kole', 'https://kateandkole.com.au', true]);
  await assert.rejects(data.addCompetitor({ name: '', url: 'x.com' }), /Give the competitor a name/);
  await data.setCompetitor('c1', { active: false });
  assert.equal(client.tables.competitors[0].active, false);
  await data.requestCheck('c1');
  assert.equal(client.tables.competitors[0].check_requested, true);
});

test('market data loads, and a database without it still works', async () => {
  const { data, client } = setup();
  const m = await data.loadMarket();
  assert.equal(m.competitors.length, 1);
  assert.deepEqual(m.products, []);
  const from = client.from;
  client.from = (t) => (t.startsWith('market') || t === 'competitors' ? { select: () => ({ order: () => Promise.resolve({ data: null, error: { message: 'missing' } }) }) } : from(t));
  const empty = await data.loadMarket();
  assert.deepEqual(empty, { competitors: [], products: [], variants: [], prices: [], runs: [] });
});

test('offline, competitor changes are refused', async () => {
  const { data } = setup(false);
  await assert.rejects(data.addCompetitor({ name: 'X', url: 'x.com.au' }), OfflineError);
  await assert.rejects(data.setCompetitor('c1', { active: false }), OfflineError);
  await assert.rejects(data.requestCheck('c1'), OfflineError);
});
