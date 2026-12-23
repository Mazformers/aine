import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  STAGES, BOARD_STAGES, SOURCES, SEGMENTS, labelOf, daysSince, isQuiet, nextStage, needsToday,
  stageCounts, conversionBySegment, sourcesThisMonth, approvedThisMonth, commissionStats, askedFor, formatCents,
} from '../src/js/model.js';
import { esc } from '../src/js/html.js';

const now = new Date('2026-12-22T01:00:00Z'); // 12pm Tuesday 22 December in Sydney
const ago = (d) => new Date(now.getTime() - d * 86400000).toISOString();
const rec = (o) => ({ id: o.id ?? Math.random().toString(36).slice(2), client_name: 'X', source: 'website', stage: 'enquiry', created_at: ago(1), ...o });

test('lists hold the agreed ids in order', () => {
  assert.deepEqual(STAGES.map((s) => s.id), ['enquiry', 'replied', 'render', 'approved', 'maker', 'balance', 'delivered', 'closed']);
  assert.equal(BOARD_STAGES.length, 7);
  assert.equal(labelOf(STAGES, 'maker'), 'With the maker');
  assert.deepEqual(SOURCES.map((s) => s.id), ['website', 'instagram', 'email', 'referral', 'pinterest', 'other']);
  assert.deepEqual(SEGMENTS, ['A', 'B', 'C', 'D']);
});

test('days and quiet records', () => {
  assert.equal(daysSince(ago(4.9), now), 4);
  assert.equal(isQuiet(rec({ stage: 'render', last_contact_at: ago(5) }), now), true);
  assert.equal(isQuiet(rec({ stage: 'render', last_contact_at: ago(4) }), now), false);
  assert.equal(isQuiet(rec({ stage: 'render', created_at: ago(9) }), now), true, 'falls back to created_at');
  assert.equal(isQuiet(rec({ stage: 'delivered', last_contact_at: ago(30) }), now), false);
  assert.equal(isQuiet(rec({ stage: 'closed', last_contact_at: ago(30) }), now), false);
});

test('next stage follows the board, and stops at delivered', () => {
  assert.equal(nextStage('enquiry'), 'replied');
  assert.equal(nextStage('balance'), 'delivered');
  assert.equal(nextStage('delivered'), null);
  assert.equal(nextStage('closed'), null);
});

test('needs today gives one reason per record, in priority order', () => {
  const recs = [
    rec({ id: 'bal', stage: 'balance', last_contact_at: ago(1) }),
    rec({ id: 'due', stage: 'render', last_contact_at: ago(1), next_step_due: '2026-12-22' }),
    rec({ id: 'quiet', stage: 'render', last_contact_at: ago(6), next_step_due: '2026-12-01' }),
    rec({ id: 'new', stage: 'enquiry', created_at: ago(7) }),
    rec({ id: 'fine', stage: 'render', last_contact_at: ago(1), next_step_due: '2026-12-29' }),
  ];
  const out = needsToday(recs, now);
  assert.deepEqual(out.map((n) => [n.rec.id, n.reason]), [
    ['new', 'New brief'], ['quiet', 'Quiet for 6 days'], ['due', 'Next step due'], ['bal', 'Balance due'],
  ]);
});

test('stage counts cover every board stage', () => {
  const c = stageCounts([rec({ stage: 'render' }), rec({ stage: 'render' }), rec({ stage: 'closed' })]);
  assert.equal(c.render, 2);
  assert.equal(c.enquiry, 0);
  assert.equal(c.closed, undefined);
});

test('conversion by segment, last 90 days', () => {
  const recs = [
    rec({ segment: 'A', stage: 'approved' }), rec({ segment: 'A', stage: 'replied' }),
    rec({ segment: 'B', stage: 'closed' }), rec({ segment: 'A', stage: 'delivered', created_at: ago(200) }),
  ];
  const out = conversionBySegment(recs, now);
  assert.deepEqual(out.find((s) => s.segment === 'A'), { segment: 'A', enquiries: 2, approved: 1, rate: 0.5 });
  assert.equal(out.find((s) => s.segment === 'B').rate, 0);
  assert.equal(out.find((s) => s.segment === 'C').rate, null);
});

test('this month: sources and approvals', () => {
  const recs = [rec({ id: 'a', source: 'instagram', stage: 'approved', quote_cents: 520000 }), rec({ source: 'instagram' }), rec({ source: 'referral', created_at: '2026-11-20T00:00:00Z' })];
  const src = sourcesThisMonth(recs, now);
  assert.equal(src.find((s) => s.id === 'instagram').n, 2);
  assert.equal(src.find((s) => s.id === 'referral').n, 0);
  const hist = [
    { enquiry_id: 'a', kind: 'stage', body: 'Moved to Approved', at: '2026-12-10T00:00:00Z' },
    { enquiry_id: 'a', kind: 'stage', body: 'Moved to Approved', at: '2026-12-11T00:00:00Z' },
    { enquiry_id: 'b', kind: 'stage', body: 'Moved to Approved', at: '2026-11-11T00:00:00Z' },
  ];
  assert.deepEqual(approvedThisMonth(recs, now, hist), { count: 1, cents: 520000, unquoted: 0 });
});

test('commission stats and what people ask for', () => {
  const s = commissionStats([rec({ stage: 'approved', quote_cents: 1100000, maker_cost_cents: 250000 }), rec({ stage: 'replied', quote_cents: 99 })], now);
  assert.deepEqual(s, { count: 1, averageCents: 1100000, marginRate: 0.75 });
  assert.deepEqual(commissionStats([], now), { count: 0, averageCents: null, marginRate: null });
  const asked = askedFor([rec({ metal: '18K yellow gold' }), rec({ metal: 'Not sure' }), rec({ metal: '18K yellow gold' }), rec({ metal: 'Platinum' }), rec({})], 'metal');
  assert.deepEqual(asked, [{ value: '18K yellow gold', n: 2 }, { value: 'Platinum', n: 1 }]);
});

test('money and escaping', () => {
  assert.equal(formatCents(790000), '$7,900');
  assert.equal(formatCents(null), '');
  assert.equal(esc('<b>&"\''), '&lt;b&gt;&amp;&quot;&#39;');
  assert.equal(esc(null), '');
});
