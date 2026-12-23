import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pushSupported, subscribe, unsubscribe, keyBytes } from '../src/js/push.js';
import { renderNav } from '../src/js/views/nav.js';
import { fakeClient } from './fake-client.mjs';

const fn = await readFile('supabase/functions/notify-brief/index.ts', 'utf8');
// The message rules sit between two markers in the function, in plain JavaScript, so they can be tested here.
const block = fn.split('// --- message start ---')[1].split('// --- message end ---')[0];
const briefMessage = new Function(`${block}; return briefMessage;`)();

test('the alert shows a first name and the piece, never contact details', () => {
  const rec = { id: 'e1', client_name: 'Zane Haddad', email: 'zane@x.com', phone: '0400', notes: 'secret', shape: 'Round', setting: 'Solitaire', metal: 'Platinum' };
  const m = briefMessage(rec, 'https://office.aineandco.com/');
  assert.equal(m.title, 'New brief');
  assert.equal(m.body, 'Zane · Round Solitaire');
  assert.equal(m.url, 'https://office.aineandco.com/#client/e1');
  assert.equal(m.subject, 'New brief from Zane');
  for (const part of [m.body, m.text, m.html, m.subject]) assert.doesNotMatch(part, /zane@x\.com|0400|secret|Haddad/);
  assert.ok(m.html.includes('https://office.aineandco.com/#client/e1'));
});

test('with no choices, the alert is just the first name; "Not sure" is left out', () => {
  assert.equal(briefMessage({ id: 'e2', client_name: ' Mia ', shape: 'Not sure', setting: '' }, 'https://o/').body, 'Mia');
  assert.equal(briefMessage({ id: 'e3', client_name: '<b>Kim</b>' }, 'https://o/').html.includes('<b>Kim'), false);
});

test('the function checks the shared secret first and only acts on new website briefs', () => {
  assert.ok(fn.indexOf("req.headers.get('x-webhook-secret')") < fn.indexOf('createClient('), 'secret checked before anything else');
  assert.match(fn, /status: 401/);
  assert.match(fn, /payload\.type !== 'INSERT' \|\| payload\.table !== 'enquiries' \|\| record\?\.source !== 'website'/);
  assert.match(fn, /Deno\.env\.get\('WEBHOOK_SECRET'\)/);
  assert.match(fn, /Deno\.env\.get\('RESEND_API_KEY'\)/);
  assert.match(fn, /Deno\.env\.get\('VAPID_PRIVATE_KEY'\)/);
  assert.match(fn, /no-reply@mail\.aineandco\.com/);
  assert.match(fn, /statusCode === 404 \|\| err\?\.statusCode === 410/);
  assert.doesNotMatch(fn, /sb_secret_|service_role.*=.*['"]ey/);
});

test('the service worker shows the alert and opens the commission when tapped', async () => {
  const sw = await readFile('src/sw.js', 'utf8');
  assert.match(sw, /addEventListener\('push'/);
  assert.match(sw, /showNotification\(/);
  assert.match(sw, /addEventListener\('notificationclick'/);
  assert.match(sw, /clients\.openWindow\(/);
});

test('alerts are offered only where the browser can do them and a key is set', () => {
  const win = { navigator: { serviceWorker: {} }, PushManager: function () {}, Notification: function () {} };
  assert.equal(pushSupported(win), true);
  assert.equal(pushSupported({ navigator: {}, Notification: function () {} }), false);
  const members = [{ email: 'you@aine.test', name: 'You', initials: 'YO' }];
  const base = { route: { name: 'today' }, member: members[0], members, online: true, syncedAt: null };
  assert.doesNotMatch(renderNav({ ...base, alerts: { supported: false, on: false } }), /alerts/);
  assert.match(renderNav({ ...base, alerts: { supported: true, on: false } }), /data-action="alerts-on"[^>]*data-write[^>]*>Turn on alerts</);
  assert.match(renderNav({ ...base, alerts: { supported: true, on: true } }), /data-action="alerts-off"[^>]*>Alerts on</);
});

test('turning alerts on saves this device for the signed-in member; off removes it', async () => {
  const client = fakeClient({ push_subscriptions: [] });
  const sub = { endpoint: 'https://push/abc', toJSON: () => ({ endpoint: 'https://push/abc', keys: { p256dh: 'P', auth: 'A' } }), unsubscribe: async () => true };
  const registration = { pushManager: { subscribe: async (o) => { assert.equal(o.userVisibleOnly, true); assert.ok(o.applicationServerKey instanceof Uint8Array); return sub; }, getSubscription: async () => sub } };
  await subscribe({ registration, client, me: 'you@aine.test', key: 'BOr8', permission: async () => 'granted' });
  assert.deepEqual(client.tables.push_subscriptions.map((r) => [r.endpoint, r.member_email, r.p256dh, r.auth]), [['https://push/abc', 'you@aine.test', 'P', 'A']]);
  await unsubscribe({ registration, client });
  assert.equal(client.tables.push_subscriptions.length, 0);
  await assert.rejects(subscribe({ registration, client, me: 'you@aine.test', key: 'BOr8', permission: async () => 'denied' }), /notifications are blocked/i);
});

test('the public key turns into bytes', () => {
  assert.deepEqual([...keyBytes('AQID')], [1, 2, 3]);
  assert.deepEqual([...keyBytes('-_8')], [251, 255]);
});
