import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderToday } from '../src/js/views/today.js';
import { renderBoard } from '../src/js/views/board.js';

const now = new Date('2026-12-22T01:00:00Z');
const ago = (d) => new Date(now.getTime() - d * 86400000).toISOString();
const members = [{ email: 'you@aine.test', name: 'You', initials: 'YO' }, { email: 'mm@aine.test', name: 'Your name', initials: 'MM' }];
const records = [
  { id: 'z', client_name: 'Zane', source: 'website', stage: 'maker', created_at: ago(5), last_contact_at: ago(1), shape: 'round', setting: 'solitaire', metal: 'platinum', diamond_type: 'natural', carat: 1.5, owner_email: 'mm@aine.test', maker_due_on: '2026-12-26', next_step: 'Chase the maker for photos', next_step_owner: 'mm@aine.test' },
  { id: 'k', client_name: 'Karim', source: 'referral', stage: 'approved', created_at: ago(20), last_contact_at: ago(2), shape: 'oval', setting: 'halo', metal: '18k-yellow', quote_cents: 520000, diamond_type: 'laboratory-grown', carat: 2 },
  { id: 'b', client_name: 'Bare', source: 'instagram', stage: 'replied', created_at: ago(2), last_contact_at: ago(1.5) },
  { id: 'g', client_name: 'Grace', source: 'website', stage: 'delivered', created_at: ago(60), last_contact_at: ago(4), quote_cents: 450000 },
];
const histories = [
  { enquiry_id: 'z', kind: 'stage', body: 'Moved to With the maker', at: ago(3) },
  { enquiry_id: 'z', kind: 'note', body: 'CAD V2 added.', at: ago(1) },
  { enquiry_id: 'k', kind: 'stage', body: 'Moved to Approved', at: ago(2) },
];
const thumbs = { z: 'data:image/jpeg;base64,ZZZ' };
const html = renderToday({ records, histories, members, now, thumbs, newSinceLastVisit: 0 });

test('approved this month counts Zane, who went straight to the maker, and Karim', () => {
  const figs = [...html.matchAll(/<p class="figure-value"[^>]*>([^<]+)<\/p>/g)].map((m) => m[1]);
  assert.equal(figs[3], '$5,200');
  assert.ok(html.includes('2 commissions · 1 without a quote'));
});

test('every live commission has a card with its CAD, stage, latest news and next step', () => {
  const cards = [...html.matchAll(/<a class="progress-card[^"]*"[\s\S]*?<\/a>/g)].map((m) => m[0]);
  assert.equal(cards.length, 3);
  const zane = cards.find((c) => c.includes('Zane'));
  assert.match(zane, /<img[^>]*src="data:image\/jpeg;base64,ZZZ"/);
  assert.ok(zane.includes('Round · Solitaire · Platinum'));
  assert.ok(zane.includes('With the maker'));
  assert.match(zane, /class="progress-track"[^>]*><span[^>]*style="width:66.7%"/);
  assert.ok(zane.includes('CAD V2 added.'));
  assert.ok(zane.includes('1 day ago'));
  assert.ok(zane.includes('Chase the maker for photos'));
  assert.ok(zane.includes('>MM<'));
  assert.ok(cards[0].includes('Zane'), 'newest activity first');
});

test('a commission with nothing yet still reads cleanly', () => {
  const bare = [...html.matchAll(/<a class="progress-card[^"]*"[\s\S]*?<\/a>/g)].map((m) => m[0]).find((c) => c.includes('Bare'));
  assert.ok(bare.includes('<svg'), 'ring drawing when there is no CAD');
  assert.ok(bare.includes('No news yet'));
  assert.ok(!/undefined|null|NaN/.test(html));
});

test('needs you shows the maker due date with the CAD', () => {
  assert.match(html, /<a class="need-row[\s\S]*?<img[^>]*ZZZ[\s\S]*?Maker due in 4 days/);
});

test('how far we have come, and what people are choosing', () => {
  assert.ok(html.includes('How far we’ve come'));
  assert.match(html, /<p class="far-n">3<\/p><p class="far-label">Commissions approved<\/p>/);
  assert.match(html, /<p class="far-n">\$9,700<\/p><p class="far-label">Approved in total<\/p>/);
  assert.match(html, /<p class="far-n">1<\/p><p class="far-label">Delivered<\/p>/);
  assert.ok(html.includes('What people are choosing'));
  assert.match(html, /Laboratory-grown 1 · Natural 1/);
  assert.ok(html.includes('Average 1.75 carats'));
});

test('offline, the saved thumbnail still shows', () => {
  const off = renderToday({ records, histories, members, now, thumbs, newSinceLastVisit: 0, offline: true });
  assert.ok(off.includes('ZZZ'));
});

test('the board card shows the newest CAD', () => {
  const b = renderBoard({ records, histories, members, now, thumbs });
  assert.match(b, /<article class="card[^"]*"[^>]*data-id="z"[\s\S]*?<img class="card-cad"[^>]*ZZZ/);
  assert.doesNotMatch(b, /Your name/);
});
