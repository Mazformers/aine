import { BRIEF_ENDPOINT, SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';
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

function post(fetchImpl, url, init) {
  try {
    return Promise.resolve(fetchImpl(url, init)).then((res) => Boolean(res && res.ok), () => false);
  } catch {
    return Promise.resolve(false);
  }
}

const isPlaceholder = (url, key) => !url || url.includes('YOUR-PROJECT') || !key || key === 'YOUR-ANON-KEY';

export function createSender(fetchImpl = (...a) => fetch(...a), { supabaseUrl = SUPABASE_URL, anonKey = SUPABASE_ANON_KEY } = {}) {
  let inFlight = null;
  const backOffice = !isPlaceholder(supabaseUrl, anonKey);
  const sender = {
    sending: false,
    send(fields) {
      if (inFlight) return inFlight;
      sender.sending = true;
      const requests = [post(fetchImpl, AJAX_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(fields),
      })];
      if (backOffice) {
        const payload = Object.fromEntries(Object.entries(fields).filter(([k]) => !k.startsWith('_')));
        requests.push(post(fetchImpl, `${supabaseUrl.replace(/\/$/, '')}/rest/v1/rpc/submit_brief`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: anonKey, Authorization: `Bearer ${anonKey}` },
          body: JSON.stringify({ payload }),
        }));
      }
      inFlight = Promise.all(requests)
        .then((oks) => (oks.some(Boolean) ? { ok: true } : { ok: false, error: SEND_ERROR }))
        .finally(() => { sender.sending = false; inFlight = null; });
      return inFlight;
    },
  };
  return sender;
}
