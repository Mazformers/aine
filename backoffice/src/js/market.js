// Market watch maths: the pricing matrix, AÏNE's guide price beside it, and what changed.
// Only live products and complete variants count, so like is always compared with like.

import { quote } from './aine-price/price.js';
import { RATES, SETTINGS } from './aine-price/rates.js';

export const BANDS = [
  { id: '0.5', label: '0.5 to 0.99 ct', from: 0.5, to: 0.99 },
  { id: '1', label: '1 to 1.49 ct', from: 1, to: 1.49 },
  { id: '1.5', label: '1.5 to 1.99 ct', from: 1.5, to: 1.99 },
  { id: '2', label: '2 to 2.99 ct', from: 2, to: 2.99 },
  { id: '3', label: '3 ct and above', from: 3, to: Infinity },
];
export const THIN = 3;

export function median(list) {
  const s = list.filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (!s.length) return null;
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

const bandOf = (carat) => BANDS.find((b) => carat >= b.from && carat < (b.to === Infinity ? Infinity : b.to + 0.01)) ?? null;
const builderBand = (band) => (band === 'pave' || band === 'half-pave' ? 'pave' : band === 'split-shank' ? 'split' : 'plain');

/** AÏNE's guide price in cents for a laboratory-grown ring, from the website builder's rate card. Null where the card does not cover it. */
export function aineGuide(pick, carat) {
  const setting = pick.setting === 'any' ? 'solitaire' : pick.setting;
  if (pick.piece !== 'ring' || pick.stone_type !== 'laboratory-grown') return null;
  if (!SETTINGS[setting] || !RATES.metal[pick.metal] || !pick.shape) return null;
  const dollars = quote({ shape: pick.shape, carat, setting, band: builderBand(pick.band), metal: pick.metal, grams: SETTINGS[setting].grams[0] });
  return Number.isFinite(dollars) ? dollars * 100 : null;
}

/** The pricing matrix for one kind of piece: a row per carat band. */
export function matrix({ variants, products, competitors, pick }) {
  const live = new Map(products.filter((p) => !p.removed_at).map((p) => [p.id, p]));
  const hits = variants.filter((v) => {
    const p = live.get(v.product_id);
    return v.complete && p && (p.piece ?? 'ring') === pick.piece
      && v.shape === pick.shape && v.metal === pick.metal && v.stone_type === pick.stone_type
      && (pick.setting === 'any' || v.setting === pick.setting)
      && Number.isFinite(Number(v.carat)) && Number.isFinite(v.price_cents);
  });
  const rows = BANDS.map((band) => {
    const inBand = hits.filter((v) => bandOf(Number(v.carat)) === band);
    const prices = inBand.map((v) => v.price_cents);
    const typical = median(prices);
    const aine = aineGuide(pick, band.from);
    const byCompetitor = {};
    for (const c of competitors) {
      const theirs = inBand.filter((v) => live.get(v.product_id).competitor_id === c.id).map((v) => v.price_cents);
      if (theirs.length) byCompetitor[c.id] = { n: theirs.length, typical: median(theirs) };
    }
    return {
      band,
      n: prices.length,
      low: prices.length ? Math.min(...prices) : null,
      typical,
      high: prices.length ? Math.max(...prices) : null,
      thin: prices.length < THIN,
      aine,
      gap: aine !== null && typical ? (aine - typical) / typical : null,
      byCompetitor,
      variants: inBand,
    };
  });
  return { rows };
}

/** New, removed and re-priced pieces since a date, newest first. */
export function changes({ products, variants, prices, since }) {
  const after = (iso) => iso && new Date(iso) >= since;
  const byId = new Map(products.map((p) => [p.id, p]));
  const out = [];
  for (const p of products) {
    if (after(p.first_seen_at)) out.push({ kind: 'new', at: p.first_seen_at, product: p });
    if (after(p.removed_at)) out.push({ kind: 'removed', at: p.removed_at, product: p });
  }
  const variantById = new Map(variants.map((v) => [v.id, v]));
  const series = new Map();
  for (const row of prices) {
    if (!series.has(row.variant_id)) series.set(row.variant_id, []);
    series.get(row.variant_id).push(row);
  }
  for (const [id, rows] of series) {
    const variant = variantById.get(id);
    const product = variant && byId.get(variant.product_id);
    if (!product) continue;
    rows.sort((a, b) => (a.seen_at < b.seen_at ? -1 : 1));
    for (let i = 1; i < rows.length; i++) {
      if (!after(rows[i].seen_at) || rows[i].price_cents === rows[i - 1].price_cents) continue;
      const from = rows[i - 1].price_cents;
      const to = rows[i].price_cents;
      out.push({ kind: 'price', at: rows[i].seen_at, product, variant, from, to, pct: Math.round(((to - from) / from) * 10000) / 10000 });
    }
  }
  return out.sort((a, b) => (a.at < b.at ? 1 : -1));
}
