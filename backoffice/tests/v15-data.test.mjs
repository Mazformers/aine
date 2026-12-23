import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createData, OfflineError } from '../src/js/data.js';
import { createCache } from '../src/js/cache.js';
import { fitWithin, MAX_UPLOAD, MAX_PDF } from '../src/js/images.js';
import { fakeClient } from './fake-client.mjs';

const seed = {
  members: [{ email: 'you@aine.test', name: 'You', initials: 'YO' }],
  enquiries: [{ id: 'e1', client_name: 'Zane', source: 'website', stage: 'render', created_at: '2026-12-11T00:00:00Z' }],
  history: [],
};
const photo = (name = 'cad.png', size = 1000, type = 'image/png') => ({ name, size, type });

function setup({ online = true } = {}) {
  const client = fakeClient(seed);
  const state = { online };
  const data = createData({
    client, cache: createCache('memory'),
    isOnline: () => state.online,
    actor: () => 'you@aine.test',
    now: () => new Date('2026-12-22T01:00:00Z'),
    images: {
      shrink: async (f) => ({ size: 400, type: 'image/jpeg', from: f.name, width: 2000, height: 1500 }),
      thumb: async (f) => ({ size: 40, type: 'image/jpeg', from: f.name }),
    },
    fetchThumb: async (url) => `data:image/jpeg;base64,${Buffer.from(url).toString('base64')}`,
  });
  return { client, state, data };
}

test('images shrink to 2000 px on the long edge and never grow', () => {
  assert.deepEqual(fitWithin(4032, 3024, 2000), { width: 2000, height: 1500 });
  assert.deepEqual(fitWithin(3024, 4032, 2000), { width: 1500, height: 2000 });
  assert.deepEqual(fitWithin(800, 600, 2000), { width: 800, height: 600 });
  assert.deepEqual(fitWithin(4032, 3024, 480), { width: 480, height: 360 });
  assert.equal(MAX_UPLOAD, 25 * 1024 * 1024);
  assert.equal(MAX_PDF, 10 * 1024 * 1024);
});

test('each CAD upload is the next version, with a thumbnail and a history line', async () => {
  const { data, client } = setup();
  await data.uploadCad('e1', [photo('a.png'), photo('b.png')]);
  const files = client.tables.files.sort((a, b) => a.version - b.version);
  assert.deepEqual(files.map((f) => [f.version, f.path, f.thumb_path, f.kind]), [
    [1, 'e1/cad/v1.jpg', 'e1/cad/v1-thumb.jpg', 'cad'],
    [2, 'e1/cad/v2.jpg', 'e1/cad/v2-thumb.jpg', 'cad'],
  ]);
  assert.equal(files[0].uploaded_by, 'you@aine.test');
  assert.equal(files[0].width, 2000);
  assert.deepEqual(client.tables.history.map((h) => h.body), ['CAD V1 added.', 'CAD V2 added.']);
  assert.ok(client.stored.has('e1/cad/v2-thumb.jpg'));
});

test('a removed version number is never reused', async () => {
  const { data, client } = setup();
  await data.uploadCad('e1', [photo(), photo()]);
  await data.removeFile(client.tables.files.find((f) => f.version === 2));
  assert.ok(!client.stored.has('e1/cad/v2.jpg') && !client.stored.has('e1/cad/v2-thumb.jpg'));
  assert.equal(client.tables.history.at(-1).body, 'CAD V2 removed.');
  await data.uploadCad('e1', [photo()]);
  assert.deepEqual(client.tables.files.map((f) => f.version).sort(), [1, 3]);
});

test('uploads that are too large or not images are refused with a plain message', async () => {
  const { data, client } = setup();
  await assert.rejects(data.uploadCad('e1', [photo('huge.jpg', MAX_UPLOAD + 1, 'image/jpeg')]), /larger than 25 MB/);
  await assert.rejects(data.uploadCad('e1', [photo('a.pdf', 10, 'application/pdf')]), /not an image/);
  assert.equal(client.tables.files.length, 0);
});

test('a grading report must be a PDF of 10 MB or less', async () => {
  const { data, client } = setup();
  await assert.rejects(data.addReport('e1', photo('r.png')), /PDF/);
  await assert.rejects(data.addReport('e1', photo('r.pdf', MAX_PDF + 1, 'application/pdf')), /10 MB/);
  await data.addReport('e1', photo('r.pdf', 500, 'application/pdf'));
  const [f] = client.tables.files;
  assert.equal(f.kind, 'report');
  assert.match(f.path, /^e1\/report\/\d+\.pdf$/);
  assert.equal(client.tables.history.at(-1).body, 'Grading report added.');
});

test('deleting a commission removes its stored files first, then the record and its history', async () => {
  const { data, client } = setup();
  await data.uploadCad('e1', [photo()]);
  await data.addReport('e1', photo('r.pdf', 500, 'application/pdf'));
  await data.deleteEnquiry('e1');
  const ops = client.calls.map((c) => `${c.table}:${c.op}`);
  assert.ok(ops.lastIndexOf('storage:commission-files:remove') < ops.lastIndexOf('enquiries:delete'));
  const removed = client.calls.find((c) => c.op === 'remove').payload;
  assert.equal(removed.length, 3);
  assert.equal(client.stored.size, 0);
  assert.equal(client.tables.enquiries.length, 0);
  assert.equal(client.tables.history.length, 0);
});

test('loading attaches the newest CAD thumbnail and keeps it for offline', async () => {
  const { data, state } = setup();
  await data.uploadCad('e1', [photo(), photo()]);
  const out = await data.load();
  assert.equal(out.files.length, 2);
  assert.match(out.thumbs.e1, /^data:image\/jpeg;base64,/);
  assert.ok(Buffer.from(out.thumbs.e1.split(',')[1], 'base64').toString().includes('e1/cad/v2-thumb.jpg'));
  state.online = false;
  const off = await data.load();
  assert.equal(off.offline, true);
  assert.equal(off.thumbs.e1, out.thumbs.e1);
});

test('a database without the files table still loads', async () => {
  const { data, client } = setup();
  const from = client.from;
  client.from = (t) => (t === 'files' ? { select: () => ({ order: () => Promise.resolve({ data: null, error: { message: 'relation does not exist' } }) }) } : from(t));
  const out = await data.load();
  assert.deepEqual(out.files, []);
  assert.deepEqual(out.thumbs, {});
});

test('signed links last an hour', async () => {
  const { data } = setup();
  assert.equal(await data.fileUrl('e1/cad/v1.jpg'), 'https://signed/e1/cad/v1.jpg?t=3600');
});

test('offline, uploads, removals and deletes are refused', async () => {
  const { data, state } = setup();
  state.online = false;
  await assert.rejects(data.uploadCad('e1', [photo()]), OfflineError);
  await assert.rejects(data.removeFile({ id: 'f', path: 'p' }), OfflineError);
  await assert.rejects(data.addReport('e1', photo('r.pdf', 5, 'application/pdf')), OfflineError);
  await assert.rejects(data.deleteEnquiry('e1'), OfflineError);
});
