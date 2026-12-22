import { OPTIONS, CHOICE_KEYS } from './options.js';
import { RATES, SETTINGS, BANDS } from './rates.js';

function stoneCost(shape, carat) {
  const column = RATES.stones[shape] || RATES.stones.fancy;
  const { carats } = RATES.stones;
  if (carat <= carats[0]) return column[0];
  for (let i = 1; i < carats.length; i++) {
    if (carat <= carats[i]) {
      const t = (carat - carats[i - 1]) / (carats[i] - carats[i - 1]);
      return column[i - 1] + t * (column[i] - column[i - 1]);
    }
  }
  return column[column.length - 1];
}

function meleeCost({ count, mm }) {
  return count * ((RATES.melee[mm] ?? 0) + RATES.meleeSetting);
}

function multipleFor(cost) {
  let m = RATES.multiples[0].multiple;
  for (const band of RATES.multiples) if (cost >= band.from) m = band.multiple;
  return m;
}

// Price of one fully specified ring, in AUD including GST, rounded to $50.
export function quote(spec, overrides = {}) {
  const setting = SETTINGS[spec.setting];
  const band = BANDS[spec.band];
  const complexity = Math.min(2, setting.complexity + band.complexity);
  let cost = stoneCost(spec.shape, spec.carat)
    + meleeCost(overrides.melee ?? setting.melee)
    + meleeCost(band.melee)
    + (setting.sideStones ?? 0) * (stoneCost('round', 0.5) + RATES.centreSetting)
    + spec.grams * RATES.metal[spec.metal]
    + RATES.baseRing + RATES.centreSetting
    + RATES.complexity[complexity]
    + RATES.packaging + RATES.sizer + RATES.shipping;
  const sale = cost * multipleFor(cost) * RATES.gst;
  return Math.round(sale / RATES.roundTo) * RATES.roundTo;
}

function candidates(selection, key) {
  const v = selection[key];
  const all = OPTIONS[key].filter((o) => o.id !== 'unsure');
  if (v && v !== 'unsure') return all.filter((o) => o.id === v);
  return all;
}

// The guide range for a partial selection, or null before a shape is chosen.
export function guideRange(selection) {
  if (!selection || !selection.shape) return null;
  const lists = Object.fromEntries(CHOICE_KEYS.map((k) => [k, candidates(selection, k)]));
  let low = Infinity;
  let high = -Infinity;
  for (const shape of lists.shape)
    for (const size of lists.size)
      for (const setting of lists.setting)
        for (const band of lists.band)
          for (const metal of lists.metal) {
            const grams = SETTINGS[setting.id].grams.map((g) => g + BANDS[band.id].grams);
            const base = { shape: shape.id, setting: setting.id, band: band.id, metal: metal.id };
            low = Math.min(low, quote({ ...base, carat: size.carats[0], grams: grams[0] }));
            high = Math.max(high, quote({ ...base, carat: size.carats[1], grams: grams[1] }));
          }
  return { low, high };
}

const aud = new Intl.NumberFormat('en-AU', { maximumFractionDigits: 0 });

export function formatRange({ low, high }) {
  if (low === high) return `$${aud.format(low)} AUD`;
  return `$${aud.format(low)} to $${aud.format(high)} AUD`;
}
