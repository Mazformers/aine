import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBrief } from '../src/js/brief-parse.js';

export const TAB_SAMPLE = [
  'New AÏNE brief from Sam Haddad',
  '',
  'name\tSam Haddad',
  'email\tsam@example.com',
  'wears_now\tThin gold, never takes off a signet',
  'date\tLate March',
  'notes\tShe loves vintage things.',
  'shape\tOval',
  'size\tNot sure',
  'setting\tHidden halo',
  'band\tPlain',
  'metal\t18K yellow gold',
  'guide_range\t$6,950 to $9,600 AUD',
  '_template\ttable',
].join('\n');

test('reads a tab separated FormSubmit email', () => {
  assert.deepEqual(parseBrief(TAB_SAMPLE), {
    client_name: 'Sam Haddad',
    email: 'sam@example.com',
    wears_now: 'Thin gold, never takes off a signet',
    occasion_date: 'Late March',
    notes: 'She loves vintage things.',
    shape: 'Oval',
    setting: 'Hidden halo',
    band: 'Plain',
    metal: '18K yellow gold',
    guide_range: '$6,950 to $9,600 AUD',
  });
});

test('reads colons and wide spaces too', () => {
  const text = 'Name: Lena Moussa\nEmail:   lena@example.com\nshape    Emerald\nGuide range: Not shown';
  assert.deepEqual(parseBrief(text), { client_name: 'Lena Moussa', email: 'lena@example.com', shape: 'Emerald' });
});

test('ignores unknown keys, blank values and stray lines', () => {
  const text = 'Hello there\n\nname\t\nfavourite colour\tblue\nmetal\tPlatinum\nsome note with no key';
  assert.deepEqual(parseBrief(text), { metal: 'Platinum' });
  assert.deepEqual(parseBrief(''), {});
});
