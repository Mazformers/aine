// Turns a website brief email, pasted as text, into enquiry fields.
// FormSubmit's table email arrives as "key<tab>value" lines; colons and wide spaces also work.

const KEYS = {
  name: 'client_name',
  email: 'email',
  wears_now: 'wears_now',
  date: 'occasion_date',
  notes: 'notes',
  shape: 'shape',
  size: 'size',
  setting: 'setting',
  band: 'band',
  metal: 'metal',
  guide_range: 'guide_range',
};
const EMPTY = new Set(['', 'not sure', 'not shown']);
const LINE = /^\s*([A-Za-z][A-Za-z_ ]*?)\s*(?:\t|:|\s{2,})\s*(.*?)\s*$/;

export function parseBrief(text) {
  const out = {};
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const m = LINE.exec(line);
    if (!m) continue;
    const field = KEYS[m[1].toLowerCase().replace(/\s+/g, '_')];
    if (!field || EMPTY.has(m[2].toLowerCase())) continue;
    out[field] = m[2];
  }
  return out;
}
