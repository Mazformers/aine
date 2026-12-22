import { esc } from '../html.js';
import { href } from '../router.js';

const date = (iso) => new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Australia/Sydney' }).format(new Date(iso));

export function renderClosed({ records }) {
  const closed = records.filter((r) => r.stage === 'closed').sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1));
  return `<section class="page">
    <header class="page-head rise">
      <p class="label">Closed</p>
      <h1 class="display display-l">Enquiries that did not go ahead.</h1>
      <p class="lede">Kept for the numbers, and in case they come back.</p>
    </header>
    ${closed.length ? `<div class="closed-list">${closed.map((r) => `<a class="closed-row" href="${href('client', r.id)}">
        <span class="need-name">${esc(r.client_name)}</span>
        <span class="need-why">${esc(r.closed_reason ?? '')}</span>
        <span class="hist-date">${esc(date(r.updated_at ?? r.created_at))}</span>
      </a>`).join('')}</div>` : '<p class="quiet-note">Nothing closed yet.</p>'}
  </section>`;
}
