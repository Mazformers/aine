import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderClient } from '../src/js/views/client.js';
import { notesWithLegacy } from '../src/js/views/client.js';

const now = new Date('2026-12-22T01:00:00Z');
const members = [{ email: 'you@aine.test', name: 'You', initials: 'YO' }, { email: 'mm@aine.test', name: 'Your name', initials: 'MM' }];
const rec = { id: 'z1', client_name: 'Zane', source: 'website', stage: 'maker', created_at: '2026-12-11T00:00:00Z', shape: 'Round Natural Diamond', setting: 'solitaire', metal: 'platinum', owner_email: 'mm@aine.test', carat: '1.52', colour: 'e', clarity: 'vs1', ring_size: 'N.5', notes: 'Loves vintage.' };
const files = [
  { id: 'f1', enquiry_id: 'z1', kind: 'cad', version: 1, path: 'z1/cad/v1.jpg', thumb_path: 'z1/cad/v1-thumb.jpg', uploaded_at: '2026-12-15T00:00:00Z' },
  { id: 'f2', enquiry_id: 'z1', kind: 'cad', version: 2, path: 'z1/cad/v2.jpg', thumb_path: 'z1/cad/v2-thumb.jpg', uploaded_at: '2026-12-20T00:00:00Z' },
  { id: 'f3', enquiry_id: 'z1', kind: 'report', path: 'z1/report/1.pdf', uploaded_at: '2026-12-21T00:00:00Z' },
];
const render = (o = {}) => renderClient({ rec, history: [], members, now, files, thumb: 'data:image/jpeg;base64,AAA', ...o });

test('the newest CAD leads, with its version and date, and earlier versions below', () => {
  const html = render();
  assert.match(html, /<img[^>]*class="cad-main"[^>]*data-cad-path="z1\/cad\/v2.jpg"/);
  assert.match(html, /src="data:image\/jpeg;base64,AAA"/);
  assert.ok(html.includes('V2 · 20 Dec'));
  assert.match(html, /data-action="show-cad" data-version="1"/);
  assert.match(html, /data-action="remove-file" data-file="f2"[^>]*data-write/);
  assert.doesNotMatch(html, /<svg[^>]*class="ring/);
});

test('with no CAD, the ring drawing stays and Add CAD is offered', () => {
  const html = render({ files: [], thumb: undefined });
  assert.ok(html.includes('<svg'));
  assert.match(html, /<input[^>]*type="file"[^>]*accept="image\/\*"[^>]*multiple[^>]*data-upload="cad"[^>]*data-write/);
  assert.ok(html.includes('Add CAD'));
});

test('a chosen earlier version shows large', () => {
  const html = render({ shownVersion: 1 });
  assert.match(html, /class="cad-main"[^>]*data-cad-path="z1\/cad\/v1.jpg"/);
  assert.ok(html.includes('V1 · 15 Dec'));
});

test('the stone and setting read as labels, with old text shown as written', () => {
  const html = render();
  assert.ok(html.includes('The stone and setting'));
  assert.ok(html.includes('As written: Round Natural Diamond'));
  assert.match(html, /<dt>Clarity<\/dt><dd>VS1<\/dd>/);
  assert.match(html, /<dt>Ring size<\/dt><dd>N½<\/dd>/);
  assert.match(html, /<dt>Carat<\/dt><dd>1.52<\/dd>/);
  assert.match(html, /<dt>Metal<\/dt><dd>Platinum<\/dd>/);
});

test('the edit form offers every pick list, and keeps old text to carry into notes', () => {
  const html = render();
  for (const f of ['diamond_type', 'shape', 'size', 'colour', 'clarity', 'cut', 'setting', 'claws', 'head', 'band', 'metal', 'ring_size', 'side_shape']) {
    assert.match(html, new RegExp(`<select id="f-${f}" name="${f}"`), f);
  }
  assert.match(html, /<select id="f-shape" name="shape" data-legacy="Round Natural Diamond"/);
  assert.match(html, /<option value="solitaire" selected>Solitaire<\/option>/);
  assert.match(html, /<input id="f-carat" name="carat" type="number" step="0.01"/);
  assert.match(html, /<input id="f-band_width_mm" name="band_width_mm" type="number" step="0.1"/);
  assert.match(html, /<input id="f-side_count" name="side_count" type="number" step="1" min="0"/);
  assert.match(html, /id="f-report_number"/);
});

test('old text with no matching option goes into the notes when the form is saved', () => {
  assert.equal(notesWithLegacy('Loves vintage.', [['Shape', 'Round Natural Diamond']]), 'Loves vintage.\nShape as written: Round Natural Diamond');
  assert.equal(notesWithLegacy(null, [['Band', 'Twisted rope']]), 'Band as written: Twisted rope');
  assert.equal(notesWithLegacy('Loves vintage.', []), 'Loves vintage.');
});

test('the grading report opens and can be replaced', () => {
  const html = render();
  assert.match(html, /data-action="open-file" data-path="z1\/report\/1.pdf"/);
  assert.match(html, /<input[^>]*type="file"[^>]*accept="application\/pdf"[^>]*data-upload="report"[^>]*data-write/);
});

test('deleting asks first, naming the commission', () => {
  const html = render();
  assert.ok(html.includes('Delete this commission'));
  assert.ok(html.includes("Delete Zane’s commission? Its history, CAD and report go too. This cannot be undone."));
  assert.match(html, /<button[^>]*data-action="delete" data-id="z1"[^>]*data-write[^>]*>Delete for good<\/button>/);
  assert.match(html, /data-action="keep"[^>]*>Keep it</);
});

test('the person looking after it shows by name or email, never the placeholder', () => {
  const html = render();
  assert.doesNotMatch(html, />Your name</);
  assert.match(html, /<option value="mm@aine.test" selected>mm<\/option>/);
});

test('a pasted brief that matches no option keeps the text in the notes', async () => {
  const { briefToFields } = await import('../src/js/views/new.js');
  assert.deepEqual(briefToFields({ client_name: 'Zane', shape: 'Round Natural Diamond', metal: '18K yellow gold', notes: 'Loves vintage.' }), {
    client_name: 'Zane', shape: '', metal: '18k-yellow', notes: 'Loves vintage.\nShape as written: Round Natural Diamond',
  });
  assert.deepEqual(briefToFields({ shape: 'Oval' }), { shape: 'oval' });
});

test('the new enquiry form lists people by name, never the placeholder', async () => {
  const { renderNew } = await import('../src/js/views/new.js');
  const html = renderNew({ draft: {}, members, me: 'you@aine.test' });
  assert.match(html, /<option value="mm@aine.test">mm<\/option>/);
  assert.doesNotMatch(html, />Your name</);
});
