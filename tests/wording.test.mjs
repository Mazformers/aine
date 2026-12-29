import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

async function pages(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...await pages(p));
    else if (p.endsWith('.html')) out.push(p);
  }
  return out;
}

const files = await pages('src');

test('no price claims across commissions', async () => {
  for (const f of files) {
    const html = await readFile(f, 'utf8');
    assert.doesNotMatch(html, /commissions sit between/i, f);
    assert.doesNotMatch(html, /Rmeish bracelet was \$/, f);
  }
});

test('trade wording: laboratory-grown in full, never real or genuine', async () => {
  for (const f of files) {
    const html = await readFile(f, 'utf8');
    assert.doesNotMatch(html, /laboratory grown/i, `${f}: hyphenate laboratory-grown`);
    assert.doesNotMatch(html, /\blab-grown\b|\blab grown\b/i, `${f}: spell out laboratory-grown`);
    assert.doesNotMatch(html, /real diamond|genuine diamond/i, f);
  }
});

test('the cost answer says each piece is priced on its own', async () => {
  const html = await readFile('src/questions.html', 'utf8');
  assert.match(html, /Every piece is priced on its own/);
  assert.match(html, /your exact price comes with your render/);
});
