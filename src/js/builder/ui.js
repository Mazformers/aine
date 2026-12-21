import { createBuilder, parsePreset } from './state.js';
import { renderStep } from './view.js';
import { renderDrawing } from './drawing.js';
import { validateAbout, buildBrief, createSender } from './brief.js';

const panel = document.getElementById('builder-panel');
const drawing = document.getElementById('builder-drawing');
const builder = createBuilder(parsePreset(location.search));
const sender = createSender();
let error = '';

function collectAbout() {
  const form = panel.querySelector('[data-form="about"]');
  if (!form) return;
  const get = (id) => form.elements[id]?.value ?? '';
  builder.setAbout({ name: get('name'), email: get('email'), wearsNow: get('wearsNow'), date: get('date'), notes: get('notes') });
}

function render({ focus = true } = {}) {
  const state = builder.state();
  panel.innerHTML = renderStep(state, { error, sending: sender.sending });
  drawing.innerHTML = renderDrawing(state.selection);
  if (focus) panel.querySelector('h2')?.focus({ preventScroll: true });
}

panel.addEventListener('click', (e) => {
  const choose = e.target.closest('[data-choose]');
  const action = e.target.closest('[data-action]');
  const goto = e.target.closest('[data-goto]');
  if (choose) {
    const [key, id] = choose.dataset.choose.split(':');
    builder.choose(key, id);
    render({ focus: false });
    panel.querySelector(`[data-choose="${key}:${id}"]`)?.focus();
  } else if (goto) {
    collectAbout();
    builder.goTo(goto.dataset.goto);
    render();
  } else if (action && action.dataset.action === 'next') {
    builder.next();
    render();
  } else if (action && action.dataset.action === 'back') {
    collectAbout();
    error = '';
    builder.back();
    render();
  }
});

panel.addEventListener('input', () => collectAbout());

panel.addEventListener('submit', async (e) => {
  e.preventDefault();
  collectAbout();
  const problems = validateAbout(builder.state().about);
  if (problems.length) {
    error = problems.join(' ');
    render({ focus: false });
    panel.querySelector('[role="alert"]')?.scrollIntoView({ block: 'center' });
    return;
  }
  error = '';
  const pending = sender.send(buildBrief(builder.state()));
  render({ focus: false });
  const result = await pending;
  if (result.ok) builder.goTo('sent');
  else error = result.error;
  render();
});

render({ focus: false });
