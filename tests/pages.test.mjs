import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from '../build.mjs';

const page = (p) => readFile(`dist/${p}`, 'utf8');
before(async () => { await build(); });

test('home sections run in order', async () => {
  const html = await page('index.html');
  const ids = [...html.matchAll(/<section[^>]*id="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids, ['opening', 'shapes', 'collection', 'commission', 'name', 'promises', 'begin']);
});

test('home opens with the headline', async () => {
  const html = await page('index.html');
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  assert.equal(h1, 'You already know who it is for.');
});

test('home offers ten shapes into the builder', async () => {
  const html = await page('index.html');
  assert.equal((html.match(/href="design\.html\?shape=/g) || []).length, 10);
});

test('home explains the name', async () => {
  assert.ok((await page('index.html')).includes('Ayouni · my eyes'));
});
