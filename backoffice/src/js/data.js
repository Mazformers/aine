// Reads and writes the back office's data. Online: from Supabase, keeping a copy on the device.
// Offline: from that copy, read-only. Every change also writes a history entry, then reloads,
// so the screens always show what the server holds.

import { STAGES, labelOf, formatCents } from './model.js';
import { MAX_UPLOAD, MAX_PDF, shrinkImage, thumbOf, fetchAsDataUrl } from './images.js';

export const BUCKET = 'commission-files';
const LINK_SECONDS = 3600;

export class OfflineError extends Error {
  constructor() { super('You are offline. Changes will be possible once you reconnect.'); this.name = 'OfflineError'; }
}
export class OfflineEmptyError extends Error {
  constructor() { super('Connect once to load your records.'); this.name = 'OfflineEmptyError'; }
}

async function must(query) {
  const { data, error } = await query;
  if (error) throw new Error(error.message || 'The request failed.');
  return data;
}

export function createData({ client, cache, isOnline, actor, now = () => new Date(), images = { shrink: shrinkImage, thumb: thumbOf }, fetchThumb = fetchAsDataUrl }) {
  const stamp = () => now().toISOString();

  async function fromCache() {
    const snap = await cache.read();
    if (!snap) throw new OfflineEmptyError();
    return { ...snap, offline: true };
  }

  const bucket = () => client.storage.from(BUCKET);
  const sign = async (path) => {
    const { data, error } = await bucket().createSignedUrl(path, LINK_SECONDS);
    if (error) throw new Error(error.message || 'That file could not be opened.');
    return data.signedUrl;
  };

  /** The newest CAD thumbnail of each live commission, as data URLs, for Today and offline. */
  async function liveThumbs(records, files) {
    const previous = (await cache.read())?.thumbs ?? {};
    const out = {};
    await Promise.all(records.filter((r) => r.stage !== 'closed').map(async (r) => {
      const newest = newestCad(files, r.id);
      if (!newest?.thumb_path) return;
      const key = `${newest.id}`;
      if (previous[r.id] && previous[`${r.id}:id`] === key) { out[r.id] = previous[r.id]; out[`${r.id}:id`] = key; return; }
      try { out[r.id] = await fetchThumb(await sign(newest.thumb_path)); out[`${r.id}:id`] = key; } catch { /* shown without a picture */ }
    }));
    return out;
  }

  async function load() {
    if (!isOnline()) return fromCache();
    try {
      const soft = (q) => Promise.resolve(q).then(({ data, error }) => (error ? [] : data ?? []), () => []);
      const [records, histories, members, waitlist, files] = await Promise.all([
        must(client.from('enquiries').select('*').order('created_at', { ascending: false })),
        must(client.from('history').select('*').order('at', { ascending: true })),
        must(client.from('members').select('*')),
        // The waiting list arrived later (0002): a database without it still loads.
        Promise.resolve(client.from('waitlist').select('*').order('joined_at', { ascending: false }))
          .then(({ data, error }) => (error ? [] : data ?? []), () => []),
        // CAD and reports arrived in 1.5 (0003): a database without them still loads.
        soft(client.from('files').select('*').order('uploaded_at', { ascending: true })),
      ]);
      const thumbs = await liveThumbs(records, files);
      const snapshot = { records, histories, members, waitlist, files, thumbs, syncedAt: stamp(), me: actor() };
      await cache.write(snapshot);
      return { ...snapshot, offline: false };
    } catch (err) {
      if (err instanceof OfflineEmptyError) throw err;
      return fromCache();
    }
  }

  async function put(path, blob, contentType) {
    const { error } = await bucket().upload(path, blob, { contentType, upsert: false });
    if (error) throw new Error(error.message || 'That upload did not finish. Please try again.');
  }

  /** Version numbers already taken: live files, and any named in the history, so a removed one is never reused. */
  async function usedVersions(id) {
    const files = await must(client.from('files').select('*').eq('enquiry_id', id));
    const hist = await must(client.from('history').select('*').eq('enquiry_id', id));
    return [
      ...files.filter((f) => f.enquiry_id === id && f.kind === 'cad').map((f) => f.version),
      ...hist.filter((h) => h.enquiry_id === id).map((h) => Number(/^CAD V(\d+) /.exec(h.body)?.[1] ?? 0)),
    ];
  }

  function guard() {
    if (!isOnline()) throw new OfflineError();
  }

  const history = (enquiry_id, kind, body) =>
    must(client.from('history').insert({ enquiry_id, kind, body, actor: actor(), at: stamp() }));
  const change = (id, fields) => must(client.from('enquiries').update(fields).eq('id', id));

  async function write(fn) {
    guard();
    await fn();
    return load();
  }

  return {
    load,
    addEnquiry: (fields) => write(async () => {
      const [row] = await must(client.from('enquiries').insert({ stage: 'enquiry', ...fields }).select());
      await history(row.id, 'created', 'Enquiry added.');
    }),
    logContact: (id, note) => write(async () => {
      await change(id, { last_contact_at: stamp() });
      await history(id, 'contact', note?.trim() || 'Contacted.');
    }),
    moveStage: (id, to) => write(async () => {
      await change(id, { stage: to });
      await history(id, 'stage', `Moved to ${labelOf(STAGES, to)}`);
    }),
    addNote: (id, note) => write(async () => {
      await history(id, 'note', note.trim());
    }),
    update: (id, fields) => write(async () => {
      await change(id, fields);
      await history(id, 'note', 'Details updated.');
    }),
    closeEnquiry: (id, reason) => write(async () => {
      await change(id, { stage: 'closed', closed_reason: reason.trim() });
      await history(id, 'stage', `Closed: ${reason.trim()}`);
    }),
    recordPayment: (id, kind, cents, on) => write(async () => {
      await change(id, { [`${kind}_cents`]: cents, [`${kind}_paid_on`]: on });
      await history(id, 'payment', `${kind === 'deposit' ? 'Deposit' : 'Balance'} of ${formatCents(cents)} paid on ${on}.`);
    }),
    uploadCad: (id, list) => write(async () => {
      const picked = [...list];
      for (const f of picked) {
        if (!String(f.type).startsWith('image/')) throw new Error(`${f.name} is not an image. Add CAD as JPG or PNG.`);
        if (f.size > MAX_UPLOAD) throw new Error(`${f.name} is larger than 25 MB.`);
      }
      const used = await usedVersions(id);
      let next = Math.max(0, ...used) + 1;
      for (const f of picked) {
        const [full, small] = await Promise.all([images.shrink(f), images.thumb(f)]);
        const path = `${id}/cad/v${next}.jpg`;
        const thumb_path = `${id}/cad/v${next}-thumb.jpg`;
        await put(path, full, 'image/jpeg');
        await put(thumb_path, small, 'image/jpeg');
        await must(client.from('files').insert({ enquiry_id: id, kind: 'cad', version: next, path, thumb_path, width: full.width ?? null, height: full.height ?? null, bytes: full.size ?? null, uploaded_by: actor() }));
        await history(id, 'note', `CAD V${next} added.`);
        next += 1;
      }
    }),
    addReport: (id, file) => write(async () => {
      if (file.type !== 'application/pdf') throw new Error('The grading report must be a PDF.');
      if (file.size > MAX_PDF) throw new Error('The grading report must be 10 MB or less.');
      const path = `${id}/report/${now().getTime()}.pdf`;
      await put(path, file, 'application/pdf');
      await must(client.from('files').insert({ enquiry_id: id, kind: 'report', path, bytes: file.size ?? null, uploaded_by: actor() }));
      await history(id, 'note', 'Grading report added.');
    }),
    removeFile: (file) => write(async () => {
      await bucket().remove([file.path, file.thumb_path].filter(Boolean));
      await must(client.from('files').delete().eq('id', file.id));
      await history(file.enquiry_id, 'note', file.kind === 'report' ? 'Report removed.' : `CAD V${file.version} removed.`);
    }),
    deleteEnquiry: (id) => write(async () => {
      const files = await must(client.from('files').select('*').eq('enquiry_id', id)).catch(() => []);
      const paths = files.filter((f) => f.enquiry_id === id).flatMap((f) => [f.path, f.thumb_path]).filter(Boolean);
      if (paths.length) {
        const { error } = await bucket().remove(paths);
        if (error) throw new Error(error.message || 'The files could not be removed. Nothing was deleted.');
      }
      await must(client.from('enquiries').delete().eq('id', id));
    }),
    fileUrl: (path) => sign(path),
    // Market watch (0005). Read straight from the database: it is reference data, not kept offline.
    async loadMarket() {
      const soft = (q) => Promise.resolve(q).then(({ data, error }) => (error ? [] : data ?? []), () => []);
      const order = (t, col) => soft(client.from(t).select('*').order(col, { ascending: true }));
      const [competitors, products, variants, prices, runs] = await Promise.all([
        order('competitors', 'name'), order('market_products', 'first_seen_at'), order('market_variants', 'last_seen_at'),
        order('market_prices', 'seen_at'), order('market_runs', 'started_at'),
      ]);
      return { competitors, products, variants, prices, runs };
    },
    addCompetitor: ({ name, url }) => write(async () => {
      const clean = String(name ?? '').trim();
      if (!clean) throw new Error('Give the competitor a name.');
      await must(client.from('competitors').insert({ name: clean.slice(0, 120), url: originOf(url), check_requested: true }));
    }),
    setCompetitor: (id, { active }) => write(() => must(client.from('competitors').update({ active: Boolean(active) }).eq('id', id))),
    requestCheck: (id) => write(() => must(client.from('competitors').update({ check_requested: true }).eq('id', id))),
    signOutClear: () => cache.clear(),
    cachedIdentity: async () => (await cache.read())?.me ?? null,
  };
}

/** The newest CAD version of a commission, or null. */
export function newestCad(files, enquiryId) {
  return (files ?? []).filter((f) => f.enquiry_id === enquiryId && f.kind === 'cad').sort((a, b) => b.version - a.version)[0] ?? null;
}

/** A competitor's website as its home page: https, lower case, no path. */
export function originOf(input) {
  const raw = String(input ?? '').trim();
  const fail = () => { throw new Error('Enter a website address, for example vyor.com.au'); };
  if (!raw || /\s/.test(raw)) fail();
  let u;
  try { u = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`); } catch { fail(); }
  if (!['http:', 'https:'].includes(u.protocol) || !u.hostname.includes('.')) fail();
  return `https://${u.hostname.toLowerCase()}`;
}
