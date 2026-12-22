// Reads and writes the back office's data. Online: from Supabase, keeping a copy on the device.
// Offline: from that copy, read-only. Every change also writes a history entry, then reloads,
// so the screens always show what the server holds.

import { STAGES, labelOf, formatCents } from './model.js';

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

export function createData({ client, cache, isOnline, actor, now = () => new Date() }) {
  const stamp = () => now().toISOString();

  async function fromCache() {
    const snap = await cache.read();
    if (!snap) throw new OfflineEmptyError();
    return { ...snap, offline: true };
  }

  async function load() {
    if (!isOnline()) return fromCache();
    try {
      const [records, histories, members, waitlist] = await Promise.all([
        must(client.from('enquiries').select('*').order('created_at', { ascending: false })),
        must(client.from('history').select('*').order('at', { ascending: true })),
        must(client.from('members').select('*')),
        // The waiting list arrived later (0002): a database without it still loads.
        Promise.resolve(client.from('waitlist').select('*').order('joined_at', { ascending: false }))
          .then(({ data, error }) => (error ? [] : data ?? []), () => []),
      ]);
      const snapshot = { records, histories, members, waitlist, syncedAt: stamp(), me: actor() };
      await cache.write(snapshot);
      return { ...snapshot, offline: false };
    } catch (err) {
      if (err instanceof OfflineEmptyError) throw err;
      return fromCache();
    }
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
    signOutClear: () => cache.clear(),
    cachedIdentity: async () => (await cache.read())?.me ?? null,
  };
}
