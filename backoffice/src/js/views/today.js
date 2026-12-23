import { esc } from '../html.js';
import { href } from '../router.js';
import {
  BOARD_STAGES, SOURCES, labelOf, needsToday, stageCounts, conversionBySegment, sourcesThisMonth,
  approvedThisMonth, commissionStats, formatCents, isQuiet, daysSince, howFarWeCome, trends, optionId,
} from '../model.js';
import { ringDrawing } from '../ring-drawing.js';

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

import { pieceLine } from '../model.js';
export { pieceLine };
export const initialsFor = (email, members) => members.find((m) => m.email.toLowerCase() === String(email ?? '').toLowerCase())?.initials ?? '·';

const agoLabel = (iso, now) => { const d = daysSince(iso, now); return d <= 0 ? 'Today' : d === 1 ? '1 day ago' : `${d} days ago`; };
const stagePct = (stage) => { const i = BOARD_STAGES.findIndex((s) => s.id === stage); return i <= 0 ? 0 : (i / (BOARD_STAGES.length - 1)) * 100; };

/** The commission's picture: its newest CAD thumbnail, or the line drawing of what they asked for. */
export function pictureFor(rec, thumbs, cls = 'thumb') {
  const src = thumbs?.[rec.id];
  if (src) return `<img class="${cls}" src="${esc(src)}" alt="" width="96" height="72" loading="lazy">`;
  return `<span class="${cls} ${cls}-drawing" aria-hidden="true">${ringDrawing({ shape: optionId('shape', rec.shape) ?? rec.shape, setting: optionId('setting', rec.setting) ?? rec.setting })}</span>`;
}

const latestOf = (rec, histories) => histories.filter((h) => h.enquiry_id === rec.id).sort((a, b) => (a.at < b.at ? 1 : -1))[0];
const lastActivity = (rec, histories) => [latestOf(rec, histories)?.at, rec.last_contact_at, rec.created_at].filter(Boolean).sort().at(-1);

function progressCard(rec, histories, members, thumbs, now, i) {
  const latest = latestOf(rec, histories);
  const stage = labelOf(BOARD_STAGES, rec.stage);
  return `<a class="progress-card rise" href="${href('client', rec.id)}" style="animation-delay:${(0.2 + i * 0.05).toFixed(2)}s">
      ${pictureFor(rec, thumbs, 'progress-pic')}
      <span class="progress-body">
        <span class="progress-top"><span class="progress-name">${esc(rec.client_name)}</span><span class="avatar avatar-small">${esc(initialsFor(rec.owner_email, members))}</span></span>
        <span class="progress-piece">${esc(pieceLine(rec))}</span>
        <span class="progress-stage"><span class="progress-track" aria-hidden="true"><span style="width:${stagePct(rec.stage).toFixed(1)}%"></span></span><span class="progress-stage-name">${esc(stage)}</span></span>
        <span class="progress-news">${latest ? `${esc(latest.body)} <span class="progress-when">${esc(agoLabel(latest.at, now))}</span>` : 'No news yet'}</span>
        ${rec.next_step ? `<span class="progress-next">Next: ${esc(rec.next_step)}${rec.next_step_owner ? ` · ${esc(initialsFor(rec.next_step_owner, members))}` : ''}</span>` : ''}
      </span>
    </a>`;
}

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

export function renderToday({ records, histories, members, now, newSinceLastVisit = 0, thumbs = {} }) {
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
  const far = howFarWeCome(records);
  const t = trends(records, now);
  const inProgress = live.filter((r) => r.stage !== 'delivered').sort((a, b) => (lastActivity(a, histories) < lastActivity(b, histories) ? 1 : -1));
  const sources = sourcesThisMonth(records, now).filter((s) => s.n > 0 || ['website', 'instagram', 'referral'].includes(s.id));

  const needRows = needs.length ? needs.map(({ rec, reason }, i) => `<a class="need-row rise" href="${href('client', rec.id)}" style="animation-delay:${(0.3 + i * 0.06).toFixed(2)}s">
        <span class="dot ${isQuiet(rec, now) ? 'dot-quiet' : reason === 'New brief' ? 'dot-new' : ''}" aria-hidden="true"></span>
        ${pictureFor(rec, thumbs, 'need-pic')}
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
      ${figure(`Approved in ${new Intl.DateTimeFormat('en-AU', { month: 'long', timeZone: 'Australia/Sydney' }).format(now)}`, formatCents(approved.cents) || '$0', `${approved.count} ${approved.count === 1 ? 'commission' : 'commissions'}${approved.unquoted ? ` · ${approved.unquoted} without a quote` : ''}`, { delay: 0.26 })}
    </section>

    ${inProgress.length ? `<section class="progress" aria-labelledby="progress">
      <div class="section-head"><h2 id="progress" class="display display-s">In progress</h2><a class="label-link" href="#board">See the board</a></div>
      <div class="progress-grid">${inProgress.map((r, i) => progressCard(r, histories, members, thumbs, now, i)).join('')}</div>
    </section>` : ''}

    <div class="two-col">
      <section class="col-wide" aria-labelledby="needs">
        <div class="section-head"><h2 id="needs" class="display display-s">Needs you today</h2></div>
        ${needRows}
      </section>
      <section class="col-narrow" aria-labelledby="where">
        <div class="section-head"><h2 id="where" class="display display-s">Where everything is</h2></div>
        <div class="bars">${bars(BOARD_STAGES.map((s) => ({ label: s.label, value: String(counts[s.id]), width: Math.round((counts[s.id] / max) * 100), strong: s.id === 'maker' })))}</div>
        <div class="section-head"><h2 class="display display-s">What is converting</h2></div>
        <p class="small-note">Enquiry to approved, last 90 days</p>
        <div class="bars">${bars(conv.map((c) => ({ label: `Segment ${c.segment}`, value: c.rate === null ? 'None yet' : `${Math.round(c.rate * 100)}%`, width: c.rate === null ? 0 : Math.round(c.rate * 100), strong: true })))}</div>
        <p class="small-note">${esc(statLine)}</p>

      </section>
    </div>

    <section class="far rise" aria-labelledby="far">
      <h2 id="far" class="display display-s">How far we’ve come</h2>
      <div class="far-grid">
        <div><p class="far-n">${far.approved}</p><p class="far-label">Commissions approved</p></div>
        <div><p class="far-n">${esc(formatCents(far.cents) || '$0')}</p><p class="far-label">Approved in total</p></div>
        <div><p class="far-n">${far.delivered}</p><p class="far-label">Delivered</p></div>
      </div>
    </section>

    ${t.count ? `<section class="trends rise" aria-labelledby="trends">
      <div class="section-head"><h2 id="trends" class="display display-s">What people are choosing</h2></div>
      <p class="small-note">Approved commissions, last 90 days.${t.labGrown + t.natural ? ` Laboratory-grown ${t.labGrown} · Natural ${t.natural}.` : ''}${t.averageCarat ? ` Average ${t.averageCarat} carats.` : ''}</p>
      <div class="trend-grid">${[['shape', 'Shapes'], ['metal', 'Metals'], ['setting', 'Settings'], ['side_shape', 'Side stones']].filter(([k]) => t[k].length).map(([k, title]) => {
        const top = Math.max(...t[k].map((x) => x.n));
        return `<div><p class="label">${title}</p><div class="bars">${bars(t[k].map((x) => ({ label: x.label, value: String(x.n), width: Math.round((x.n / top) * 100), strong: true })))}</div></div>`;
      }).join('')}</div>
    </section>` : ''}

    <section class="sources rise" aria-labelledby="sources">
      <div><p class="label">For marketing</p><h2 id="sources" class="display display-s">Where enquiries came from this month</h2></div>
      <div class="source-grid">${sources.map((s) => `<div><p class="source-n">${s.n}</p><p class="source-label">${esc(s.label)}</p></div>`).join('')}</div>
    </section>
  </section>`;
}
