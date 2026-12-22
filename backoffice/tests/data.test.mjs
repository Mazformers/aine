import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createData, OfflineError, OfflineEmptyError } from '../src/js/data.js';
import { createCache } from '../src/js/cache.js';
import { fakeClient } from './fake-client.mjs';

const seed = {
  members: [{ email: 'you@aine.test', name: 'You', initials: 'YO' }],
  enquiries: [{ id: 'e1', client_name: 'Priya & Tom', source: 'website', stage: 'render', created_at: '2026-12-11T00:00:00Z' }],
  history: [],
};

function setup({ online = true } = {}) {
  const client = fakeClient(seed);
  const cache = createCache('memory');
  const state = { online };
  const data = createData({
    client, cache,
    isOnline: () => state.online,
    actor: () => 'you@aine.test',
    now: () => new Date('2026-12-22T01:00:00Z'),
  });
  return { client, cache, state, data };
}

test('loading online keeps a copy for offline', async () => {
  const { data, cache } = setup();
  const out = await data.load();
  assert.equal(out.offline, false);
  assert.equal(out.records.length, 1);
  assert.equal(out.members.length, 1);
  const snap = await cache.read();
  assert.equal(snap.records[0].client_name, 'Priya & Tom');
  assert.equal(snap.syncedAt, '2026-12-22T01:00:00.000Z');
});

test('offline, it shows the copy', async () => {
  const { data, state, client } = setup();
  await data.load();
  state.online = false;
  const before = client.calls.length;
  const out = await data.load();
  assert.equal(out.offline, true);
  assert.equal(out.records.length, 1);
  assert.equal(out.syncedAt, '2026-12-22T01:00:00.000Z');
  assert.equal(client.calls.length, before, 'no network calls while offline');
});

test('a failed network call falls back to the copy', async () => {
  const { data, client } = setup();
  await data.load();
  client.fail();
  const out = await data.load();
  assert.equal(out.offline, true);
  assert.equal(out.records.length, 1);
});

test('offline before the first sync says so', async () => {
  const { data } = setup({ online: false });
  await assert.rejects(data.load(), OfflineEmptyError);
});

test('no change can be made offline', async () => {
  const { data, state, client } = setup();
  await data.load();
  state.online = false;
  const before = client.calls.length;
  const writes = [
    () => data.addEnquiry({ client_name: 'New', source: 'instagram' }),
    () => data.logContact('e1', 'Called'),
    () => data.moveStage('e1', 'approved'),
    () => data.addNote('e1', 'Note'),
    () => data.update('e1', { phone: '1' }),
    () => data.closeEnquiry('e1', 'Went elsewhere'),
    () => data.recordPayment('e1', 'deposit', 395000, '2026-12-22'),
  ];
  for (const w of writes) await assert.rejects(w(), OfflineError);
  assert.equal(client.calls.length, before);
});

test('two changes to one record keep both history entries and the later stage', async () => {
  const { data } = setup();
  await data.load();
  await data.moveStage('e1', 'approved');
  const out = await data.logContact('e1', 'Rang to confirm the deposit.');
  const rec = out.records.find((r) => r.id === 'e1');
  assert.equal(rec.stage, 'approved');
  assert.equal(rec.last_contact_at, '2026-12-22T01:00:00.000Z');
  const hist = out.histories.filter((h) => h.enquiry_id === 'e1');
  assert.deepEqual(hist.map((h) => [h.kind, h.body, h.actor]), [
    ['stage', 'Moved to Approved', 'you@aine.test'],
    ['contact', 'Rang to confirm the deposit.', 'you@aine.test'],
  ]);
});

test('adding, closing and payments write the record and the history', async () => {
  const { data } = setup();
  let out = await data.addEnquiry({ client_name: 'J. Carter', source: 'instagram' });
  const added = out.records.find((r) => r.client_name === 'J. Carter');
  assert.equal(added.stage, 'enquiry');
  assert.ok(out.histories.some((h) => h.enquiry_id === added.id && h.kind === 'created'));
  out = await data.recordPayment('e1', 'deposit', 395000, '2026-12-22');
  assert.equal(out.records.find((r) => r.id === 'e1').deposit_paid_on, '2026-12-22');
  assert.ok(out.histories.some((h) => h.kind === 'payment' && h.body === 'Deposit of $3,950 paid on 2026-12-22.'));
  out = await data.closeEnquiry('e1', 'Went with a mined stone elsewhere');
  const e1 = out.records.find((r) => r.id === 'e1');
  assert.equal(e1.stage, 'closed');
  assert.equal(e1.closed_reason, 'Went with a mined stone elsewhere');
});

test('signing out empties the copy', async () => {
  const { data, cache } = setup();
  await data.load();
  await data.signOutClear();
  assert.equal(await cache.read(), null);
});

test('the offline copy remembers whose it is, so the app opens offline after sign-in has lapsed', async () => {
  const { data, cache } = setup();
  assert.equal(await data.cachedIdentity(), null);
  await data.load();
  assert.equal((await cache.read()).me, 'you@aine.test');
  assert.equal(await data.cachedIdentity(), 'you@aine.test');
  await data.signOutClear();
  assert.equal(await data.cachedIdentity(), null);
});
