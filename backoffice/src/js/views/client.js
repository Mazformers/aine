import { esc } from '../html.js';
import { STAGES, BOARD_STAGES, SOURCES, SEGMENTS, labelOf, nextStage, formatCents } from '../model.js';
import { ringDrawing } from '../ring-drawing.js';
import { pieceLine, initialsFor } from './today.js';

const OFFLINE_NOTE = '<p class="offline-note">You are offline. Changes will be possible once you reconnect.</p>';
const date = (iso) => new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', timeZone: 'Australia/Sydney' }).format(new Date(iso));
const plainDate = (d) => (d ? new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`)) : '');
const KIND = { contact: 'Contact', note: 'Note', stage: 'Stage', payment: 'Payment', created: 'Added' };

const BRIEF = [
  ['shape', 'Shape'], ['size', 'Size'], ['setting', 'Setting'], ['band', 'Band'], ['metal', 'Metal'],
  ['guide_range', 'Guide shown'], ['wears_now', 'Wears now'], ['occasion_date', 'Date'], ['notes', 'Notes'],
];

const input = (name, label, value, { type = 'text', cents = false } = {}) => `<div class="field">
    <label for="f-${name}">${label}</label>
    <input id="f-${name}" name="${name}" type="${type}" value="${esc(value ?? '')}"${cents ? ' data-cents inputmode="decimal"' : ''}>
  </div>`;
const select = (name, label, options, value) => `<div class="field">
    <label for="f-${name}">${label}</label>
    <select id="f-${name}" name="${name}"><option value="">Not set</option>${options.map(([v, t]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
  </div>`;
const dollars = (c) => (Number.isFinite(c) ? String(c / 100) : '');

function stageLine(rec) {
  const at = BOARD_STAGES.findIndex((s) => s.id === rec.stage);
  const pct = at <= 0 ? 0 : (at / (BOARD_STAGES.length - 1)) * 100;
  return `<section class="stage-line" aria-label="Stage: ${esc(labelOf(STAGES, rec.stage))}">
      <div class="stage-track"><div class="track" style="width:${pct.toFixed(1)}%"></div></div>
      <ol class="stage-steps">${BOARD_STAGES.map((s, i) => `<li class="${i < at ? 'done' : i === at ? 'here' : ''}"${i === at ? ' aria-current="step"' : ''}><span class="stage-dot" aria-hidden="true"></span>${esc(s.label)}</li>`).join('')}</ol>
    </section>`;
}

export function renderClient({ rec, history, members, now }) {
  const next = rec.stage === 'closed' ? null : nextStage(rec.stage);
  const facts = [pieceLine(rec), formatCents(rec.quote_cents) && `quoted ${formatCents(rec.quote_cents)}`, rec.segment && `Segment ${rec.segment}`, labelOf(SOURCES, rec.source)].filter(Boolean);
  const briefRows = BRIEF.filter(([k]) => rec[k]);
  const hist = [...history].sort((a, b) => (a.at < b.at ? 1 : -1));
  const memberOpts = members.map((m) => [m.email, m.name]);
  const nextStep = rec.next_step
    ? `<div class="next-step rise"><div><p class="label">Next step · ${esc(members.find((m) => m.email === rec.next_step_owner)?.name ?? 'Anyone')}</p><p class="next-text">${esc(rec.next_step)}</p></div>${rec.next_step_due ? `<span class="next-due">Due ${esc(plainDate(rec.next_step_due))}</span>` : ''}</div>`
    : '';

  return `<article class="client">
    <header class="client-head">
      <div class="client-intro rise">
        <a class="crumb" href="#board">Board · ${esc(labelOf(STAGES, rec.stage))}</a>
        <h1 class="display display-l">${esc(rec.client_name)}</h1>
        <p class="client-facts">${esc(facts.join(' · '))}</p>
        ${rec.stage === 'closed' ? `<p class="client-facts">Closed: ${esc(rec.closed_reason ?? '')}</p>` : ''}
        <div class="client-actions">
          <button type="button" class="btn btn-light" data-action="focus-contact" data-write>Log a contact</button>
          ${next ? `<button type="button" class="btn btn-ghost" data-move-next="${next}" data-id="${esc(rec.id)}" data-write>Move to ${esc(labelOf(STAGES, next))}</button>` : ''}
        </div>
      </div>
      <div class="client-ring rise">${ringDrawing(rec)}</div>
    </header>

    ${rec.stage === 'closed' ? '' : stageLine(rec)}

    <div class="client-body">
      <div class="client-main">
        ${nextStep}
        <section aria-labelledby="hist">
          <h2 id="hist" class="display display-s section-rule">What has happened</h2>
          <form class="inline-form" data-form="contact" data-id="${esc(rec.id)}">
            <div class="field"><label for="contact-note">Log a contact</label><input id="contact-note" name="note" placeholder="Rang, emailed, sent a render…"></div>
            <button type="submit" class="btn" data-write>Log contact</button>
            ${OFFLINE_NOTE}
          </form>
          ${hist.length ? hist.map((h, i) => `<div class="hist-row rise" style="animation-delay:${(0.2 + i * 0.05).toFixed(2)}s">
              <span class="hist-date">${esc(date(h.at))}</span>
              <span><span class="hist-kind">${esc(KIND[h.kind] ?? h.kind)}</span><span class="hist-body">${esc(h.body)}</span></span>
              <span class="avatar avatar-small">${esc(h.actor === 'website' ? '·' : initialsFor(h.actor, members))}</span>
            </div>`).join('') : '<p class="quiet-note">No history yet.</p>'}
          <form class="note-form" data-form="note" data-id="${esc(rec.id)}">
            <div class="field"><label for="note-text">Add a note</label><textarea id="note-text" name="note" rows="3" placeholder="What did they say? What was agreed?"></textarea></div>
            <button type="submit" class="btn btn-outline" data-write>Save note</button>
            ${OFFLINE_NOTE}
          </form>
        </section>
      </div>

      <aside class="client-side">
        <section class="panel panel-linen" aria-labelledby="brief">
          <h2 id="brief" class="display display-s">Their brief</h2>
          ${briefRows.length ? `<dl class="facts">${briefRows.map(([k, l]) => `<dt>${l}</dt><dd>${esc(rec[k])}</dd>`).join('')}</dl>` : '<p class="quiet-note">No brief yet.</p>'}
        </section>
        <section class="panel" aria-labelledby="money">
          <h2 id="money" class="display display-s">Money</h2>
          <dl class="facts facts-money">
            <dt>Quoted</dt><dd>${esc(formatCents(rec.quote_cents) || 'Not quoted')}</dd>
            <dt>Deposit</dt><dd>${rec.deposit_paid_on ? `${esc(formatCents(rec.deposit_cents))} · paid ${esc(plainDate(rec.deposit_paid_on))}` : 'Not paid'}</dd>
            <dt>Balance</dt><dd>${rec.balance_paid_on ? `${esc(formatCents(rec.balance_cents))} · paid ${esc(plainDate(rec.balance_paid_on))}` : 'Not paid'}</dd>
            <dt>Maker's cost</dt><dd>${esc(formatCents(rec.maker_cost_cents) || 'Not set')}</dd>
          </dl>
          <form class="pay-form" data-form="payment" data-id="${esc(rec.id)}">
            <div class="field"><label for="pay-kind">Payment</label><select id="pay-kind" name="kind"><option value="deposit">Deposit</option><option value="balance">Balance</option></select></div>
            <div class="field"><label for="pay-amount">Amount, $</label><input id="pay-amount" name="amount" inputmode="decimal" required></div>
            <div class="field"><label for="pay-on">Paid on</label><input id="pay-on" name="on" type="date" required></div>
            <button type="submit" class="btn btn-outline" data-write>Record payment</button>
            ${OFFLINE_NOTE}
          </form>
        </section>
        <section class="panel" aria-labelledby="maker">
          <h2 id="maker" class="display display-s">With the maker</h2>
          ${rec.maker_ref || rec.maker_sent_on
            ? `<dl class="facts"><dt>Order</dt><dd>${esc(rec.maker_ref ?? '')}</dd><dt>Sent</dt><dd>${esc(plainDate(rec.maker_sent_on))}</dd><dt>Due</dt><dd>${esc(plainDate(rec.maker_due_on))}</dd><dt>Received</dt><dd>${esc(plainDate(rec.maker_received_on) || 'Not yet')}</dd></dl>`
            : '<p class="quiet-note">Not sent yet.</p>'}
        </section>
        <details class="panel">
          <summary class="display display-s">Edit details</summary>
          <form class="details-form" data-form="details" data-id="${esc(rec.id)}">
            ${input('email', 'Email', rec.email, { type: 'email' })}
            ${input('phone', 'Phone', rec.phone, { type: 'tel' })}
            ${input('instagram', 'Instagram', rec.instagram)}
            ${select('segment', 'Segment', SEGMENTS.map((s) => [s, `Segment ${s}`]), rec.segment)}
            ${select('owner_email', 'Looked after by', memberOpts, rec.owner_email)}
            ${input('next_step', 'Next step', rec.next_step)}
            ${select('next_step_owner', 'Next step for', memberOpts, rec.next_step_owner)}
            ${input('next_step_due', 'Next step due', rec.next_step_due, { type: 'date' })}
            ${input('quote_cents', 'Quoted, $', dollars(rec.quote_cents), { cents: true })}
            ${input('maker_cost_cents', "Maker's cost, $", dollars(rec.maker_cost_cents), { cents: true })}
            ${input('maker_ref', 'Maker order', rec.maker_ref)}
            ${input('maker_sent_on', 'Sent to maker', rec.maker_sent_on, { type: 'date' })}
            ${input('maker_due_on', 'Due from maker', rec.maker_due_on, { type: 'date' })}
            ${input('maker_received_on', 'Received', rec.maker_received_on, { type: 'date' })}
            <button type="submit" class="btn" data-write>Save details</button>
            ${OFFLINE_NOTE}
          </form>
        </details>
        ${rec.stage === 'closed' ? '' : `<details class="panel">
          <summary class="display display-s">Close this enquiry</summary>
          <form data-form="close" data-id="${esc(rec.id)}">
            <div class="field"><label for="close-reason">Why it did not go ahead</label><input id="close-reason" name="reason" required></div>
            <button type="submit" class="btn btn-outline" data-write>Close enquiry</button>
            ${OFFLINE_NOTE}
          </form>
        </details>`}
      </aside>
    </div>
  </article>`;
}
