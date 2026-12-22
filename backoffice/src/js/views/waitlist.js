import { esc } from '../html.js';

const date = (iso) => new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Australia/Sydney' }).format(new Date(iso));
const count = (n) => (n === 0 ? 'Nobody yet' : n === 1 ? 'One person waiting' : `${n} people waiting`);

export function renderWaitlist({ waitlist = [] }) {
  const rows = [...waitlist].sort((a, b) => (a.joined_at < b.joined_at ? 1 : -1));
  return `<section class="page">
    <header class="page-head rise">
      <p class="label">Waiting list</p>
      <h1 class="display display-l">${count(rows.length)}.</h1>
      <p class="lede">People who asked, on aineandco.com, to hear when commissions open.</p>
    </header>
    ${rows.length ? `<div class="waitlist-actions"><button type="button" class="btn" data-action="download-waitlist">Download for Resend (CSV)</button></div>
    <div class="closed-list">${rows.map((r) => `<div class="closed-row">
        <span class="need-name">${esc(r.email)}</span>
        <span class="hist-date">${esc(date(r.joined_at))}</span>
      </div>`).join('')}</div>` : '<p class="quiet-note">Sign-ups from the coming soon page will appear here.</p>'}
  </section>`;
}

const cell = (v) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function waitlistCsv(rows) {
  return ['email,joined_at', ...rows.map((r) => `${cell(r.email)},${cell(r.joined_at)}`)].join('\n') + '\n';
}
