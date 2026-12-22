import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BRIEF_ENDPOINT } from '../src/js/config.js';
import { validateAbout, buildBrief, createSender, SEND_ERROR } from '../src/js/builder/brief.js';
import { createBuilder } from '../src/js/builder/state.js';

test('briefs go to the test address for now', () => {
  assert.equal(BRIEF_ENDPOINT, 'https://formsubmit.co/test@test.com');
});

test('name and a real-looking email are required', () => {
  assert.deepEqual(validateAbout({ name: '', email: 'x' }), ['Please tell us your name.', 'Please check your email address.']);
  assert.deepEqual(validateAbout({ name: 'Sam', email: 'sam@example.com' }), []);
});

test('the brief carries labels, not sure, and the guide range', () => {
  const b = createBuilder({ shape: 'oval', setting: 'halo' });
  b.choose('size', 'unsure');
  b.setAbout({ name: 'Sam', email: 'sam@example.com', wearsNow: 'Fine gold chains' });
  const f = buildBrief(b.state());
  assert.equal(f._subject, 'New AÏNE brief from Sam');
  assert.equal(f.shape, 'Oval');
  assert.equal(f.size, 'Not sure');
  assert.equal(f.band, 'Not sure');
  assert.equal(f.wears_now, 'Fine gold chains');
  assert.match(f.guide_range, /^\$[\d,]+ to \$[\d,]+ AUD$/);
  assert.equal(f._template, 'table');
  assert.equal(f._captcha, 'false');
});

test('a failed send keeps going and says so', async () => {
  const sender = createSender(() => Promise.reject(new Error('offline')), { supabaseUrl: '', anonKey: '' });
  assert.deepEqual(await sender.send({}), { ok: false, error: SEND_ERROR });
  const bad = createSender(() => Promise.resolve({ ok: false, status: 500 }));
  assert.equal((await bad.send({})).ok, false);
});

test('pressing send twice sends once (email only)', async () => {
  let calls = 0;
  let release;
  const emailOnly = { supabaseUrl: 'https://YOUR-PROJECT.supabase.co', anonKey: 'YOUR-ANON-KEY' };
  const sender = createSender(() => { calls++; return new Promise((r) => { release = r; }); }, emailOnly);
  const a = sender.send({ name: 'Sam' });
  const b = sender.send({ name: 'Sam' });
  assert.equal(sender.sending, true);
  release({ ok: true, status: 200 });
  assert.deepEqual(await a, { ok: true });
  assert.equal(a, b);
  assert.equal(calls, 1);
  assert.equal(sender.sending, false);
});

const SB = { supabaseUrl: 'https://abc.supabase.co', anonKey: 'anon-123' };
const fields = { _subject: 'New AÏNE brief from Sam', name: 'Sam', email: 'sam@x.test', shape: 'Oval', _template: 'table', _captcha: 'false' };

test('briefs also go to the back office once it is set up', async () => {
  const seen = [];
  const sender = createSender((url, opts) => { seen.push([url, opts]); return Promise.resolve({ ok: true }); }, SB);
  assert.deepEqual(await sender.send(fields), { ok: true });
  assert.equal(seen.length, 2);
  const [url, opts] = seen.find(([u]) => u.includes('supabase'));
  assert.equal(url, 'https://abc.supabase.co/rest/v1/rpc/submit_brief');
  assert.equal(opts.headers.apikey, 'anon-123');
  assert.equal(opts.headers.Authorization, undefined, 'publishable keys go in the apikey header only');
  assert.deepEqual(JSON.parse(opts.body), { payload: { name: 'Sam', email: 'sam@x.test', shape: 'Oval' } });
});

test('the back office is skipped while its address is a placeholder', async () => {
  const seen = [];
  const sender = createSender((url) => { seen.push(url); return Promise.resolve({ ok: true }); }, { supabaseUrl: 'https://YOUR-PROJECT.supabase.co', anonKey: 'YOUR-ANON-KEY' });
  await sender.send(fields);
  assert.equal(seen.length, 1);
  assert.ok(seen[0].includes('formsubmit'));
});

test('one of the two arriving is enough', async () => {
  const emailDown = createSender((url) => Promise.resolve({ ok: url.includes('supabase') }), SB);
  assert.deepEqual(await emailDown.send(fields), { ok: true });
  const bothDown = createSender(() => Promise.reject(new Error('offline')), SB);
  assert.deepEqual(await bothDown.send(fields), { ok: false, error: SEND_ERROR });
});

test('pressing send twice still sends each once', async () => {
  let calls = 0;
  let release = [];
  const sender = createSender(() => { calls++; return new Promise((r) => { release.push(r); }); }, SB);
  const a = sender.send(fields);
  const b = sender.send(fields);
  assert.equal(a, b);
  assert.equal(calls, 2);
  release.forEach((r) => r({ ok: true }));
  assert.deepEqual(await a, { ok: true });
});

test('the website is connected to the back office with a publishable key', async () => {
  const cfg = await import('../src/js/config.js');
  assert.match(cfg.SUPABASE_URL, /^https:\/\/[a-z0-9]{20}\.supabase\.co$/);
  assert.match(cfg.SUPABASE_ANON_KEY, /^sb_publishable_/);
});
