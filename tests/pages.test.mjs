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

for (const piece of ['debel', 'rmeish']) {
  test(`${piece} page has photo slots, a preset link and the grading line`, async () => {
    const html = await page(`pieces/${piece}.html`);
    assert.equal((html.match(/class="slot"/g) || []).length, 4);
    assert.ok(html.includes('href="../design.html?shape='));
    assert.ok(html.includes('Every stone comes with its own independent grading report.'));
  });
}

test('collection links both pieces', async () => {
  const html = await page('collection.html');
  assert.ok(html.includes('href="pieces/debel.html"'));
  assert.ok(html.includes('href="pieces/rmeish.html"'));
});

test('how it works has the payment table', async () => {
  const html = await page('how-it-works.html');
  assert.match(html, /<table[\s\S]*50%[\s\S]*<\/table>/);
  assert.ok(html.includes('id="payment"'));
});

test('questions answer the stone report and ring size, without GIA', async () => {
  const html = await page('questions.html');
  assert.ok(html.includes('Every stone comes with its own independent grading report.'));
  assert.ok(html.includes('id="ring-size"'));
  assert.ok(!/GIA/.test(html));
});

import { readdir } from 'node:fs/promises';
import { join, dirname, normalize } from 'node:path';
import { existsSync } from 'node:fs';

async function builtPages(dir = 'dist') {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...await builtPages(p));
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

test('site-wide rules hold on every page', async () => {
  const files = await builtPages();
  assert.ok(files.length >= 7);
  for (const f of files) {
    const html = await readFile(f, 'utf8');
    for (const banned of ['Passenger Club', 'GIA', 'IGI', 'The Box']) assert.ok(!html.includes(banned), `${f} mentions ${banned}`);
    if (/[\u0600-\u06FF]/.test(html)) assert.ok(html.includes('my eyes'), `${f} has untranslated Arabic`);
    assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, `${f} h1 count`);
    for (const img of html.match(/<img[^>]*>/g) || []) assert.match(img, /alt="[^"]+"/, `${f}: ${img}`);
    for (const [, href] of html.matchAll(/href="([^"#?:]+)(?:[?#][^"]*)?"/g)) {
      if (/^(https?|mailto)/.test(href) || href.startsWith('//')) continue;
      assert.ok(existsSync(normalize(join(dirname(f), href))), `${f} links to missing ${href}`);
    }
  }
});
