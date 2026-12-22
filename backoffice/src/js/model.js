// The rules behind the screens. Pure functions: no DOM, no network.

export const STAGES = [
  { id: 'enquiry', label: 'Enquiry' },
  { id: 'replied', label: 'Replied' },
  { id: 'render', label: 'Render' },
  { id: 'approved', label: 'Approved' },
  { id: 'maker', label: 'With the maker' },
  { id: 'balance', label: 'Balance due' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'closed', label: 'Closed' },
];
export const BOARD_STAGES = STAGES.filter((s) => s.id !== 'closed');

export const SOURCES = [
  { id: 'website', label: 'Website brief' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'email', label: 'Email' },
  { id: 'referral', label: 'Referral' },
  { id: 'pinterest', label: 'Pinterest' },
  { id: 'other', label: 'Other' },
];
export const SEGMENTS = ['A', 'B', 'C', 'D'];

export const QUIET_DAYS = 5;
const DAY = 86400000;
const TZ = 'Australia/Sydney';

export const labelOf = (list, id) => list.find((x) => x.id === id)?.label ?? id ?? '';

const stageIndex = (id) => BOARD_STAGES.findIndex((s) => s.id === id);

export function daysSince(iso, now) {
  return Math.floor((now.getTime() - new Date(iso).getTime()) / DAY);
}

const lastTouch = (rec) => rec.last_contact_at ?? rec.created_at;

export function isQuiet(rec, now) {
  if (rec.stage === 'delivered' || rec.stage === 'closed') return false;
  return daysSince(lastTouch(rec), now) >= QUIET_DAYS;
}

export function nextStage(id) {
  const i = stageIndex(id);
  if (i < 0 || i === BOARD_STAGES.length - 1) return null;
  return BOARD_STAGES[i + 1].id;
}

/** YYYY-MM-DD in Sydney. */
export function sydneyDate(d) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
const sydneyMonth = (d) => sydneyDate(d).slice(0, 7);

export function needsToday(recs, now) {
  const today = sydneyDate(now);
  const out = [];
  for (const rec of recs) {
    if (rec.stage === 'closed' || rec.stage === 'delivered') continue;
    let reason = null;
    let priority = 0;
    if (rec.stage === 'enquiry' && !rec.last_contact_at) { reason = 'New brief'; priority = 1; }
    else if (isQuiet(rec, now)) { reason = `Quiet for ${daysSince(lastTouch(rec), now)} days`; priority = 2; }
    else if (rec.next_step_due && rec.next_step_due <= today) { reason = 'Next step due'; priority = 3; }
    else if (rec.stage === 'balance') { reason = 'Balance due'; priority = 4; }
    if (reason) out.push({ rec, reason, priority });
  }
  out.sort((a, b) => a.priority - b.priority || new Date(lastTouch(a.rec)) - new Date(lastTouch(b.rec)));
  return out.map(({ rec, reason }) => ({ rec, reason }));
}

export function stageCounts(recs) {
  const counts = Object.fromEntries(BOARD_STAGES.map((s) => [s.id, 0]));
  for (const r of recs) if (r.stage in counts) counts[r.stage] += 1;
  return counts;
}

const reachedApproval = (rec) => rec.stage !== 'closed' && stageIndex(rec.stage) >= stageIndex('approved');
const inWindow = (rec, now, days) => now.getTime() - new Date(rec.created_at).getTime() <= days * DAY;

export function conversionBySegment(recs, now, days = 90) {
  const recent = recs.filter((r) => inWindow(r, now, days));
  return SEGMENTS.map((segment) => {
    const mine = recent.filter((r) => r.segment === segment);
    const approved = mine.filter(reachedApproval).length;
    return { segment, enquiries: mine.length, approved, rate: mine.length ? approved / mine.length : null };
  });
}

export function sourcesThisMonth(recs, now) {
  const month = sydneyMonth(now);
  return SOURCES.map((s) => ({
    ...s,
    n: recs.filter((r) => r.source === s.id && sydneyMonth(new Date(r.created_at)) === month).length,
  }));
}

export function approvedThisMonth(recs, now, histories) {
  const month = sydneyMonth(now);
  const body = `Moved to ${labelOf(STAGES, 'approved')}`;
  const ids = new Set(histories
    .filter((h) => h.kind === 'stage' && h.body === body && sydneyMonth(new Date(h.at)) === month)
    .map((h) => h.enquiry_id));
  const cents = recs.filter((r) => ids.has(r.id)).reduce((sum, r) => sum + (r.quote_cents ?? 0), 0);
  return { count: ids.size, cents };
}

export function commissionStats(recs, now, days = 90) {
  const won = recs.filter((r) => reachedApproval(r) && inWindow(r, now, days));
  const quoted = won.filter((r) => Number.isFinite(r.quote_cents));
  const both = quoted.filter((r) => Number.isFinite(r.maker_cost_cents) && r.quote_cents > 0);
  const exGst = both.reduce((s, r) => s + r.quote_cents / 1.1, 0);
  return {
    count: won.length,
    averageCents: quoted.length ? Math.round(quoted.reduce((s, r) => s + r.quote_cents, 0) / quoted.length) : null,
    marginRate: both.length ? Math.round((1 - both.reduce((s, r) => s + r.maker_cost_cents, 0) / exGst) * 1000) / 1000 : null,
  };
}

const EMPTY_ANSWERS = new Set(['', 'not sure', 'not shown']);

export function askedFor(recs, field) {
  const counts = new Map();
  for (const r of recs) {
    const v = (r[field] ?? '').trim();
    if (EMPTY_ANSWERS.has(v.toLowerCase())) continue;
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  return [...counts].map(([value, n]) => ({ value, n })).sort((a, b) => b.n - a.n || a.value.localeCompare(b.value));
}

export function formatCents(cents) {
  if (!Number.isFinite(cents)) return '';
  return '$' + Math.round(cents / 100).toLocaleString('en-AU');
}
