import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { freshDb, as } from './db-helpers.mjs';

const ME = 'you@aine.test';
const CONSENT = 'We will email you once, when commissions open. Unsubscribe any time.';
let db;
beforeEach(async () => { db = await freshDb(['0001_back_office.sql', '0002_waitlist.sql', '0003_v1_5.sql']); });

const from = (ip) => db.query(`select set_config('request.headers', $1, false)`, [ip ? JSON.stringify({ 'x-forwarded-for': `${ip}, 10.0.0.1` }) : '']);
const brief = (email) => as(db, 'anon', null, 'select submit_brief($1::jsonb)', [JSON.stringify({ name: 'Zane', email })]);
const join = (email) => as(db, 'anon', null, 'select join_waitlist($1, $2)', [email, CONSENT]);
async function enquiry() {
  const r = await as(db, 'authenticated', ME, "insert into enquiries (client_name, source) values ('Zane', 'other') returning id");
  return r.rows[0].id;
}

test('new commission fields: carat and band width take decimals, side stones cannot be negative', async () => {
  const id = await enquiry();
  await as(db, 'authenticated', ME, "update enquiries set diamond_type = 'laboratory-grown', carat = 1.52, colour = 'E', clarity = 'VS1', cut = 'excellent', report_number = 'LG123', claws = '4-claw', head = 'basket', band_width_mm = 1.8, ring_size = 'N.5', side_shape = 'pear', side_count = 2 where id = $1", [id]);
  const row = (await db.query('select carat, band_width_mm, side_count from enquiries where id = $1', [id])).rows[0];
  assert.equal(Number(row.carat), 1.52);
  assert.equal(Number(row.band_width_mm), 1.8);
  await assert.rejects(as(db, 'authenticated', ME, 'update enquiries set side_count = -1 where id = $1', [id]));
});

test('members add, read and remove files; the public sees none', async () => {
  const id = await enquiry();
  await as(db, 'authenticated', ME, "insert into files (enquiry_id, kind, version, path, thumb_path, uploaded_by) values ($1, 'cad', 1, 'p', 't', 'you@aine.test')", [id]);
  assert.equal((await as(db, 'authenticated', ME, 'select * from files')).rows.length, 1);
  await assert.rejects(as(db, 'anon', null, 'select * from files'), /permission denied/);
  await as(db, 'authenticated', ME, 'delete from files');
  assert.equal((await db.query('select * from files')).rows.length, 0);
});

test('a file kind must be cad or report', async () => {
  const id = await enquiry();
  await assert.rejects(as(db, 'authenticated', ME, "insert into files (enquiry_id, kind, path) values ($1, 'video', 'p')", [id]));
});

test('members can delete a commission, and its history and files go with it', async () => {
  const id = await enquiry();
  await as(db, 'authenticated', ME, "insert into history (enquiry_id, kind, actor, body) values ($1, 'note', 'you@aine.test', 'x')", [id]);
  await as(db, 'authenticated', ME, "insert into files (enquiry_id, kind, version, path) values ($1, 'cad', 1, 'p')", [id]);
  await as(db, 'authenticated', ME, 'delete from enquiries where id = $1', [id]);
  for (const t of ['enquiries', 'history', 'files']) assert.equal((await db.query(`select * from ${t}`)).rows.length, 0, t);
});

test('someone not on the team cannot delete', async () => {
  const id = await enquiry();
  await as(db, 'authenticated', 'stranger@x.com', 'delete from enquiries where id = $1', [id]);
  assert.equal((await db.query('select * from enquiries')).rows.length, 1);
  await assert.rejects(as(db, 'anon', null, 'delete from enquiries'), /permission denied/);
});

test('each member sees and removes only their own alert subscriptions', async () => {
  await db.exec("insert into members (email, name, initials) values ('other@aine.test', 'Other', 'OT')");
  await as(db, 'authenticated', ME, "insert into push_subscriptions (endpoint, member_email, p256dh, auth) values ('https://push/1', 'you@aine.test', 'k', 'a')");
  await as(db, 'authenticated', 'other@aine.test', "insert into push_subscriptions (endpoint, member_email, p256dh, auth) values ('https://push/2', 'other@aine.test', 'k', 'a')");
  await assert.rejects(as(db, 'authenticated', ME, "insert into push_subscriptions (endpoint, member_email, p256dh, auth) values ('https://push/3', 'other@aine.test', 'k', 'a')"));
  assert.deepEqual((await as(db, 'authenticated', ME, 'select endpoint from push_subscriptions')).rows.map((r) => r.endpoint), ['https://push/1']);
  await as(db, 'authenticated', ME, 'delete from push_subscriptions');
  assert.equal((await db.query('select * from push_subscriptions')).rows.length, 1);
});

test('more than 3 briefs an hour from one email are refused', async () => {
  await from(null);
  for (let i = 0; i < 3; i++) await brief('sam@example.com');
  await assert.rejects(brief('SAM@example.com'), /Too many requests, please try again later/);
  assert.equal((await db.query('select * from enquiries')).rows.length, 3);
});

test('more than 5 briefs an hour from one address are refused, whatever the email', async () => {
  await from('203.0.113.9');
  for (let i = 0; i < 5; i++) await brief(`p${i}@example.com`);
  await assert.rejects(brief('p9@example.com'), /Too many requests/);
  await from('198.51.100.7');
  await brief('p9@example.com');
});

test('with no address header, briefs are limited by email alone', async () => {
  await from(null);
  for (let i = 0; i < 8; i++) await brief(`n${i}@example.com`);
  assert.equal((await db.query('select * from enquiries')).rows.length, 8);
});

test('more than 10 waiting list sign-ups an hour from one address are refused', async () => {
  await from('203.0.113.9');
  for (let i = 0; i < 10; i++) await join(`w${i}@example.com`);
  await assert.rejects(join('w10@example.com'), /Too many requests/);
  assert.equal((await db.query('select * from waitlist')).rows.length, 10);
});

test('the log is private and old entries are cleared', async () => {
  await assert.rejects(as(db, 'anon', null, 'select * from form_log'), /permission denied/);
  await assert.rejects(as(db, 'authenticated', ME, 'select * from form_log'), /permission denied/);
  await db.exec("insert into form_log (kind, key, at) values ('brief-email', 'old', now() - interval '2 days')");
  await from(null);
  await brief('sam@example.com');
  assert.equal((await db.query("select * from form_log where key = 'old'")).rows.length, 0);
});

test('the public can still only call the two forms', async () => {
  for (const t of ['enquiries', 'history', 'files', 'push_subscriptions', 'form_log']) {
    await assert.rejects(as(db, 'anon', null, `select * from ${t}`), /permission denied/, t);
  }
});

test('storage: a private bucket, every action needs a team member', async () => {
  const sql = await readFile('supabase/migrations/0004_storage.sql', 'utf8');
  assert.match(sql, /insert into storage\.buckets[\s\S]*'commission-files'[\s\S]*false/);
  assert.equal((sql.match(/public\.is_member\(\)/g) || []).length, 4);
  for (const op of ['select', 'insert', 'update', 'delete']) assert.match(sql, new RegExp(`for ${op} to authenticated`));
  assert.doesNotMatch(sql, /to anon/);
});
