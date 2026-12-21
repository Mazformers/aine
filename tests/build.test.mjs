import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { build } from '../build.mjs';

async function htmlFiles(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await htmlFiles(p));
    else if (p.endsWith('.html')) out.push(p);
  }
  return out;
}

test('build inlines header and footer into every page', async () => {
  const outDir = await mkdtemp(join(tmpdir(), 'aine-'));
  await build({ srcDir: 'src', outDir });
  const pages = await htmlFiles(outDir);
  assert.ok(pages.length > 0);
  for (const page of pages) {
    const html = await readFile(page, 'utf8');
    assert.match(html, /href="(\.\.\/)?design\.html"/, page);
    assert.ok(html.includes('Made once. Meant entirely.'), page);
    assert.ok(!html.includes('<!-- include:'), page);
  }
});

test('build copies assets', async () => {
  const outDir = await mkdtemp(join(tmpdir(), 'aine-'));
  await build({ srcDir: 'src', outDir });
  await stat(join(outDir, 'css/aine.css'));
  await stat(join(outDir, 'img/debel-render.jpg'));
});
