// Run by .github/workflows/market.yml every hour. Collects each active competitor that is due:
// never checked, last checked 7 or more days ago, or with Check now pressed in the back office.
// Secrets come from GitHub Actions: SUPABASE_URL and SUPABASE_SECRET_KEY. Nothing is printed but counts.

import { collectSite, saveRun, restDb } from './collect.mjs';

const WEEK = 7 * 24 * 3600 * 1000;

export function isDue(c, now) {
  if (!c.active) return false;
  if (c.check_requested || !c.last_checked_at) return true;
  return now - new Date(c.last_checked_at).getTime() >= WEEK - 3600 * 1000;
}

export async function main({ env = process.env, fetch = globalThis.fetch, log = console.log, now = () => new Date() } = {}) {
  const { SUPABASE_URL, SUPABASE_SECRET_KEY } = env;
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) throw new Error('SUPABASE_URL and SUPABASE_SECRET_KEY must be set as GitHub Actions secrets.');
  const db = restDb(SUPABASE_URL, SUPABASE_SECRET_KEY, fetch);
  const due = (await db.select('competitors', { active: true })).filter((c) => isDue(c, now().getTime()));
  if (!due.length) { log('Nothing due.'); return; }
  for (const c of due) {
    let result;
    try {
      result = await collectSite(c, { fetch });
    } catch (err) {
      result = { method: c.method ?? 'none', status: 'error', note: `Collection failed: ${String(err.message).slice(0, 200)}`, products: [] };
    }
    try {
      const counts = await saveRun(db, c, result, now());
      log(`${c.name}: ${result.status}${result.note ? ` (${result.note})` : ''}, ${counts.found} found, ${counts.added} new, ${counts.removed} removed, ${counts.changed} price changes.`);
    } catch (err) {
      log(`${c.name}: could not save (${String(err.message).slice(0, 200)}).`);
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => { console.error(err.message); process.exit(1); });
}
