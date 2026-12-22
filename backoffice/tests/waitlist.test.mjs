import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderWaitlist, waitlistCsv } from '../src/js/views/waitlist.js';
import { parseRoute } from '../src/js/router.js';
import { renderNav } from '../src/js/views/nav.js';
import { createData } from '../src/js/data.js';
import { createCache } from '../src/js/cache.js';
import { fakeClient } from './fake-client.mjs';

const list = [
  { email: 'old@example.com', joined_at: '2026-12-01T00:00:00Z' },
  { email: 'new<b>@example.com', joined_at: '2026-12-20T00:00:00Z' },
];

test('the snapshot carries the waiting list', async () => {
  const data = createData({ client: fakeClient({ members: [], waitlist: list }), cache: createCache('memory'), isOnline: () => true, actor: () => 'you@aine.test' });
  const out = await data.load();
  assert.equal(out.waitlist.length, 2);
});

test('an older database with no waiting list still loads', async () => {
  const client = fakeClient({ members: [] });
  const from = client.from;
  client.from = (t) => (t === 'waitlist' ? { select: () => ({ order: () => Promise.resolve({ data: null, error: { message: 'relation "waitlist" does not exist' } }) }) } : from(t));
  const data = createData({ client, cache: createCache('memory'), isOnline: () => true, actor: () => 'you@aine.test' });
  const out = await data.load();
  assert.equal(out.offline, false);
  assert.deepEqual(out.waitlist, []);
});

test('route and menu link', () => {
  assert.deepEqual(parseRoute('#waitlist'), { name: 'waitlist' });
  const nav = renderNav({ route: { name: 'waitlist' }, member: null, members: [], online: true });
  assert.match(nav, /href="#waitlist"[^>]*aria-current="page"[^>]*>Waiting list</);
});

test('the screen counts, lists newest first, escapes, and offers a download', () => {
  const html = renderWaitlist({ waitlist: list });
  assert.ok(html.includes('2 people waiting'));
  assert.ok(html.indexOf('new&lt;b&gt;@example.com') < html.indexOf('old@example.com'));
  assert.ok(html.includes('data-action="download-waitlist"'));
  assert.ok(renderWaitlist({ waitlist: [list[0]] }).includes('One person waiting'));
  const empty = renderWaitlist({ waitlist: [] });
  assert.ok(empty.includes('Nobody yet'));
  assert.ok(!empty.includes('data-action="download-waitlist"'));
});

test('the CSV is ready for Resend', () => {
  assert.equal(
    waitlistCsv([{ email: 'a@b.co', joined_at: '2026-12-20T00:00:00Z' }, { email: 'odd,"x"@b.co', joined_at: '2026-12-21T00:00:00Z' }]),
    'email,joined_at\na@b.co,2026-12-20T00:00:00Z\n"odd,""x""@b.co",2026-12-21T00:00:00Z\n',
  );
});
