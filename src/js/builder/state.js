import { CHOICE_KEYS, isValid } from './options.js';
import { guideRange } from './price.js';

export const STEPS = ['shape', 'size', 'setting', 'band', 'metal', 'about', 'sent'];

// Reads a "Design one like this" link. Unknown values are dropped, never fatal.
export function parsePreset(search = '') {
  const params = new URLSearchParams(search);
  const preset = {};
  for (const key of CHOICE_KEYS) {
    const v = params.get(key);
    if (v && isValid(key, v)) preset[key] = v;
  }
  const notes = params.get('notes');
  if (notes) preset.notes = notes.slice(0, 500);
  return preset;
}

export function createBuilder(preset = {}) {
  const selection = {};
  for (const key of CHOICE_KEYS) if (preset[key]) selection[key] = preset[key];
  const about = { name: '', email: '', wearsNow: '', date: '', notes: preset.notes || '' };
  let step = CHOICE_KEYS.find((k) => !selection[k]) || 'about';

  const move = (delta) => {
    const i = STEPS.indexOf(step);
    const next = Math.min(Math.max(i + delta, 0), STEPS.indexOf('about'));
    step = STEPS[next];
  };

  return {
    state: () => ({ step, selection: { ...selection }, about: { ...about }, range: guideRange(selection) }),
    choose(key, id) {
      if (CHOICE_KEYS.includes(key) && isValid(key, id)) selection[key] = id;
    },
    setAbout(fields) {
      for (const k of Object.keys(about)) if (typeof fields[k] === 'string') about[k] = fields[k];
    },
    next: () => move(1),
    back: () => move(-1),
    goTo(target) {
      if (STEPS.includes(target)) step = target;
    },
  };
}
