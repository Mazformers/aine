import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, as } from './db-helpers.mjs';

const CONSENT = 'We will email you once, when commissions open. Unsubscribe any time.';
let db;
beforeEach(async () => { db = await freshDb(['0001_back_office.sql', '0002_waitlist.sql']); });

const join = (email) => as(db, 'anon', null, 'select join_waitlist($1, $2)', [email, CONSENT]);
const rows = async () => (await db.query('select * from waitlist')).rows;

test('anyone can join, stored tidy, with the consent they saw', async () => {
  await join('Sam@Example.com ');
  const r = await rows();
  assert.equal(r.length, 1);
  assert.equal(r[0].email, 'sam@example.com');
  assert.equal(r[0].source, 'coming-soon');
  assert.equal(r[0].consent, CONSENT);
});

test('joining twice is quiet and leaves one entry', async () => {
  await join('sam@example.com');
  await join('SAM@example.com');
  assert.equal((await rows()).length, 1);
});

test('bad or overlong emails are refused', async () => {
  await assert.rejects(join('not an email'));
  await assert.rejects(join(`${'a'.repeat(250)}@x.co`));
  assert.equal((await rows()).length, 0);
});

test('the public cannot read, change or delete the list', async () => {
  await join('sam@example.com');
  for (const sql of ['select * from waitlist', "insert into waitlist (email, consent) values ('x@y.z', 'c')", "update waitlist set email = 'x@y.z'", 'delete from waitlist']) {
    await assert.rejects(as(db, 'anon', null, sql), /permission denied/, sql);
  }
  assert.equal((await rows()).length, 1);
});

test('members can read it; other signed-in people see nothing', async () => {
  await join('sam@example.com');
  assert.equal((await as(db, 'authenticated', 'you@aine.test', 'select email from waitlist')).rows.length, 1);
  assert.equal((await as(db, 'authenticated', 'stranger@x.test', 'select email from waitlist')).rows.length, 0);
});

test('the sign-up function pins its search path', async () => {
  const { rows: fn } = await db.query(`select proconfig from pg_proc where proname = 'join_waitlist'`);
  assert.ok((fn[0].proconfig ?? []).some((c) => c.startsWith('search_path=')));
});
