import { esc } from '../html.js';
import { href } from '../router.js';
import { BOARD_STAGES, isQuiet, daysSince, formatCents } from '../model.js';
import { pieceLine, initialsFor } from './today.js';

export { attachDrag } from '../board-drag.js';

const FILTERS = [['all', 'Everyone'], ['mine', 'Mine'], ['quiet', 'Gone quiet']];

const age = (rec, now) => {
  const d = daysSince(rec.last_contact_at ?? rec.created_at, now);
  return d <= 0 ? 'Today' : d === 1 ? '1 day' : `${d} days`;
};
const value = (rec) => formatCents(rec.quote_cents) || rec.guide_range?.replace(/ AUD$/, '') || 'No price yet';

function card(rec, members, now, i, thumbs) {
  const quiet = isQuiet(rec, now);
  const options = BOARD_STAGES.filter((s) => s.id !== rec.stage)
    .map((s) => `<option value="${s.id}">${esc(s.label)}</option>`).join('');
  return `<article class="card${quiet ? ' card-quiet' : ''} rise" data-id="${esc(rec.id)}" draggable="true" style="animation-delay:${(0.04 + i * 0.04).toFixed(2)}s">
      <div class="card-top">
        <a class="card-name" href="${href('client', rec.id)}">${esc(rec.client_name)}</a>
        <span class="avatar avatar-small">${esc(initialsFor(rec.owner_email, members))}</span>
      </div>
      ${thumbs?.[rec.id] ? `<img class="card-cad" src="${esc(thumbs[rec.id])}" alt="" width="240" height="180" loading="lazy">` : ''}
      <p class="card-piece">${esc(pieceLine(rec))}</p>
      <div class="card-foot"><span>${esc(value(rec))}</span><span class="card-age">${esc(age(rec, now))}</span></div>
      <div class="card-move">
        <label class="visually-hidden" for="move-${esc(rec.id)}">Move to</label>
        <select id="move-${esc(rec.id)}" data-move="${esc(rec.id)}" data-write><option value="">Move to…</option>${options}</select>
      </div>
    </article>`;
}

export function renderBoard({ records, members, now, filter = 'all', me, thumbs = {} }) {
  let shown = records.filter((r) => r.stage !== 'closed');
  if (filter === 'mine') shown = shown.filter((r) => String(r.owner_email ?? '').toLowerCase() === String(me ?? '').toLowerCase());
  if (filter === 'quiet') shown = shown.filter((r) => isQuiet(r, now));
  const open = records.filter((r) => r.stage !== 'closed' && r.stage !== 'delivered').length;
  let i = 0;
  const columns = BOARD_STAGES.map((s) => {
    const mine = shown.filter((r) => r.stage === s.id);
    return `<section class="column${s.id === 'maker' ? ' column-dark' : ''}" data-stage="${s.id}" aria-label="${esc(s.label)}">
        <div class="column-head"><h2 class="column-title">${esc(s.label)}</h2><span class="column-count">${mine.length}</span></div>
        ${mine.map((r) => card(r, members, now, i++, thumbs)).join('')}
      </section>`;
  }).join('');

  return `<section class="page page-board">
    <header class="page-head board-head">
      <div class="rise"><p class="label">${open} open</p><h1 class="display display-l">Every commission, in order.</h1></div>
      <div class="filters" role="group" aria-label="Show">
        ${FILTERS.map(([id, label]) => `<button type="button" class="filter" data-filter="${id}" aria-pressed="${filter === id}">${label}</button>`).join('')}
      </div>
    </header>
    <div class="board-scroll"><div class="board">${columns}</div></div>
    <p class="small-note">Drag a card to another column, or use the Move to menu on each card. Cards turn rust after 5 days without contact.</p>
  </section>`;
}
