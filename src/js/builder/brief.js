import { BRIEF_ENDPOINT } from '../config.js';
import { CHOICE_KEYS, labelFor } from './options.js';
import { formatRange } from './price.js';

export const SEND_ERROR = 'Your brief did not send. Your answers are still here; please try again.';

export function validateAbout(about = {}) {
  const errors = [];
  if (!(about.name || '').trim()) errors.push('Please tell us your name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((about.email || '').trim())) errors.push('Please check your email address.');
  return errors;
}

export function buildBrief({ selection = {}, about = {}, range }) {
  const fields = {
    _subject: `New AÏNE brief from ${(about.name || '').trim()}`,
    name: (about.name || '').trim(),
    email: (about.email || '').trim(),
    wears_now: about.wearsNow || '',
    date: about.date || '',
    notes: about.notes || '',
  };
  for (const key of CHOICE_KEYS) fields[key] = labelFor(key, selection[key]);
  fields.guide_range = range ? formatRange(range) : 'Not shown';
  fields._template = 'table';
  fields._captcha = 'false';
  return fields;
}

// FormSubmit answers JSON on its /ajax/ path.
const AJAX_ENDPOINT = BRIEF_ENDPOINT.replace('formsubmit.co/', 'formsubmit.co/ajax/');

export function createSender(fetchImpl = (...a) => fetch(...a)) {
  let inFlight = null;
  const sender = {
    sending: false,
    send(fields) {
      if (inFlight) return inFlight;
      sender.sending = true;
      let request;
      try {
        request = Promise.resolve(fetchImpl(AJAX_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(fields),
        }));
      } catch (e) {
        request = Promise.reject(e);
      }
      inFlight = request
        .then((res) => (res && res.ok ? { ok: true } : { ok: false, error: SEND_ERROR }))
        .catch(() => ({ ok: false, error: SEND_ERROR }))
        .finally(() => { sender.sending = false; inFlight = null; });
      return inFlight;
    },
  };
  return sender;
}
