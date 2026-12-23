import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  OPTIONS, PICK_FIELDS, optionId, optionLabel, pieceLine, approvedThisMonth, howFarWeCome, trends, displayName, needsToday,
} from '../src/js/model.js';

const now = new Date('2026-12-22T01:00:00Z'); // 12pm Tuesday 22 December in Sydney
const ago = (d) => new Date(now.getTime() - d * 86400000).toISOString();
const rec = (o) => ({ id: o.id ?? Math.random().toString(36).slice(2), client_name: 'X', source: 'website', stage: 'enquiry', created_at: ago(40), last_contact_at: ago(1), ...o });
const moved = (id, label, at) => ({ enquiry_id: id, kind: 'stage', body: `Moved to ${label}`, at });

test('the pick lists hold the agreed options', () => {
  assert.deepEqual(OPTIONS.diamond_type.map((o) => o.label), ['Laboratory-grown', 'Natural']);
  assert.equal(OPTIONS.shape.length, 17);
  for (const s of ['Elongated cushion', 'Old mine', 'Old European', 'Hexagon', 'Kite', 'Trillion', 'Baguette', 'Asscher', 'Heart']) assert.ok(OPTIONS.shape.some((o) => o.label === s), s);
  assert.deepEqual(OPTIONS.colour.map((o) => o.label), ['D', 'E', 'F', 'G', 'H', 'I', 'J', 'K']);
  assert.deepEqual(OPTIONS.clarity.map((o) => o.label), ['FL', 'IF', 'VVS1', 'VVS2', 'VS1', 'VS2', 'SI1', 'SI2']);
  assert.deepEqual(OPTIONS.cut.map((o) => o.label), ['Excellent', 'Very good', 'Good', 'Not graded']);
  assert.deepEqual(OPTIONS.setting.map((o) => o.label), ['Solitaire', 'Hidden halo', 'Halo', 'Three stone', 'Bezel', 'Toi et moi', 'Cluster']);
  assert.deepEqual(OPTIONS.claws.map((o) => o.label), ['4 claw', '6 claw', 'Double claw', 'Compass claw', 'Bezel']);
  assert.deepEqual(OPTIONS.head.map((o) => o.label), ['Basket', 'Cathedral', 'Trellis', 'Tulip', 'Peg head', 'Bezel cup']);
  assert.deepEqual(OPTIONS.band.map((o) => o.label), ['Plain', 'Pavé', 'Half pavé', 'Split shank', 'Knife edge', 'Twist']);
  assert.deepEqual(OPTIONS.metal.map((o) => o.label), ['10K yellow gold', '10K rose gold', '10K white gold', '14K yellow gold', '14K rose gold', '14K white gold', '18K yellow gold', '18K rose gold', '18K white gold', 'Platinum']);
  assert.equal(OPTIONS.ring_size.length, 51);
  assert.deepEqual(OPTIONS.ring_size.slice(0, 3), [{ id: 'A', label: 'A' }, { id: 'A.5', label: 'A½' }, { id: 'B', label: 'B' }]);
  assert.equal(OPTIONS.ring_size.at(-1).id, 'Z');
  assert.deepEqual(OPTIONS.size.map((o) => o.label), ['Under 1 carat', '1 to 1.5 carats', '1.5 to 2 carats', '2 to 3 carats', '3 carats and above']);
  assert.ok(PICK_FIELDS.includes('side_shape') && PICK_FIELDS.includes('diamond_type'));
});

test('website labels and old text map to an option, or to nothing', () => {
  assert.equal(optionId('metal', '18K yellow gold'), '18k-yellow');
  assert.equal(optionId('metal', '18k-yellow'), '18k-yellow');
  assert.equal(optionId('shape', 'OVAL'), 'oval');
  assert.equal(optionId('shape', ' Hidden halo '), null);
  assert.equal(optionId('setting', ' Hidden halo '), 'hidden-halo');
  assert.equal(optionId('side_shape', 'Pear'), 'pear');
  assert.equal(optionId('size', '1.5 to 2 carats'), '1.5-2');
  assert.equal(optionId('shape', 'Round Natural Diamond'), null);
  assert.equal(optionId('shape', 'Not sure'), null);
  assert.equal(optionId('shape', null), null);
  assert.equal(optionLabel('metal', '18k-yellow'), '18K yellow gold');
  assert.equal(optionLabel('shape', 'Round Natural Diamond'), 'Round Natural Diamond');
  assert.equal(optionLabel('ring_size', 'N.5'), 'N½');
  assert.equal(optionLabel('shape', null), '');
});

test('the piece line uses labels', () => {
  assert.equal(pieceLine(rec({ shape: 'oval', setting: 'halo', metal: '18k-yellow' })), 'Oval · Halo · 18K yellow gold');
  assert.equal(pieceLine(rec({ shape: 'Round Natural Diamond', metal: 'Platinum' })), 'Round Natural Diamond · Platinum');
  assert.equal(pieceLine(rec({ source: 'instagram' })), 'Instagram');
});

test('approved this month counts any first move to approved or later this month', () => {
  const a = rec({ id: 'a', stage: 'maker', quote_cents: 520000 });
  const b = rec({ id: 'b', stage: 'approved', quote_cents: 300000 });
  const c = rec({ id: 'c', stage: 'balance', quote_cents: 100000 });
  const d = rec({ id: 'd', stage: 'maker', created_at: ago(3) });
  const e = rec({ id: 'e', stage: 'closed', quote_cents: 999900 });
  const hist = [
    moved('a', 'With the maker', ago(2)),
    moved('b', 'Approved', ago(1)),
    moved('c', 'Approved', ago(60)), moved('c', 'With the maker', ago(5)),
    { enquiry_id: 'd', kind: 'created', body: 'Enquiry added.', at: ago(3) },
    moved('e', 'Approved', ago(1)),
  ];
  assert.deepEqual(approvedThisMonth([a, b, c, d, e], now, hist), { count: 3, cents: 820000, unquoted: 1 });
  assert.deepEqual(approvedThisMonth([], now, []), { count: 0, cents: 0, unquoted: 0 });
});

test('how far we have come', () => {
  const recs = [rec({ stage: 'approved', quote_cents: 500000 }), rec({ stage: 'delivered', quote_cents: 700000 }), rec({ stage: 'replied', quote_cents: 1 }), rec({ stage: 'closed', quote_cents: 1 })];
  assert.deepEqual(howFarWeCome(recs), { approved: 2, cents: 1200000, delivered: 1 });
});

test('trends count what was approved in the last 90 days', () => {
  const recs = [
    rec({ stage: 'approved', created_at: ago(10), shape: 'oval', metal: '18k-yellow', setting: 'halo', diamond_type: 'laboratory-grown', carat: 2, side_shape: 'pear' }),
    rec({ stage: 'maker', created_at: ago(20), shape: 'Oval', metal: '18K yellow gold', setting: 'solitaire', diamond_type: 'natural', carat: '1.5' }),
    rec({ stage: 'delivered', created_at: ago(30), shape: 'round', metal: 'platinum', diamond_type: 'laboratory-grown' }),
    rec({ stage: 'replied', created_at: ago(5), shape: 'pear' }),
    rec({ stage: 'approved', created_at: ago(200), shape: 'heart' }),
  ];
  const t = trends(recs, now);
  assert.deepEqual(t.shape, [{ id: 'oval', label: 'Oval', n: 2 }, { id: 'round', label: 'Round', n: 1 }]);
  assert.deepEqual(t.metal[0], { id: '18k-yellow', label: '18K yellow gold', n: 2 });
  assert.deepEqual(t.side_shape, [{ id: 'pear', label: 'Pear', n: 1 }]);
  assert.equal(t.labGrown, 2);
  assert.equal(t.natural, 1);
  assert.equal(t.averageCarat, 1.75);
  assert.equal(t.count, 3);
  assert.equal(trends([], now).averageCarat, null);
});

test('a member shows by name, or by their email when the name is still the placeholder', () => {
  assert.equal(displayName({ name: 'Mazen', email: 'mm@x.com' }), 'Mazen');
  assert.equal(displayName({ name: 'Your name', email: 'mm@x.com' }), 'mm');
  assert.equal(displayName({ name: '  ', email: 'sara.k@x.com' }), 'sara.k');
  assert.equal(displayName(undefined), '');
});

test('the maker due date shows on Needs you within a week', () => {
  const soon = rec({ id: 's', stage: 'maker', maker_due_on: '2026-12-25' });
  const today = rec({ id: 't', stage: 'maker', maker_due_on: '2026-12-22' });
  const later = rec({ id: 'l', stage: 'maker', maker_due_on: '2027-01-20' });
  const out = needsToday([soon, today, later], now);
  assert.deepEqual(out.map((x) => [x.rec.id, x.reason]), [['t', 'Maker due today'], ['s', 'Maker due in 3 days']]);
});
