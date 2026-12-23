import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { build } from '../build.mjs';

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

test('the workflow builds the back office and publishes it to Pages', async () => {
  const wf = await readFile('../.github/workflows/backoffice-pages.yml', 'utf8');
  assert.match(wf, /working-directory: backoffice/);
  assert.match(wf, /node build\.mjs/);
  assert.match(wf, /actions\/upload-pages-artifact@v\d+/);
  assert.match(wf, /path: backoffice\/dist/);
  assert.match(wf, /actions\/deploy-pages@v\d+/);
  assert.match(wf, /pages: write/);
  assert.match(wf, /id-token: write/);
});

test('nothing from the tests ships', async () => {
  const files = await walk('dist');
  assert.ok(files.every((f) => !/tests|fixtures|fake-client|samples/.test(f)));
});

test('no secrets in the shipped files', async () => {
  for (const f of await walk('dist')) {
    if (!/\.(js|html|json|webmanifest|css)$/.test(f) || f.includes('vendor')) continue;
    const text = await readFile(f, 'utf8');
    assert.doesNotMatch(text, /service_role|sk_live|eyJhbGciOi/, f);
  }
});

test('the setup guide covers every step the owner must take', async () => {
  const readme = await readFile('README.md', 'utf8');
  for (const step of [
    '0001_back_office.sql', 'insert into members', 'Allow new users to sign up', '{{ .Token }}', 'Site URL',
    'Redirect URLs', 'src/js/config.js', 'GitHub Actions', 'Add to Home Screen', 'Install app',
  ]) assert.ok(readme.includes(step), `README is missing: ${step}`);
});

test('the README walks through upgrading to 1.5', async () => {
  const readme = await readFile('README.md', 'utf8');
  for (const step of [
    '## Upgrading to 1.5',
    '0003_v1_5.sql', '0004_storage.sql',
    "update public.members set name = 'Your real name' where email = 'you@example.com';",
    'npx web-push generate-vapid-keys',
    'WEBHOOK_SECRET', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'RESEND_API_KEY',
    'notify-brief', 'x-webhook-secret', 'Database, Webhooks', 'Insert',
    'Check it works',
  ]) assert.ok(readme.includes(step), `README is missing: ${step}`);
  assert.doesNotMatch(readme, /sb_secret_[A-Za-z0-9]/);
});

test('the market job runs hourly with read-only rights and its two secrets', async () => {
  const yml = await readFile('../.github/workflows/market.yml', 'utf8');
  assert.match(yml, /cron: '17 \* \* \* \*'/);
  assert.match(yml, /workflow_dispatch:/);
  assert.match(yml, /permissions:\s*\n\s*contents: read/);
  assert.match(yml, /SUPABASE_URL: \$\{\{ secrets\.SUPABASE_URL \}\}/);
  assert.match(yml, /SUPABASE_SECRET_KEY: \$\{\{ secrets\.SUPABASE_SECRET_KEY \}\}/);
  assert.match(yml, /node market\/run\.mjs/);
  assert.match(yml, /node-version: 22/);
  assert.doesNotMatch(yml, /sb_secret_|sb_publishable_/);
});

test('the README explains market watch setup', async () => {
  const readme = await readFile('README.md', 'utf8');
  for (const s of ['## Market watch', '0005_market.sql', 'Settings, Secrets and variables, Actions', 'SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'Check now', 'Not collected', 'robots.txt']) assert.ok(readme.includes(s), s);
});
