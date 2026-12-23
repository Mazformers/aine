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

// Pick lists for the stone, setting and metal. Stored as the id; shown as the label.
// Adding an option is a one-line change here. Ids never change once used.
const opts = (...labels) => labels.map((label) => ({ id: label.toLowerCase().replace(/é/g, 'e').replace(/[^a-z0-9.]+/g, '-').replace(/^-|-$/g, ''), label }));
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
export const OPTIONS = {
  diamond_type: opts('Laboratory-grown', 'Natural'),
  shape: opts('Round', 'Oval', 'Emerald', 'Pear', 'Cushion', 'Elongated cushion', 'Radiant', 'Princess', 'Marquise', 'Asscher', 'Heart', 'Old mine', 'Old European', 'Hexagon', 'Kite', 'Trillion', 'Baguette'),
  size: [
    { id: 'under-1', label: 'Under 1 carat' }, { id: '1-1.5', label: '1 to 1.5 carats' }, { id: '1.5-2', label: '1.5 to 2 carats' },
    { id: '2-3', label: '2 to 3 carats' }, { id: '3-plus', label: '3 carats and above' },
  ],
  colour: opts('D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'),
  clarity: opts('FL', 'IF', 'VVS1', 'VVS2', 'VS1', 'VS2', 'SI1', 'SI2'),
  cut: opts('Excellent', 'Very good', 'Good', 'Not graded'),
  setting: opts('Solitaire', 'Hidden halo', 'Halo', 'Three stone', 'Bezel', 'Toi et moi', 'Cluster'),
  claws: opts('4 claw', '6 claw', 'Double claw', 'Compass claw', 'Bezel'),
  head: opts('Basket', 'Cathedral', 'Trellis', 'Tulip', 'Peg head', 'Bezel cup'),
  band: opts('Plain', 'Pavé', 'Half pavé', 'Split shank', 'Knife edge', 'Twist'),
  metal: [
    ...['10k', '14k', '18k'].flatMap((k) => ['yellow', 'rose', 'white'].map((c) => ({ id: `${k}-${c}`, label: `${k.toUpperCase()} ${c} gold` }))),
    { id: 'platinum', label: 'Platinum' },
  ],
  ring_size: LETTERS.flatMap((l, i) => (i < 25 ? [{ id: l, label: l }, { id: `${l}.5`, label: `${l}½` }] : [{ id: l, label: l }])),
};
export const PICK_FIELDS = ['diamond_type', 'shape', 'size', 'colour', 'clarity', 'cut', 'setting', 'claws', 'head', 'band', 'metal', 'ring_size', 'side_shape'];
const listFor = (field) => OPTIONS[field === 'side_shape' ? 'shape' : field] ?? [];

/** The option id for a stored value: already an id, or a label typed any case. Null when nothing matches. */
export function optionId(field, value) {
  const v = String(value ?? '').trim();
  if (!v) return null;
  const list = listFor(field);
  const lower = v.toLowerCase();
  return (list.find((o) => o.id === v) ?? list.find((o) => o.label.toLowerCase() === lower))?.id ?? null;
}

/** What to show for a stored value: its label, or the text as written. */
export function optionLabel(field, value) {
  const id = optionId(field, value);
  return id ? listFor(field).find((o) => o.id === id).label : String(value ?? '').trim();
}

/** The piece in a line: shape, setting and metal as labels. Falls back to where they came from. */
export const pieceLine = (r) => [optionLabel('shape', r.shape), optionLabel('setting', r.setting), optionLabel('metal', r.metal)].filter(Boolean).join(' · ') || labelOf(SOURCES, r.source);

/** A team member's name, or the start of their email while the name is still the setup placeholder. */
export function displayName(member) {
  if (!member) return '';
  const name = String(member.name ?? '').trim();
  return name && name !== 'Your name' ? name : String(member.email ?? '').split('@')[0];
}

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
const daysBetween = (fromYmd, toYmd) => Math.round((Date.parse(`${toYmd}T00:00:00Z`) - Date.parse(`${fromYmd}T00:00:00Z`)) / DAY);

export function needsToday(recs, now) {
  const today = sydneyDate(now);
  const out = [];
  for (const rec of recs) {
    if (rec.stage === 'closed' || rec.stage === 'delivered') continue;
    let reason = null;
    let priority = 0;
    let dueIn;
    if (rec.stage === 'enquiry' && !rec.last_contact_at) { reason = 'New brief'; priority = 1; }
    else if (isQuiet(rec, now)) { reason = `Quiet for ${daysSince(lastTouch(rec), now)} days`; priority = 2; }
    else if (rec.next_step_due && rec.next_step_due <= today) { reason = 'Next step due'; priority = 3; }
    else if (rec.stage === 'maker' && rec.maker_due_on && !rec.maker_received_on && (dueIn = daysBetween(today, rec.maker_due_on)) <= 7) {
      reason = dueIn <= 0 ? 'Maker due today' : `Maker due in ${dueIn} ${dueIn === 1 ? 'day' : 'days'}`; priority = 3.5 + dueIn / 100;
    }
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

const APPROVED_ON = BOARD_STAGES.slice(stageIndex('approved'));
const approvedLabels = new Set(APPROVED_ON.map((st) => `Moved to ${st.label}`));

/** When a commission first reached Approved or later: its first such move, or its creation if it started there. */
function approvedAt(rec, histories) {
  if (rec.stage === 'closed' || stageIndex(rec.stage) < stageIndex('approved')) return null;
  const mine = histories.filter((h) => h.enquiry_id === rec.id);
  const first = mine.filter((h) => h.kind === 'stage' && approvedLabels.has(h.body)).sort((a, b) => (a.at < b.at ? -1 : 1))[0];
  return first ? first.at : rec.created_at;
}

export function approvedThisMonth(recs, now, histories) {
  const month = sydneyMonth(now);
  const hit = recs.filter((r) => { const at = approvedAt(r, histories); return at && sydneyMonth(new Date(at)) === month; });
  return {
    count: hit.length,
    cents: hit.reduce((sum, r) => sum + (r.quote_cents ?? 0), 0),
    unquoted: hit.filter((r) => !Number.isFinite(r.quote_cents)).length,
  };
}

/** Since the first record: commissions approved (or further along), their value, and pieces delivered. */
export function howFarWeCome(recs) {
  const won = recs.filter(reachedApproval);
  return { approved: won.length, cents: won.reduce((s, r) => s + (r.quote_cents ?? 0), 0), delivered: recs.filter((r) => r.stage === 'delivered').length };
}

/** What approved commissions in the last 90 days were made of. */
export function trends(recs, now, days = 90) {
  const won = recs.filter((r) => reachedApproval(r) && inWindow(r, now, days));
  const top = (field) => {
    const counts = new Map();
    for (const r of won) { const id = optionId(field, r[field]); if (id) counts.set(id, (counts.get(id) ?? 0) + 1); }
    return [...counts].map(([id, n]) => ({ id, label: optionLabel(field, id), n })).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label)).slice(0, 3);
  };
  const carats = won.map((r) => Number(r.carat)).filter((c) => Number.isFinite(c) && c > 0);
  return {
    count: won.length,
    shape: top('shape'), metal: top('metal'), setting: top('setting'), side_shape: top('side_shape'),
    labGrown: won.filter((r) => optionId('diamond_type', r.diamond_type) === 'laboratory-grown').length,
    natural: won.filter((r) => optionId('diamond_type', r.diamond_type) === 'natural').length,
    averageCarat: carats.length ? Math.round((carats.reduce((a, b) => a + b, 0) / carats.length) * 100) / 100 : null,
  };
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
