import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderToday, greeting, summaryLine } from '../src/js/views/today.js';
import { renderNav } from '../src/js/views/nav.js';

const now = new Date('2026-12-22T01:00:00Z'); // 12pm in Sydney
const ago = (d) => new Date(now.getTime() - d * 86400000).toISOString();
const members = [{ email: 'you@aine.test', name: 'You', initials: 'YO' }, { email: 'pa@aine.test', name: 'Partner', initials: 'PA' }];
const records = [
  { id: 'a', client_name: 'Sam Haddad', source: 'website', stage: 'enquiry', created_at: ago(1), shape: 'Oval', setting: 'Hidden halo', metal: '18K yellow gold', owner_email: 'you@aine.test' },
  { id: 'b', client_name: '<img src=x onerror=alert(1)>', source: 'instagram', stage: 'render', created_at: ago(20), last_contact_at: ago(6), owner_email: 'pa@aine.test', segment: 'B' },
  { id: 'c', client_name: 'Noor', source: 'referral', stage: 'maker', created_at: ago(30), last_contact_at: ago(2), maker_due_on: '2027-01-14', quote_cents: 520000, segment: 'A' },
  { id: 'd', client_name: 'Grace', source: 'website', stage: 'delivered', created_at: ago(60), last_contact_at: ago(40) },
];
const histories = [{ enquiry_id: 'c', kind: 'stage', body: 'Moved to Approved', at: ago(3) }];

test('greeting follows the time in Sydney', () => {
  assert.equal(greeting(new Date('2026-12-21T20:00:00Z')), 'Good morning.'); // 7am
  assert.equal(greeting(now), 'Good afternoon.');
  assert.equal(greeting(new Date('2026-12-22T09:00:00Z')), 'Good evening.'); // 8pm
});

test('the summary line reads naturally', () => {
  assert.equal(summaryLine(3, 2), 'Three people are waiting on a reply. Two briefs came in since you last looked.');
  assert.equal(summaryLine(1, 1), 'One person is waiting on a reply. One brief came in since you last looked.');
  assert.equal(summaryLine(0, 0), 'Nobody is waiting on a reply. No new briefs since you last looked.');
  assert.equal(summaryLine(12, 0), '12 people are waiting on a reply. No new briefs since you last looked.');
});

test('needs you today lists quiet and new records, escaped', () => {
  const html = renderToday({ records, histories, members, now, newSinceLastVisit: 1 });
  assert.ok(html.includes('Quiet for 6 days'));
  assert.ok(html.includes('New brief'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('href="#client/a"'));
  assert.ok(html.includes('Oval · Hidden halo · 18K yellow gold'));
});

test('the four figures match the records', () => {
  const html = renderToday({ records, histories, members, now, newSinceLastVisit: 1 });
  const figs = [...html.matchAll(/<p class="figure-value"[^>]*>([^<]+)<\/p>/g)].map((m) => m[1]);
  assert.deepEqual(figs, ['2', '1', '1', '$5,200']);
  assert.ok(html.includes('Next due 14 January'));
  assert.match(html, /class="figure[^"]*glow/);
});

test('an empty back office has a clear start and no broken numbers', () => {
  const html = renderToday({ records: [], histories: [], members, now, newSinceLastVisit: 0 });
  assert.ok(html.includes('No enquiries yet. Add the first one.'));
  assert.ok(!/NaN|undefined|null/.test(html));
  assert.ok(!html.includes('glow'));
});

test('the menu marks the screen you are on and carries sign-out and sync', () => {
  const html = renderNav({ route: { name: 'board' }, member: members[0], members, online: true, syncedAt: now.toISOString() });
  assert.match(html, /href="#board"[^>]*aria-current="page"/);
  assert.ok(html.includes('data-action="sign-out"'));
  assert.match(html, /data-action="sync"[^>]*data-write/);
  assert.ok(html.includes('PA'));
});
