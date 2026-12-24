import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderClient } from '../src/js/views/client.js';
import { renderNew } from '../src/js/views/new.js';
import { renderClosed } from '../src/js/views/closed.js';
import { ringDrawing } from '../src/js/ring-drawing.js';
import { parseBrief } from '../src/js/brief-parse.js';
import { TAB_SAMPLE } from './samples.mjs';

const now = new Date('2026-12-22T01:00:00Z');
const members = [{ email: 'you@aine.test', name: 'You', initials: 'YO' }, { email: 'pa@aine.test', name: 'Partner', initials: 'PA' }];
const base = { id: 'p1', client_name: 'Priya & Tom', source: 'website', stage: 'render', segment: 'B', created_at: '2026-12-11T00:00:00Z', shape: 'Emerald', setting: 'Three stone', metal: 'Platinum', quote_cents: 790000, owner_email: 'pa@aine.test' };
const history = [
  { id: 'h1', enquiry_id: 'p1', at: '2026-12-11T00:00:00Z', kind: 'created', actor: 'website', body: 'Brief received from the website.' },
  { id: 'h2', enquiry_id: 'p1', at: '2026-12-16T00:00:00Z', kind: 'contact', actor: 'pa@aine.test', body: 'Render sent <b>three angles</b>.' },
];

test('the record leads with the client, the piece and the next stage', () => {
  const html = renderClient({ rec: base, history, members, now });
  assert.ok(html.includes('Priya &amp; Tom'));
  assert.match(html, /data-move-next="approved"[^>]*>Move to Approved</);
  assert.ok(html.includes('Emerald · Three stone · Platinum'));
  assert.ok(html.includes('<svg'));
});

test('no Move to on a delivered record', () => {
  const html = renderClient({ rec: { ...base, stage: 'delivered' }, history, members, now });
  assert.ok(!html.includes('data-move-next'));
});

test('history is newest first, escaped, with who did it', () => {
  const html = renderClient({ rec: base, history, members, now });
  assert.ok(html.indexOf('Render sent') < html.indexOf('Brief received'));
  assert.ok(html.includes('Render sent &lt;b&gt;three angles&lt;/b&gt;.'));
  assert.ok(html.includes('>PA<'));
});

test('empty brief and unpaid money read plainly', () => {
  const bare = { id: 'x', client_name: 'J. Carter', source: 'instagram', stage: 'enquiry', created_at: '2026-12-21T00:00:00Z' };
  const html = renderClient({ rec: bare, history: [], members, now });
  assert.ok(html.includes('No brief yet'));
  assert.ok(html.includes('Not paid'));
  assert.ok(html.includes('No history yet'));
  assert.ok(!/undefined|null|NaN/.test(html));
});

test('every form that writes is marked so it switches off offline', () => {
  const html = renderClient({ rec: base, history, members, now });
  for (const form of ['contact', 'note', 'payment', 'details', 'close']) assert.match(html, new RegExp(`data-form="${form}" data-id="p1"`));
  const submits = html.match(/type="submit"[^>]*/g);
  assert.ok(submits.length >= 5);
  for (const s of submits) assert.match(s, /data-write/);
});

test('the ring drawing follows the shape and setting', () => {
  assert.equal((ringDrawing({ shape: 'Emerald', setting: 'Three stone' }).match(/<circle/g) || []).length, 2);
  assert.equal((ringDrawing({ shape: 'Oval', setting: 'Solitaire' }).match(/<circle/g) || []).length, 0);
  assert.match(ringDrawing({}), /role="img"/);
});

test('a pasted website brief fills the new enquiry form', () => {
  const html = renderNew({ draft: { ...parseBrief(TAB_SAMPLE), source: 'website' }, members, me: 'you@aine.test' });
  assert.match(html, /name="client_name"[^>]*value="Sam Haddad"/);
  assert.match(html, /<select id="n-shape" name="shape">[\s\S]*?<option value="oval" selected>Oval<\/option>/);
  assert.match(html, /<select id="n-setting" name="setting">[\s\S]*?<option value="hidden-halo" selected>Hidden halo<\/option>/);
  assert.match(html, /<select id="n-metal" name="metal">[\s\S]*?<option value="18k-yellow" selected>18K yellow gold<\/option>/);
  assert.match(html, /<select id="n-diamond_type" name="diamond_type">/);
  assert.match(html, /<select id="n-band" name="band">/);
  assert.match(html, /<select id="n-size" name="size">/);
  assert.match(html, /<option value="website" selected>/);
  assert.match(html, /<option value="you@aine.test" selected>/);
  assert.match(html, /data-paste/);
  assert.ok(renderNew({ draft: { client_name: '"><script>' }, members, me: '' }).includes('value="&quot;&gt;&lt;script&gt;"'));
});

test('closed list, newest first', () => {
  const html = renderClosed({ records: [
    { id: 'a', client_name: 'Older', stage: 'closed', closed_reason: 'Budget', updated_at: '2026-12-01T00:00:00Z' },
    { id: 'b', client_name: 'Newer', stage: 'closed', closed_reason: 'Went elsewhere', updated_at: '2026-12-20T00:00:00Z' },
    { id: 'c', client_name: 'Open', stage: 'render', updated_at: '2026-12-21T00:00:00Z' },
  ] });
  assert.ok(html.indexOf('Newer') < html.indexOf('Older'));
  assert.ok(!html.includes('>Open<'));
  assert.ok(renderClosed({ records: [] }).includes('Nothing closed yet.'));
});

test('Log a contact stays on the record', () => {
  const html = renderClient({ rec: base, history, members, now });
  for (const [, h] of html.matchAll(/href="(#[^"]*)"/g)) assert.match(h, /^#(today|board|new|closed|client\/.+)$/, `${h} would leave the record`);
  assert.match(html, /data-action="focus-contact"/);
});

test('a photo the client sent opens from their brief', () => {
  const files = [{ id: 'f9', enquiry_id: 'p1', kind: 'inspiration', path: 'inspiration/abc.jpg', uploaded_at: '2026-12-11T00:00:00Z' }];
  const html = renderClient({ rec: base, history, members, now, files });
  assert.match(html, /id="brief"[\s\S]*data-action="open-file" data-path="inspiration\/abc\.jpg">Open the photo they sent</);
  assert.doesNotMatch(html, /No brief yet/);
  assert.doesNotMatch(renderClient({ rec: base, history, members, now }), /photo they sent/);
});
