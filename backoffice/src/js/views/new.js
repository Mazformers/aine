import { esc } from '../html.js';
import { SOURCES, SEGMENTS, OPTIONS, optionId, displayName } from '../model.js';
import { notesWithLegacy } from './client.js';

// The brief's choices in the order the website builder asks for them.
const PICKS = [['diamond_type', 'Diamond type'], ['shape', 'Shape'], ['size', 'Size'], ['setting', 'Setting'], ['band', 'Band'], ['metal', 'Metal']];

/** A pasted brief as form values: choices become options; text that matches none is kept in the notes. */
export function briefToFields(found) {
  const out = { ...found };
  const legacy = [];
  for (const [f, label] of PICKS) {
    if (!(f in found)) continue;
    const id = optionId(f, found[f]);
    out[f] = id ?? '';
    if (!id) legacy.push([label, String(found[f]).trim()]);
  }
  if (legacy.length) out.notes = notesWithLegacy(found.notes, legacy);
  return out;
}

const field = (name, label, draft, type = 'text') => `<div class="field">
    <label for="n-${name}">${label}</label>
    <input id="n-${name}" name="${name}" type="${type}" value="${esc(draft[name] ?? '')}">
  </div>`;
const choice = (name, label, options, value, empty) => `<div class="field">
    <label for="n-${name}">${label}</label>
    <select id="n-${name}" name="${name}">${empty ? `<option value="">${empty}</option>` : ''}${options.map(([v, t]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
  </div>`;

export function renderNew({ draft = {}, members, me }) {
  return `<section class="page page-form">
    <header class="page-head rise">
      <p class="label">New enquiry</p>
      <h1 class="display display-l">Who got in touch?</h1>
      <p class="lede">Add a DM, an email or a referral. For a website brief, paste the email and the details fill themselves.</p>
    </header>
    <form class="new-form" data-form="new">
      <div class="field field-wide">
        <label for="n-paste">Paste a website brief (optional)</label>
        <textarea id="n-paste" name="paste" rows="4" data-paste placeholder="Paste the whole brief email here"></textarea>
      </div>
      <fieldset><legend class="label">The person</legend>
        ${field('client_name', 'Name', draft)}
        ${field('email', 'Email', draft, 'email')}
        ${field('phone', 'Phone', draft, 'tel')}
        ${field('instagram', 'Instagram', draft)}
        ${field('for_whom', 'Who it is for', draft)}
        ${choice('source', 'Came from', SOURCES.map((s) => [s.id, s.label]), draft.source ?? 'instagram')}
        ${choice('segment', 'Segment', SEGMENTS.map((s) => [s, `Segment ${s}`]), draft.segment, 'Not sure yet')}
        ${choice('owner_email', 'Looked after by', members.map((m) => [m.email, displayName(m)]), draft.owner_email ?? me, 'Nobody yet')}
      </fieldset>
      <fieldset><legend class="label">What they want</legend>
        ${PICKS.map(([f, label]) => choice(f, label, OPTIONS[f].map((o) => [o.id, o.label]), optionId(f, draft[f]), 'Not sure yet')).join('')}
        ${field('guide_range', 'Guide price shown', draft)}
        ${field('wears_now', 'What they wear now', draft)}
        ${field('occasion_date', 'Date', draft)}
        <div class="field field-wide"><label for="n-notes">Notes</label><textarea id="n-notes" name="notes" rows="3">${esc(draft.notes ?? '')}</textarea></div>
      </fieldset>
      <div class="form-actions">
        <button type="submit" class="btn" data-write>Add enquiry</button>
        <p class="offline-note">You are offline. Changes will be possible once you reconnect.</p>
      </div>
    </form>
  </section>`;
}
