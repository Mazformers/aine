import { OPTIONS, CHOICE_KEYS, labelFor } from './options.js';
import { formatRange } from './price.js';
import { STONE_PATHS } from './drawing.js';

const HEADINGS = {
  shape: 'Begin with a shape',
  size: 'How large a stone?',
  setting: 'How is it held?',
  band: 'The band',
  metal: 'The metal',
};

const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function priceLine(range) {
  const text = range ? formatRange(range) : 'Choose a shape to see a guide price.';
  return `<p class="builder-price"><span class="label">Guide price</span><span>${esc(text)}</span></p>`;
}

function summary(selection, step) {
  const rows = CHOICE_KEYS.filter((k) => selection[k] && k !== step)
    .map((k) => `<li><span class="label">${k}</span><button type="button" class="summary-change" data-goto="${k}">${esc(labelFor(k, selection[k]))}</button></li>`);
  return rows.length ? `<ul class="builder-summary">${rows.join('')}</ul>` : '';
}

function stoneIcon(id) {
  if (!STONE_PATHS[id]) return '';
  return `<svg viewBox="146 62 108 116" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><path d="${STONE_PATHS[id]}"/></svg>`;
}

function choiceStep(state) {
  const { step, selection } = state;
  const n = CHOICE_KEYS.indexOf(step) + 1;
  const buttons = OPTIONS[step].map((o) => {
    const on = selection[step] === o.id;
    return `<button type="button" class="choice" data-choose="${step}:${o.id}" aria-pressed="${on}">${step === 'shape' ? stoneIcon(o.id) : ''}<span>${esc(o.label)}</span></button>`;
  }).join('');
  const back = step === 'shape' ? '' : '<button type="button" class="link-button" data-action="back">Back</button>';
  return `<p class="label">Step ${n} of 6</p>
<h2 class="display display-m" tabindex="-1">${HEADINGS[step]}</h2>
<div class="choices" role="group" aria-label="${HEADINGS[step]}">${buttons}</div>
${priceLine(state.range)}
<div class="builder-actions">${back}<button type="button" class="btn" data-action="next">Continue</button></div>
${summary(selection, step)}`;
}

function field(id, label, value, { type = 'text', area = false, hint = '' } = {}) {
  const control = area
    ? `<textarea id="${id}" name="${id}" rows="3">${esc(value)}</textarea>`
    : `<input id="${id}" name="${id}" type="${type}" value="${esc(value)}"${type === 'email' ? ' autocomplete="email"' : id === 'name' ? ' autocomplete="name"' : ''}>`;
  return `<div class="field"><label for="${id}">${label}</label>${hint ? `<p class="hint">${hint}</p>` : ''}${control}</div>`;
}

function aboutStep(state, { error = '', sending = false }) {
  const a = state.about;
  return `<p class="label">Step 6 of 6</p>
<h2 class="display display-m" tabindex="-1">Tell us about them</h2>
<form class="builder-form" data-form="about" novalidate>
${field('name', 'Your name', a.name)}
${field('email', 'Your email', a.email, { type: 'email' })}
${field('wearsNow', 'What do they wear now?', a.wearsNow, { area: true, hint: 'Gold or silver, delicate or bold, anything they never take off.' })}
${field('date', 'Is there a date?', a.date)}
${field('notes', 'Anything else?', a.notes, { area: true })}
${priceLine(state.range)}
<p class="error" role="alert">${esc(error)}</p>
<div class="builder-actions"><button type="button" class="link-button" data-action="back">Back</button><button type="submit" class="btn" data-action="send"${sending ? ' disabled' : ''}>${sending ? 'Sending' : 'Send your brief'}</button></div>
</form>
${summary(state.selection, '')}`;
}

function sentStep() {
  return `<h2 class="display display-l" tabindex="-1">Received.</h2>
<p class="lede">A person will reply within 24 hours with our recommendation and a render. Nothing is owed until you approve a render.</p>
<a class="link" href="index.html">Return home</a>`;
}

export function renderStep(state, options = {}) {
  if (state.step === 'about') return aboutStep(state, options);
  if (state.step === 'sent') return sentStep();
  return choiceStep(state);
}
