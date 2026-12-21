// Copied from the Rate Card in the AÏNE pricing model (AUD, excluding GST).
// PLACEHOLDER: every figure on that card is marked as a placeholder until the
// manufacturer's real costs are entered. Update here when they are.
export const RATES = {
  stones: {
    carats: [0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4, 5],
    round:   [65, 95, 130, 190, 265, 360, 475, 725, 1045],
    oval:    [70, 100, 140, 210, 290, 390, 515, 790, 1135],
    emerald: [72, 105, 145, 218, 300, 405, 535, 820, 1180],
    fancy:   [78, 113, 157, 235, 325, 438, 577, 885, 1275],
  },
  melee: { 1: 1.2, 1.2: 1.6, 1.4: 2.1, 1.7: 3.2, 1.9: 4.4, 2.2: 6.5, 2.5: 9 },
  // Per gram. 18K and platinum from the card; 10K and 14K are 18K × 0.56 and × 0.78
  // by gold content (my estimate, PLACEHOLDER).
  metal: {
    '18k-yellow': 78, '18k-white': 84, '18k-rose': 78, platinum: 112,
    '14k-yellow': 78 * 0.78, '14k-white': 84 * 0.78, '14k-rose': 78 * 0.78,
    '10k-yellow': 78 * 0.56, '10k-white': 84 * 0.56, '10k-rose': 78 * 0.56,
  },
  baseRing: 120,
  centreSetting: 45,
  meleeSetting: 3.5,
  complexity: [0, 80, 220],
  packaging: 55,
  sizer: 18,
  shipping: 35,
  multiples: [
    { from: 0, multiple: 5.2 },
    { from: 400, multiple: 4.6 },
    { from: 900, multiple: 4.1 },
    { from: 2000, multiple: 3.7 },
    { from: 4500, multiple: 3.3 },
  ],
  gst: 1.1,
  roundTo: 50,
};

// How each setting and band is costed (my calls, not on the rate card).
export const SETTINGS = {
  solitaire:     { melee: { count: 0, mm: 1 },   complexity: 0, grams: [3, 4] },
  'hidden-halo': { melee: { count: 20, mm: 1.2 }, complexity: 1, grams: [3.5, 4.5] },
  halo:          { melee: { count: 32, mm: 1.4 }, complexity: 1, grams: [4, 6] },
  'three-stone': { melee: { count: 0, mm: 1 },   complexity: 1, grams: [4, 5], sideStones: 2 },
  bezel:         { melee: { count: 0, mm: 1 },   complexity: 1, grams: [3.5, 4.5] },
};

export const BANDS = {
  plain: { melee: { count: 0, mm: 1 }, grams: 0, complexity: 0 },
  pave:  { melee: { count: 24, mm: 1.2 }, grams: 0, complexity: 0 },
  split: { melee: { count: 0, mm: 1 }, grams: 0.8, complexity: 1 },
};
