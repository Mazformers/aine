// The choices the builder offers. A curated starting set: every combination can be made.
const unsure = { id: 'unsure', label: 'Not sure' };

export const OPTIONS = {
  shape: [
    { id: 'round', label: 'Round' },
    { id: 'oval', label: 'Oval' },
    { id: 'emerald', label: 'Emerald' },
    { id: 'pear', label: 'Pear' },
    { id: 'cushion', label: 'Cushion' },
    { id: 'radiant', label: 'Radiant' },
    { id: 'princess', label: 'Princess' },
    { id: 'marquise', label: 'Marquise' },
    { id: 'asscher', label: 'Asscher' },
    { id: 'heart', label: 'Heart' },
    unsure,
  ],
  size: [
    { id: 'under-1', label: 'Under 1 carat', carats: [0.5, 0.75] },
    { id: '1-1.5', label: '1 to 1.5 carats', carats: [1, 1.5] },
    { id: '1.5-2', label: '1.5 to 2 carats', carats: [1.5, 2] },
    { id: '2-3', label: '2 to 3 carats', carats: [2, 3] },
    { id: '3-plus', label: '3 carats and above', carats: [3, 4] },
    unsure,
  ],
  setting: [
    { id: 'solitaire', label: 'Solitaire' },
    { id: 'hidden-halo', label: 'Hidden halo' },
    { id: 'halo', label: 'Halo' },
    { id: 'three-stone', label: 'Three stone' },
    { id: 'bezel', label: 'Bezel' },
    unsure,
  ],
  band: [
    { id: 'plain', label: 'Plain' },
    { id: 'pave', label: 'Pavé' },
    { id: 'split', label: 'Split shank' },
    unsure,
  ],
  metal: [
    { id: '10k-yellow', label: '10K yellow gold' },
    { id: '10k-rose', label: '10K rose gold' },
    { id: '10k-white', label: '10K white gold' },
    { id: '14k-yellow', label: '14K yellow gold' },
    { id: '14k-rose', label: '14K rose gold' },
    { id: '14k-white', label: '14K white gold' },
    { id: '18k-yellow', label: '18K yellow gold' },
    { id: '18k-rose', label: '18K rose gold' },
    { id: '18k-white', label: '18K white gold' },
    { id: 'platinum', label: 'Platinum' },
    unsure,
  ],
};

export const CHOICE_KEYS = ['shape', 'size', 'setting', 'band', 'metal'];

export function labelFor(key, id) {
  const found = OPTIONS[key]?.find((o) => o.id === id);
  return found ? found.label : 'Not sure';
}

export function isValid(key, id) {
  return Boolean(OPTIONS[key]?.some((o) => o.id === id));
}
