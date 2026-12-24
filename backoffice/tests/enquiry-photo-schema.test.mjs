import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { freshDb, as } from './db-helpers.mjs';

// What Supabase Storage provides, enough for the rules in 0007.
const STORAGE_STUB = `
create schema storage;
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated;
grant insert, select on storage.objects to anon, authenticated;
`;

const ID = '3f2b8c1e-9a4d-4b6e-8f10-2c3d4e5f6a7b';
const PHOTO = `inspiration/${ID}.jpg`;
let db;
beforeEach(async () => {
  db = await freshDb(['0001_back_office.sql', '0002_waitlist.sql', '0003_v1_5.sql']);
  await db.exec(STORAGE_STUB);
  await db.exec(await readFile('supabase/migrations/0007_enquiry_photo.sql', 'utf8'));
});

const upload = (name) => as(db, 'anon', null, "insert into storage.objects (bucket_id, name) values ('commission-files', $1)", [name]);
const brief = (extra) => as(db, 'anon', null, 'select submit_brief($1::jsonb) as id', [JSON.stringify({ name: 'Zane', email: 'zane@test.com', ...extra })]);

test('the public can add a photo only under inspiration/, named by a random id', async () => {
  await upload(PHOTO);
  await assert.rejects(upload('cad/anything.jpg'));
  await assert.rejects(upload('inspiration/../cad/x.jpg'));
  await assert.rejects(upload(`inspiration/${ID}.pdf`));
  await assert.rejects(as(db, 'anon', null, "insert into storage.objects (bucket_id, name) values ('other', $1)", [PHOTO]));
});

test('the public cannot see any stored file, including its own photo', async () => {
  await upload(PHOTO);
  assert.equal((await as(db, 'anon', null, 'select * from storage.objects')).rows.length, 0);
});

test('a brief with a photo it uploaded opens a commission with the photo attached', async () => {
  await upload(PHOTO);
  const id = (await brief({ shape: 'oval', metal: '14k-yellow', setting: 'bezel', date: 'Within 3 months', photo: PHOTO })).rows[0].id;
  const rec = (await db.query('select shape, metal, setting, occasion_date, source, stage from enquiries where id = $1', [id])).rows[0];
  assert.deepEqual(rec, { shape: 'oval', metal: '14k-yellow', setting: 'bezel', occasion_date: 'Within 3 months', source: 'website', stage: 'enquiry' });
  const files = (await db.query('select kind, path, uploaded_by from files where enquiry_id = $1', [id])).rows;
  assert.deepEqual(files, [{ kind: 'inspiration', path: PHOTO, uploaded_by: 'website' }]);
  const hist = (await db.query('select body from history where enquiry_id = $1', [id])).rows.map((r) => r.body);
  assert.deepEqual(hist, ['Brief received from the website, with a photo.']);
});

test('a brief without a photo still works as before', async () => {
  const id = (await brief({ shape: 'round' })).rows[0].id;
  assert.equal((await db.query('select count(*)::int as n from files where enquiry_id = $1', [id])).rows[0].n, 0);
  assert.deepEqual((await db.query('select body from history where enquiry_id = $1', [id])).rows.map((r) => r.body), ['Brief received from the website.']);
});

test('a photo that was never uploaded, is badly named, or is already used is refused', async () => {
  await assert.rejects(brief({ photo: PHOTO }), /photo/);
  await assert.rejects(brief({ photo: 'cad/x.jpg' }), /photo/);
  await upload(PHOTO);
  await brief({ photo: PHOTO });
  await assert.rejects(as(db, 'anon', null, 'select submit_brief($1::jsonb)', [JSON.stringify({ name: 'Other', email: 'other@test.com', photo: PHOTO })]), /photo/);
});

test('file kinds now include inspiration, and still nothing else', async () => {
  const r = await as(db, 'authenticated', 'you@aine.test', "insert into enquiries (client_name, source) values ('Z', 'other') returning id");
  await as(db, 'authenticated', 'you@aine.test', "insert into files (enquiry_id, kind, path) values ($1, 'inspiration', 'p')", [r.rows[0].id]);
  await assert.rejects(as(db, 'authenticated', 'you@aine.test', "insert into files (enquiry_id, kind, path) values ($1, 'video', 'p')", [r.rows[0].id]));
});
