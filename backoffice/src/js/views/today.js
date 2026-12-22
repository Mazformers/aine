import { esc } from '../html.js';
import { href } from '../router.js';
import {
  BOARD_STAGES, SOURCES, labelOf, needsToday, stageCounts, conversionBySegment, sourcesThisMonth,
  approvedThisMonth, commissionStats, askedFor, formatCents, isQuiet, daysSince,
} from '../model.js';

const WORDS = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const word = (n) => WORDS[n] ?? String(n);
const OPEN = new Set(['enquiry', 'replied', 'render']);

export function greeting(now) {
  const hour = Number(new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', hour: 'numeric', hourCycle: 'h23' }).format(now));
  if (hour < 12) return 'Good morning.';
  if (hour < 18) return 'Good afternoon.';
  return 'Good evening.';
}

export function summaryLine(waiting, fresh) {
  const a = waiting === 0 ? 'Nobody is waiting on a reply.'
    : waiting === 1 ? 'One person is waiting on a reply.'
      : `${word(waiting)} people are waiting on a reply.`;
  const b = fresh === 0 ? 'No new briefs since you last looked.'
    : fresh === 1 ? 'One brief came in since you last looked.'
      : `${word(fresh)} briefs came in since you last looked.`;
  return `${a} ${b}`;
}

export const pieceLine = (r) => [r.shape, r.setting, r.metal].filter(Boolean).join(' · ') || labelOf(SOURCES, r.source);
export const initialsFor = (email, members) => members.find((m) => m.email.toLowerCase() === String(email ?? '').toLowerCase())?.initials ?? '·';

const dayLabel = (now) => new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', weekday: 'long', day: 'numeric', month: 'long' }).format(now);
const dueLabel = (iso) => new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

function figure(label, value, sub, { dark = false, glow = false, delay = 0 } = {}) {
  return `<div class="figure${dark ? ' figure-dark' : ''}${glow ? ' glow' : ''} rise" style="animation-delay:${delay}s">
    <p class="label">${esc(label)}</p><p class="figure-value">${esc(value)}</p><p class="figure-sub">${esc(sub)}</p></div>`;
}

function bars(rows) {
  return rows.map((r, i) => `<div class="bar-row">
      <span>${esc(r.label)}</span>
      <span class="bar-track"><span class="bar${r.strong ? ' bar-strong' : ''}" style="width:${r.width}%;animation-delay:${(0.3 + i * 0.06).toFixed(2)}s"></span></span>
      <span class="bar-value">${esc(r.value)}</span>
    </div>`).join('');
}

export function renderToday({ records, histories, members, now, newSinceLastVisit = 0 }) {
  const live = records.filter((r) => r.stage !== 'closed');
  const head = `<header class="page-head rise">
      <p class="label">${esc(dayLabel(now))}</p>
      <h1 class="display display-l">${greeting(now)}</h1>`;

  if (live.length === 0) {
    return `<section class="page">${head}
      <p class="lede">No enquiries yet. Add the first one.</p></header>
      <a class="btn" href="#new" data-write>New enquiry</a></section>`;
  }

  const needs = needsToday(live, now);
  const waiting = live.filter((r) => r.stage === 'enquiry' && !r.last_contact_at);
  const oldest = waiting.reduce((m, r) => Math.max(m, daysSince(r.created_at, now)), 0);
  const open = live.filter((r) => OPEN.has(r.stage));
  const thisWeek = open.filter((r) => daysSince(r.created_at, now) < 7).length;
  const maker = live.filter((r) => r.stage === 'maker');
  const nextDue = maker.map((r) => r.maker_due_on).filter(Boolean).sort()[0];
  const approved = approvedThisMonth(records, now, histories);
  const counts = stageCounts(live);
  const max = Math.max(1, ...Object.values(counts));
  const conv = conversionBySegment(records, now);
  const stats = commissionStats(records, now);
  const asked = ['metal', 'size', 'shape'].map((f) => askedFor(records, f)[0]?.value).filter(Boolean);
  const sources = sourcesThisMonth(records, now).filter((s) => s.n > 0 || ['website', 'instagram', 'referral'].includes(s.id));

  const needRows = needs.length ? needs.map(({ rec, reason }, i) => `<a class="need-row rise" href="${href('client', rec.id)}" style="animation-delay:${(0.3 + i * 0.06).toFixed(2)}s">
        <span class="dot ${isQuiet(rec, now) ? 'dot-quiet' : reason === 'New brief' ? 'dot-new' : ''}" aria-hidden="true"></span>
        <span><span class="need-name">${esc(rec.client_name)}</span><span class="need-piece">${esc(pieceLine(rec))}</span></span>
        <span class="need-why">${esc(reason)}</span>
        <span class="avatar" title="${esc(rec.owner_email ?? 'Nobody yet')}">${esc(initialsFor(rec.owner_email, members))}</span>
      </a>`).join('')
    : '<p class="quiet-note">Nothing needs you today.</p>';

  const statLine = stats.count
    ? `Average commission ${formatCents(stats.averageCents)}${stats.marginRate === null ? '' : ` · margin ${Math.round(stats.marginRate * 100)}%`}, last 90 days.`
    : 'No approved commissions in the last 90 days yet.';

  return `<section class="page">
    ${head}
      <p class="lede">${summaryLine(waiting.length, newSinceLastVisit)}</p>
    </header>

    <section class="figures" aria-label="At a glance">
      ${figure('Open enquiries', String(open.length), thisWeek ? `+${thisWeek} this week` : 'None new this week', { delay: 0.05 })}
      ${figure('Waiting on us', String(waiting.length), waiting.length ? `Oldest: ${oldest} ${oldest === 1 ? 'day' : 'days'}` : 'All replied', { dark: true, glow: newSinceLastVisit > 0, delay: 0.12 })}
      ${figure('With the maker', String(maker.length), nextDue ? `Next due ${dueLabel(nextDue)}` : 'Nothing due', { delay: 0.19 })}
      ${figure(`Approved in ${new Intl.DateTimeFormat('en-AU', { month: 'long', timeZone: 'Australia/Sydney' }).format(now)}`, formatCents(approved.cents) || '$0', `${approved.count} ${approved.count === 1 ? 'commission' : 'commissions'}`, { delay: 0.26 })}
    </section>

    <div class="two-col">
      <section class="col-wide" aria-labelledby="needs">
        <div class="section-head"><h2 id="needs" class="display display-s">Needs you today</h2><a class="label-link" href="#board">See the board</a></div>
        ${needRows}
      </section>
      <section class="col-narrow" aria-labelledby="where">
        <div class="section-head"><h2 id="where" class="display display-s">Where everything is</h2></div>
        <div class="bars">${bars(BOARD_STAGES.map((s) => ({ label: s.label, value: String(counts[s.id]), width: Math.round((counts[s.id] / max) * 100), strong: s.id === 'maker' })))}</div>
        <div class="section-head"><h2 class="display display-s">What is converting</h2></div>
        <p class="small-note">Enquiry to approved, last 90 days</p>
        <div class="bars">${bars(conv.map((c) => ({ label: `Segment ${c.segment}`, value: c.rate === null ? 'None yet' : `${Math.round(c.rate * 100)}%`, width: c.rate === null ? 0 : Math.round(c.rate * 100), strong: true })))}</div>
        <p class="small-note">${esc(statLine)}</p>
        ${asked.length ? `<p class="small-note">Most asked for: ${esc(asked.join(', '))}.</p>` : ''}
      </section>
    </div>

    <section class="sources rise" aria-labelledby="sources">
      <div><p class="label">For marketing</p><h2 id="sources" class="display display-s">Where enquiries came from this month</h2></div>
      <div class="source-grid">${sources.map((s) => `<div><p class="source-n">${s.n}</p><p class="source-label">${esc(s.label)}</p></div>`).join('')}</div>
    </section>
  </section>`;
}
