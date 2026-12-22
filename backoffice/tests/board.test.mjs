import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderBoard } from '../src/js/views/board.js';

const now = new Date('2026-12-22T01:00:00Z');
const ago = (d) => new Date(now.getTime() - d * 86400000).toISOString();
const members = [{ email: 'you@aine.test', name: 'You', initials: 'YO' }];
const records = [
  { id: 'a', client_name: 'Sam', source: 'website', stage: 'enquiry', created_at: ago(1), owner_email: 'you@aine.test', guide_range: '$6,950 to $9,600 AUD' },
  { id: 'b', client_name: 'Priya', source: 'website', stage: 'render', created_at: ago(20), last_contact_at: ago(6), quote_cents: 790000 },
  { id: 'c', client_name: 'Grace', source: 'referral', stage: 'delivered', created_at: ago(60), last_contact_at: ago(40) },
  { id: 'd', client_name: 'Gone', source: 'email', stage: 'closed', created_at: ago(9) },
  { id: 'e', client_name: 'Noor', source: 'email', stage: 'render', created_at: ago(3), last_contact_at: ago(1), owner_email: 'you@aine.test' },
];
const cards = (html) => [...html.matchAll(/data-id="([^"]+)"/g)].map((m) => m[1]);

test('every board stage gets a column with its count', () => {
  const html = renderBoard({ records, members, now, filter: 'all', me: 'you@aine.test' });
  assert.equal((html.match(/data-stage="/g) || []).length, 7);
  assert.match(html, /data-stage="render"[\s\S]*?<span class="column-count">2<\/span>/);
  assert.match(html, /data-stage="replied"[\s\S]*?<span class="column-count">0<\/span>/);
});

test('closed records never appear, and delivered is never rust', () => {
  const html = renderBoard({ records, members, now, filter: 'all', me: 'you@aine.test' });
  assert.ok(!cards(html).includes('d'));
  assert.match(html, /class="card card-quiet[^"]*"[^>]*data-id="b"/);
  assert.doesNotMatch(html, /class="card card-quiet[^"]*"[^>]*data-id="c"/);
});

test('filters: mine and gone quiet', () => {
  assert.deepEqual(cards(renderBoard({ records, members, now, filter: 'mine', me: 'you@aine.test' })).sort(), ['a', 'e']);
  assert.deepEqual(cards(renderBoard({ records, members, now, filter: 'quiet', me: 'you@aine.test' })), ['b']);
});

test('cards open the record and offer a Move to menu that writes', () => {
  const html = renderBoard({ records, members, now, filter: 'all', me: 'you@aine.test' });
  assert.ok(html.includes('href="#client/b"'));
  assert.match(html, /<label[^>]*for="move-b"[^>]*>Move to<\/label>/);
  assert.match(html, /<select id="move-b" data-move="b" data-write>/);
  assert.ok(html.includes('$7,900'));
  assert.ok(html.includes('6 days'));
  assert.match(html, /aria-pressed="true"[^>]*data-filter="all"|data-filter="all"[^>]*aria-pressed="true"/);
});
