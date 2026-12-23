import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { renderNav } from '../src/js/views/nav.js';

const css = await readFile('src/css/app.css', 'utf8');
const members = [{ email: 'you@aine.test', name: 'You', initials: 'YO' }, { email: 'mm@aine.test', name: 'Your name', initials: 'MM' }];
const nav = renderNav({ route: { name: 'client' }, member: members[0], members, online: true, syncedAt: '2026-12-22T01:00:00Z' });

const rule = (sel) => {
  const m = css.match(new RegExp(`(^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`, 'g'));
  return (m ?? []).join(' ');
};

test('buttons and links to act read in sentence case, in the body font', () => {
  for (const sel of ['.btn', '.link-button', '.label-link', '.crumb']) {
    const r = rule(sel);
    assert.match(r, /text-transform: none/, sel);
    assert.match(r, /letter-spacing: normal/, sel);
  }
  assert.match(rule('.field label, .gate-form label'), /text-transform: uppercase/, 'form labels keep their capitals');
});

test('on phones the menu is a bar at the bottom, with the current page marked', () => {
  assert.match(nav, /<nav class="tabbar" aria-label="Sections">/);
  for (const [id, label] of [['today', 'Today'], ['board', 'Board'], ['new', 'New'], ['closed', 'Closed'], ['waitlist', 'Waiting list']]) {
    assert.match(nav, new RegExp(`<a class="tab" href="#${id}"[^>]*>${label}</a>`), id);
  }
  assert.match(nav, /<a class="tab" href="#board" aria-current="page"/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*\.tabbar \{[^}]*position: fixed/);
  assert.match(css, /\.tabbar \{[^}]*display: none/);
});

test('nothing sits under the iPhone clock or the home bar', () => {
  assert.match(css, /body::before \{[^}]*position: fixed[^}]*height: env\(safe-area-inset-top\)/);
  assert.match(css, /env\(safe-area-inset-bottom\)/);
});

test('the menu shows names, never the setup placeholder, and the version', () => {
  assert.doesNotMatch(nav, /Your name/);
  assert.match(nav, />mm</);
  assert.ok(nav.includes('Version 1.5'));
});
