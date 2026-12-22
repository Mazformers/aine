import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { build } from '../build.mjs';
import { parseRoute } from '../src/js/router.js';

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...await walk(p));
    else out.push(p);
  }
  return out;
}

before(async () => { await build(); });

test('routes', () => {
  assert.deepEqual(parseRoute('#client/abc'), { name: 'client', id: 'abc' });
  assert.deepEqual(parseRoute(''), { name: 'today' });
  assert.deepEqual(parseRoute('#board'), { name: 'board' });
  assert.deepEqual(parseRoute('#new'), { name: 'new' });
  assert.deepEqual(parseRoute('#closed'), { name: 'closed' });
  assert.deepEqual(parseRoute('#nonsense/1'), { name: 'today' });
  assert.deepEqual(parseRoute('#client/'), { name: 'today' });
});

test('the offline shell lists every built file', async () => {
  const sw = await readFile('dist/sw.js', 'utf8');
  const shell = JSON.parse(sw.match(/const SHELL = (\[[\s\S]*?\]);/)[1]);
  const files = (await walk('dist')).map((p) => './' + relative('dist', p)).filter((p) => p !== './sw.js');
  assert.ok(files.length > 3);
  for (const f of files) assert.ok(shell.includes(f), `${f} missing from SHELL`);
  assert.ok(shell.includes('./'), 'the start page is cached');
  assert.match(sw, /const VERSION = '[0-9a-f]{12}';/);
});

test('the manifest makes it installable', async () => {
  const m = JSON.parse(await readFile('dist/manifest.webmanifest', 'utf8'));
  assert.equal(m.display, 'standalone');
  assert.equal(m.background_color, '#2A1D16');
  assert.equal(m.theme_color, '#2A1D16');
  assert.equal(m.start_url, './');
  assert.equal(m.icons.length, 3);
  for (const i of m.icons) assert.ok((await readdir('dist/img')).includes(i.src.replace('img/', '')));
});

test('every address in the page is relative', async () => {
  const html = await readFile('dist/index.html', 'utf8');
  for (const [, url] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (/^https:\/\//.test(url)) continue;
    assert.ok(!url.startsWith('/'), `${url} must be relative`);
  }
  assert.ok(html.includes('<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'));
  assert.ok(html.includes('rel="manifest" href="manifest.webmanifest"'));
});

test('online, the app fetches the latest files before using the saved copy', async () => {
  const sw = await readFile('src/sw.js', 'utf8');
  const handler = sw.slice(sw.indexOf("addEventListener('fetch'"));
  assert.ok(handler.indexOf('fetch(event.request)') > -1);
  assert.ok(handler.indexOf('fetch(event.request)') < handler.indexOf('caches.match('), 'network must be tried before the cache');
  assert.match(handler, /cache\.put|c\.put/, 'fresh responses refresh the saved copy');
});
