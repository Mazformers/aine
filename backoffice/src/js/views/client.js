import { esc } from '../html.js';
import { STAGES, BOARD_STAGES, SOURCES, SEGMENTS, OPTIONS, labelOf, nextStage, formatCents, optionId, optionLabel, displayName } from '../model.js';
import { ringDrawing } from '../ring-drawing.js';
import { pieceLine, initialsFor } from './today.js';

const OFFLINE_NOTE = '<p class="offline-note">You are offline. Changes will be possible once you reconnect.</p>';
const date = (iso) => new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', timeZone: 'Australia/Sydney' }).format(new Date(iso));
const plainDate = (d) => (d ? new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`)) : '');
const KIND = { contact: 'Contact', note: 'Note', stage: 'Stage', payment: 'Payment', created: 'Added' };

const BRIEF = [
  ['guide_range', 'Guide shown'], ['wears_now', 'Wears now'], ['occasion_date', 'Date'], ['notes', 'Notes'],
];

// The stone and setting, in the order a jeweller reads them. [field, label, kind]
export const SPEC = [
  ['diamond_type', 'Diamond type', 'pick'], ['shape', 'Shape', 'pick'], ['size', 'Size asked for', 'pick'],
  ['carat', 'Carat', 'number'], ['colour', 'Colour', 'pick'], ['clarity', 'Clarity', 'pick'], ['cut', 'Cut', 'pick'],
  ['report_number', 'Grading report number', 'text'],
  ['setting', 'Setting', 'pick'], ['claws', 'Claws', 'pick'], ['head', 'Basket', 'pick'],
  ['side_shape', 'Side stone shape', 'pick'], ['side_count', 'Side stones', 'number'],
  ['band', 'Band', 'pick'], ['band_width_mm', 'Band width, mm', 'number'], ['metal', 'Metal', 'pick'], ['ring_size', 'Ring size', 'pick'],
];
const STEP = { carat: '0.01', band_width_mm: '0.1', side_count: '1' };
const listFor = (field) => OPTIONS[field === 'side_shape' ? 'shape' : field];
const blank = (v) => v === null || v === undefined || String(v).trim() === '';

/** Notes with a line for each answer that matched no option, so changing to a pick list loses nothing. */
export function notesWithLegacy(notes, legacy) {
  const lines = legacy.map(([label, text]) => `${label} as written: ${text}`);
  return [notes?.trim(), ...lines].filter(Boolean).join('\n');
}

const input = (name, label, value, { type = 'text', cents = false } = {}) => `<div class="field">
    <label for="f-${name}">${label}</label>
    <input id="f-${name}" name="${name}" type="${type}" value="${esc(value ?? '')}"${cents ? ' data-cents inputmode="decimal"' : ''}>
  </div>`;
const select = (name, label, options, value) => `<div class="field">
    <label for="f-${name}">${label}</label>
    <select id="f-${name}" name="${name}"><option value="">Not set</option>${options.map(([v, t]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
  </div>`;
const dollars = (c) => (Number.isFinite(c) ? String(c / 100) : '');
const fileDate = (iso) => new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', timeZone: 'Australia/Sydney' }).format(new Date(iso));
const possessive = (name) => `${name}’s`;

function pickSelect(field, label, value) {
  const id = optionId(field, value);
  const legacy = !id && !blank(value) ? ` data-legacy="${esc(String(value).trim())}"` : '';
  return `<div class="field">
    <label for="f-${field}">${label}</label>
    <select id="f-${field}" name="${field}"${legacy}><option value="">Not set</option>${listFor(field).map((o) => `<option value="${esc(o.id)}"${o.id === id ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select>
  </div>`;
}
const numberInput = (field, label, value) => `<div class="field">
    <label for="f-${field}">${label}</label>
    <input id="f-${field}" name="${field}" type="number" step="${STEP[field]}"${field === 'side_count' ? ' min="0"' : ' min="0"'} inputmode="decimal" value="${esc(blank(value) ? '' : String(Number(value)))}" data-number>
  </div>`;

function specPanel(rec, report) {
  const rows = SPEC.filter(([f]) => !blank(rec[f])).map(([f, label, kind]) => {
    if (kind !== 'pick') return `<dt>${label}</dt><dd>${esc(kind === 'number' ? String(Number(rec[f])) : rec[f])}</dd>`;
    return optionId(f, rec[f]) ? `<dt>${label}</dt><dd>${esc(optionLabel(f, rec[f]))}</dd>` : `<dt>${label}</dt><dd class="as-written">As written: ${esc(String(rec[f]).trim())}</dd>`;
  });
  return `<section class="panel panel-linen" aria-labelledby="spec">
      <h2 id="spec" class="display display-s">The stone and setting</h2>
      ${rows.length ? `<dl class="facts">${rows.join('')}</dl>` : '<p class="quiet-note">Nothing chosen yet. Use Edit details.</p>'}
      <div class="report-row">
        ${report ? `<button type="button" class="btn btn-outline" data-action="open-file" data-path="${esc(report.path)}">Open grading report</button>
        <button type="button" class="link-button" data-action="remove-file" data-file="${esc(report.id)}" data-write>Remove report</button>` : ''}
        <label class="btn btn-outline file-button">${report ? 'Replace report' : 'Add report (PDF)'}<input type="file" accept="application/pdf" data-upload="report" data-id="${esc(rec.id)}" data-write class="visually-hidden"></label>
      </div>
    </section>`;
}

function cadPanel(rec, cads, thumb, shownVersion) {
  const upload = `<label class="btn btn-light file-button">Add CAD<input type="file" accept="image/*" multiple data-upload="cad" data-id="${esc(rec.id)}" data-write class="visually-hidden"></label>`;
  if (!cads.length) return `<div class="client-ring rise">${ringDrawing({ shape: optionId('shape', rec.shape) ?? rec.shape, setting: optionId('setting', rec.setting) ?? rec.setting })}<div class="cad-actions">${upload}</div></div>`;
  const newest = cads[0];
  const shown = cads.find((c) => c.version === shownVersion) ?? newest;
  const src = shown === newest && thumb ? thumb : '';
  return `<figure class="client-cad rise">
      <img class="cad-main" alt="${esc(`CAD V${shown.version} for ${rec.client_name}`)}" data-cad-path="${esc(shown.path)}" data-thumb-path="${esc(shown.thumb_path ?? '')}"${src ? ` src="${esc(src)}"` : ''} width="480" height="360">
      <figcaption class="cad-caption">V${shown.version} · ${esc(fileDate(shown.uploaded_at))}${shown === newest ? ' · newest' : ''}</figcaption>
      ${cads.length > 1 ? `<div class="cad-versions" role="group" aria-label="CAD versions">${cads.map((c) => `<button type="button" class="cad-version${c === shown ? ' is-shown' : ''}" data-action="show-cad" data-version="${c.version}" aria-pressed="${c === shown}">V${c.version}</button>`).join('')}</div>` : ''}
      <div class="cad-actions">${upload}<button type="button" class="link-button link-light" data-action="remove-file" data-file="${esc(shown.id)}" data-write>Remove V${shown.version}</button></div>
    </figure>`;
}

function stageLine(rec) {
  const at = BOARD_STAGES.findIndex((s) => s.id === rec.stage);
  const pct = at <= 0 ? 0 : (at / (BOARD_STAGES.length - 1)) * 100;
  return `<section class="stage-line" aria-label="Stage: ${esc(labelOf(STAGES, rec.stage))}">
      <div class="stage-track"><div class="track" style="width:${pct.toFixed(1)}%"></div></div>
      <ol class="stage-steps">${BOARD_STAGES.map((s, i) => `<li class="${i < at ? 'done' : i === at ? 'here' : ''}"${i === at ? ' aria-current="step"' : ''}><span class="stage-dot" aria-hidden="true"></span>${esc(s.label)}</li>`).join('')}</ol>
    </section>`;
}

export function renderClient({ rec, history, members, now, files = [], thumb, shownVersion }) {
  const mine = files.filter((f) => f.enquiry_id === rec.id);
  const cads = mine.filter((f) => f.kind === 'cad').sort((a, b) => b.version - a.version);
  const report = mine.filter((f) => f.kind === 'report').sort((a, b) => (a.uploaded_at < b.uploaded_at ? 1 : -1))[0];
  const photo = mine.filter((f) => f.kind === 'inspiration').sort((a, b) => (a.uploaded_at < b.uploaded_at ? 1 : -1))[0];
  const next = rec.stage === 'closed' ? null : nextStage(rec.stage);
  const facts = [pieceLine(rec), formatCents(rec.quote_cents) && `quoted ${formatCents(rec.quote_cents)}`, rec.segment && `Segment ${rec.segment}`, labelOf(SOURCES, rec.source)].filter(Boolean);
  const briefRows = BRIEF.filter(([k]) => rec[k]);
  const hist = [...history].sort((a, b) => (a.at < b.at ? 1 : -1));
  const memberOpts = members.map((m) => [m.email, displayName(m)]);
  const nextStep = rec.next_step
    ? `<div class="next-step rise"><div><p class="label">Next step · ${esc(displayName(members.find((m) => m.email === rec.next_step_owner)) || 'Anyone')}</p><p class="next-text">${esc(rec.next_step)}</p></div>${rec.next_step_due ? `<span class="next-due">Due ${esc(plainDate(rec.next_step_due))}</span>` : ''}</div>`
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
      ${cadPanel(rec, cads, thumb, shownVersion)}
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
        ${specPanel(rec, report)}
        <section class="panel" aria-labelledby="brief">
          <h2 id="brief" class="display display-s">Their brief</h2>
          ${briefRows.length ? `<dl class="facts">${briefRows.map(([k, l]) => `<dt>${l}</dt><dd>${esc(rec[k])}</dd>`).join('')}</dl>` : photo ? '' : '<p class="quiet-note">No brief yet.</p>'}
          ${photo ? `<button type="button" class="btn btn-outline" data-action="open-file" data-path="${esc(photo.path)}">Open the photo they sent</button>` : ''}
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
            <fieldset class="spec-fields"><legend class="label">The stone and setting</legend>
            ${SPEC.map(([f, label, kind]) => (kind === 'pick' ? pickSelect(f, label, rec[f]) : kind === 'number' ? numberInput(f, label, rec[f]) : input(f, label, rec[f]))).join('')}
            </fieldset>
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
        <details class="panel panel-danger">
          <summary class="display display-s">Delete this commission</summary>
          <p class="danger-line">Delete ${esc(possessive(rec.client_name))} commission? Its history, CAD and report go too. This cannot be undone.</p>
          <div class="danger-actions">
            <button type="button" class="btn btn-danger" data-action="delete" data-id="${esc(rec.id)}" data-write>Delete for good</button>
            <button type="button" class="btn btn-outline" data-action="keep">Keep it</button>
          </div>
          ${OFFLINE_NOTE}
        </details>
      </aside>
    </div>
  </article>`;
}
