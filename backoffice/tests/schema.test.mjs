import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

// Stands in for what Supabase provides: the anon and authenticated roles,
// their default grants on public tables, and auth.jwt().
const SUPABASE_STUB = `
create role anon nologin;
create role authenticated nologin;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
create schema auth;
grant usage on schema auth to anon, authenticated;
create function auth.jwt() returns jsonb language sql stable as
  $$ select nullif(current_setting('test.jwt', true), '')::jsonb $$;
grant execute on function auth.jwt() to anon, authenticated;
`;

let db;
beforeEach(async () => {
  db = await PGlite.create();
  await db.exec(SUPABASE_STUB);
  await db.exec(await readFile('supabase/migrations/0001_back_office.sql', 'utf8'));
  await db.exec(`insert into members (email, name, initials) values ('you@aine.test', 'You', 'YO');`);
});

async function as(role, email, sql, params = []) {
  await db.exec(`set role ${role}; select set_config('test.jwt', '${email ? JSON.stringify({ email }) : ''}', false);`);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec(`reset role; select set_config('test.jwt', '', false);`);
  }
}

const insertSql = `insert into enquiries (client_name, source) values ('Sam', 'instagram') returning id`;

test('members can read and write enquiries', async () => {
  await as('authenticated', 'you@aine.test', insertSql);
  const { rows } = await as('authenticated', 'You@Aine.test', 'select client_name from enquiries');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].client_name, 'Sam');
});

test('signed-in non-members see nothing and cannot write', async () => {
  await as('authenticated', 'you@aine.test', insertSql);
  const { rows } = await as('authenticated', 'stranger@x.test', 'select * from enquiries');
  assert.equal(rows.length, 0);
  await assert.rejects(as('authenticated', 'stranger@x.test', insertSql));
  const m = await as('authenticated', 'stranger@x.test', 'select * from members');
  assert.equal(m.rows.length, 0);
});

test('anon cannot touch tables', async () => {
  for (const t of ['enquiries', 'history', 'members']) {
    await assert.rejects(as('anon', null, `select * from ${t}`), new RegExp('permission denied'));
  }
  await assert.rejects(as('anon', null, insertSql));
});

test('members cannot delete', async () => {
  await as('authenticated', 'you@aine.test', insertSql);
  // Refused outright (no delete grant); either way nothing may go.
  await as('authenticated', 'you@aine.test', 'delete from enquiries').catch(() => {});
  const { rows } = await db.query('select count(*)::int as n from enquiries');
  assert.equal(rows[0].n, 1);
});

test('submit_brief creates an enquiry and a history entry', async () => {
  const brief = { name: 'Sam', email: 'sam@x.test', shape: 'Oval', guide_range: '$6,950 to $9,600 AUD', date: 'March', wears_now: 'Thin gold' };
  const { rows } = await as('anon', null, 'select submit_brief($1::jsonb) as id', [JSON.stringify(brief)]);
  assert.match(rows[0].id, /^[0-9a-f-]{36}$/);
  const e = (await db.query('select * from enquiries')).rows[0];
  assert.equal(e.source, 'website');
  assert.equal(e.stage, 'enquiry');
  assert.equal(e.client_name, 'Sam');
  assert.equal(e.shape, 'Oval');
  assert.equal(e.occasion_date, 'March');
  assert.equal(e.wears_now, 'Thin gold');
  const h = (await db.query('select * from history')).rows;
  assert.equal(h.length, 1);
  assert.equal(h[0].kind, 'created');
  assert.equal(h[0].actor, 'website');
});

test('submit_brief refuses a brief without a name or a valid email', async () => {
  await assert.rejects(as('anon', null, 'select submit_brief($1::jsonb)', [JSON.stringify({ name: ' ', email: 'sam@x.test' })]));
  await assert.rejects(as('anon', null, 'select submit_brief($1::jsonb)', [JSON.stringify({ name: 'Sam', email: 'not an email' })]));
  const { rows } = await db.query('select count(*)::int as n from enquiries');
  assert.equal(rows[0].n, 0);
});

test('submit_brief cuts long fields', async () => {
  await as('anon', null, 'select submit_brief($1::jsonb)', [JSON.stringify({ name: 'N'.repeat(500), email: 'sam@x.test', notes: 'x'.repeat(5000), shape: 's'.repeat(900) })]);
  const e = (await db.query('select * from enquiries')).rows[0];
  assert.equal(e.client_name.length, 120);
  assert.equal(e.notes.length, 1000);
  assert.equal(e.shape.length, 200);
});

test('every function pins its search path', async () => {
  const { rows } = await db.query(`select p.proname, p.proconfig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`);
  assert.ok(rows.length >= 3);
  for (const r of rows) assert.ok((r.proconfig ?? []).some((c) => c.startsWith('search_path=')), `${r.proname} has no fixed search_path`);
});
