import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, as } from './db-helpers.mjs';

const ME = 'you@aine.test';
let db;
beforeEach(async () => { db = await freshDb(['0001_back_office.sql', '0002_waitlist.sql', '0003_v1_5.sql', '0005_market.sql', '0006_market_job.sql']); });

const addCompetitor = () => as(db, 'authenticated', ME, "insert into competitors (name, url) values ('Vyor', 'https://vyor.com.au') returning id").then((r) => r.rows[0].id);

test('members add competitors, pause them and ask for a check', async () => {
  const id = await addCompetitor();
  await as(db, 'authenticated', ME, 'update competitors set active = false, check_requested = true where id = $1', [id]);
  const row = (await db.query('select active, check_requested, status, method from competitors')).rows[0];
  assert.deepEqual(row, { active: false, check_requested: true, status: 'new', method: 'none' });
  await assert.rejects(as(db, 'authenticated', ME, "update competitors set status = 'maybe' where id = $1", [id]));
});

test('members read market data but cannot write it; only the job can', async () => {
  const id = await addCompetitor();
  const p = (await db.query("insert into market_products (competitor_id, external_id, url, title) values ($1, '1', 'u', 't') returning id", [id])).rows[0].id;
  const v = (await db.query("insert into market_variants (product_id, external_id, price_cents) values ($1, '1', 1000) returning id", [p])).rows[0].id;
  await db.query('insert into market_prices (variant_id, price_cents) values ($1, 1000)', [v]);
  await db.query('insert into market_runs (competitor_id) values ($1)', [id]);
  for (const t of ['market_products', 'market_variants', 'market_prices', 'market_runs']) {
    assert.equal((await as(db, 'authenticated', ME, `select * from ${t}`)).rows.length, 1, t);
    await assert.rejects(as(db, 'authenticated', ME, `delete from ${t}`), /permission denied/, t);
  }
  await assert.rejects(as(db, 'authenticated', ME, "insert into market_products (competitor_id, external_id, url, title) values ($1, '2', 'u', 't')", [id]), /permission denied/);
  await assert.rejects(as(db, 'authenticated', ME, 'delete from competitors'), /permission denied/);
});

test('someone not on the team sees nothing; the public sees nothing', async () => {
  await addCompetitor();
  assert.equal((await as(db, 'authenticated', 'stranger@x.com', 'select * from competitors')).rows.length, 0);
  for (const t of ['competitors', 'market_products', 'market_variants', 'market_prices', 'market_runs']) {
    await assert.rejects(as(db, 'anon', null, `select * from ${t}`), /permission denied/, t);
  }
});

test('a product and a variant are stored once per competitor', async () => {
  const id = await addCompetitor();
  await db.query("insert into market_products (competitor_id, external_id, url, title) values ($1, '1', 'u', 't')", [id]);
  await assert.rejects(db.query("insert into market_products (competitor_id, external_id, url, title) values ($1, '1', 'u', 't')", [id]));
});

test('the collector (secret key, service_role) can do every write the job makes, but not delete', async () => {
  const id = await addCompetitor();
  const job = (sql, params) => as(db, 'service_role', null, sql, params);
  assert.equal((await job('select id from competitors where active')).rows.length, 1);
  const p = (await job("insert into market_products (competitor_id, external_id, url, title) values ($1, '1', 'u', 't') on conflict (competitor_id, external_id) do update set title = excluded.title returning id", [id])).rows[0].id;
  await job("update market_products set title = 'u2' where id = $1", [p]);
  const v = (await job("insert into market_variants (product_id, external_id, price_cents) values ($1, '1', 1000) on conflict (product_id, external_id) do update set price_cents = excluded.price_cents returning id", [p])).rows[0].id;
  await job('select * from market_variants'); await job('select * from market_products');
  await job('insert into market_prices (variant_id, price_cents) values ($1, 1000)', [v]);
  await job('insert into market_runs (competitor_id) values ($1)', [id]);
  await job("update competitors set check_requested = false, last_checked_at = now() where id = $1", [id]);
  await assert.rejects(job('delete from competitors'), /permission denied/);
});
