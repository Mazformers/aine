// Turns a competitor's product (or one priced option of it) into the details AÏNE's pricing
// matrix uses. Words come from the back office's own pick lists, so both speak the same language.
// Anything that cannot be read is left empty, never guessed.

import { OPTIONS } from '../backoffice/src/js/model.js';

export const MATRIX_STONES = ['laboratory-grown', 'natural'];
const KARATS = ['9', '10', '14', '18'];
const COLOURS = ['yellow', 'white', 'rose'];
const NOT_JEWELLERY = /\b(gift ?card|voucher|box|cleaning|cleaner|care kit|kit|sizer|polishing|cloth|insurance|warranty|appointment|consultation)\b/;

const norm = (s) => String(s ?? '').toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/(\d)\s*½/g, '$1 1/2').replace(/½/g, '1/2')
  .replace(/[–—]/g, '-');

const byLongest = (list) => [...list].sort((a, b) => b.label.length - a.label.length);
const words = (label) => norm(label).replace(/-/g, '[\\s-]*').replace(/ /g, '[\\s-]+');
const matchList = (text, list, extra = {}) => {
  for (const o of byLongest(list)) {
    const alts = [words(o.label), ...(extra[o.id] ?? [])];
    if (alts.some((a) => new RegExp(`\\b(?:${a})\\b`).test(text))) return o.id;
  }
  return null;
};

const METAL_RE = [
  // 18k yellow gold, 18ct white, 14 kt rose gold, 18k gold
  /\b(9|10|14|18)\s*(?:k|kt|ct|carat)\b\.?\s*(yellow|white|rose)?(?:\s*gold)?/,
  // yellow gold 18k
  /\b(yellow|white|rose)\s*gold\s*(9|10|14|18)\s*(?:k|kt|ct|carat)\b/,
];

function readMetal(text) {
  if (/\bplatinum\b|\bplat\b|\bpt\s*950\b|\b950\s*plat/.test(text)) return { id: 'platinum', text: text.replace(/\bplatinum\b|\b950\s*plat\b|\bplat\b|\bpt\s*950\b/g, ' ') };
  let m = METAL_RE[0].exec(text);
  if (m) {
    const colour = m[2] ?? (/\b(white|rose)\s*gold\b/.exec(text)?.[1]) ?? 'yellow';
    return { id: `${m[1]}k-${colour}`, text: text.replace(m[0], ' ') };
  }
  m = METAL_RE[1].exec(text);
  if (m) return { id: `${m[2]}k-${m[1]}`, text: text.replace(m[0], ' ') };
  return { id: null, text };
}

function readCarat(text) {
  const t = text.replace(/\b\d+(?:\.\d+)?\s*mm\b/g, ' ');
  let m = /\b(\d+)\s+(\d)\/(\d)\s*(?:ct|cts|carat|carats|ctw)\b/.exec(t);
  if (m) return Number(m[1]) + Number(m[2]) / Number(m[3]);
  m = /\b(\d)\/(\d)\s*(?:ct|cts|carat|carats|ctw)\b/.exec(t);
  if (m) return Number(m[1]) / Number(m[2]);
  m = /(?:^|[^\d.])(\d+(?:\.\d+)?)\s*(?:ct|cts|carat|carats|ctw)\b/.exec(t);
  if (m) return Math.round(Number(m[1]) * 100) / 100;
  return null;
}

function readStone(text) {
  if (/\bmoissanite\b/.test(text)) return 'moissanite';
  if (/\bcubic zirconia\b|\bcz\b|\bsimulant\b/.test(text)) return 'other';
  if (/\blab(?:oratory)?\b|\blab[\s-]*(?:grown|created|made|diamond)|\bcreated\b|\bman[\s-]*made\b/.test(text)) return 'laboratory-grown';
  if (/\bnatural\b|\bmined\b|\bearth[\s-]*(?:mined|grown)\b/.test(text)) return 'natural';
  return null;
}

function readPiece(...texts) {
  for (const t of texts) {
    if (!t) continue;
    if (/\bbracelets?\b|\bbangles?\b/.test(t)) return 'bracelet';
    if (/\bearrings?\b|\bstuds?\b|\bhoops?\b|\bdrops?\b/.test(t)) return 'earrings';
    if (/\bnecklaces?\b|\bpendants?\b|\bchains?\b/.test(t)) return 'necklace';
    if (/\brings?\b|\bengagement\b|\bwedding bands?\b|\beternity\b/.test(t)) return 'ring';
  }
  return null;
}

const toCents = (price) => {
  const n = Number(String(price ?? '').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
};

/** One priced option of a product, as matrix details. */
export function readVariant({ title = '', productType = '', tags = [], options = [], description = '', price, currency = 'AUD' } = {}) {
  const tTitle = norm(title);
  const tOptions = norm(options.join(' '));
  const tTags = norm([].concat(tags ?? []).join(' '));
  const tType = norm(productType);
  const all = [tOptions, tTitle, tTags, tType, norm(description)].join(' ');

  const metalFromOptions = readMetal(tOptions);
  const metal = metalFromOptions.id ? metalFromOptions : readMetal(tTitle + ' ' + tTags);
  const carat = readCarat(readMetal(tOptions).text) ?? readCarat(readMetal(tTitle).text);
  const shape = matchList(`${tOptions} ${tTitle} ${tTags}`, OPTIONS.shape, { emerald: ['emerald[\\s-]+cut'] });
  const setting = matchList(`${tTitle} ${tTags} ${tOptions}`, OPTIONS.setting, { 'three-stone': ['trilogy', '3[\\s-]+stone'] });
  const band = matchList(`${tTitle} ${tOptions} ${tTags}`, OPTIONS.band);
  const stone_type = readStone(all);
  const piece = readPiece(tType, tTags, tTitle);
  const price_cents = toCents(price);
  const cur = String(currency || '').toUpperCase();

  const complete = Boolean(piece && shape && carat && metal.id && !metal.id.startsWith('9k')
    && MATRIX_STONES.includes(stone_type) && price_cents && cur === 'AUD');

  return { piece, shape, carat, setting, band, metal: metal.id, stone_type, price_cents, currency: cur, complete };
}

/** True for rings, bracelets, earrings and necklaces; false for gift cards, boxes, kits and the like. */
export function isJewellery({ title = '', productType = '', tags = [] } = {}) {
  const t = norm([title, productType, [].concat(tags ?? []).join(' ')].join(' '));
  if (NOT_JEWELLERY.test(t)) return false;
  return readPiece(norm(productType), norm([].concat(tags ?? []).join(' ')), norm(title)) !== null;
}

export { KARATS, COLOURS };
