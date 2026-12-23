import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readVariant, isJewellery, MATRIX_STONES } from '../../market/read.mjs';

const v = (title, extra = {}) => readVariant({ title, productType: '', tags: [], options: [], description: '', price: '1000.00', currency: 'AUD', ...extra });

test('carat in every common spelling, and the right number when there are two', () => {
  for (const t of ['Oval 1.5ct Solitaire', 'Oval 1.50 carat Solitaire', 'Oval 1 1/2 ct Solitaire', 'Oval 1½ct solitaire', 'Oval Solitaire 1.5 CT']) assert.equal(v(t).carat, 1.5, t);
  assert.equal(v('2mm band, 1.5ct oval').carat, 1.5);
  assert.equal(v('Round 2 carat').carat, 2);
  assert.equal(v('Round 0.75ct').carat, 0.75);
  assert.equal(v('Round solitaire', { options: ['1.25 ct', '18K Yellow Gold'] }).carat, 1.25);
  assert.equal(v('Size N ring').carat, null);
});

test('metal and colour', () => {
  for (const t of ['18ct yellow gold', '18K Yellow Gold', 'yellow gold 18k']) assert.equal(v(`Ring ${t}`).metal, '18k-yellow', t);
  assert.equal(v('Ring Platinum').metal, 'platinum');
  assert.equal(v('Ring 950 Plat').metal, 'platinum');
  assert.equal(v('Ring 14k white').metal, '14k-white');
  assert.equal(v('Ring 10K Rose Gold').metal, '10k-rose');
  assert.equal(v('Ring', { options: ['18ct White Gold'] }).metal, '18k-white');
  assert.equal(v('Ring 9ct gold 1ct lab round').metal, '9k-yellow');
});

test('stone type', () => {
  for (const t of ['lab grown', 'Lab-Grown', 'laboratory', 'lab created', 'created diamond']) assert.equal(v(`Round 1ct ${t} 18k yellow ring`).stone_type, 'laboratory-grown', t);
  assert.equal(v('Round 1ct natural diamond 18k yellow ring').stone_type, 'natural');
  assert.equal(v('Round 1ct mined diamond 18k ring').stone_type, 'natural');
  assert.equal(v('Round 1ct moissanite 18k yellow ring').stone_type, 'moissanite');
  assert.equal(v('Ring', { tags: ['Lab Diamond'] }).stone_type, 'laboratory-grown');
  assert.equal(v('Round ring').stone_type, null);
  assert.deepEqual(MATRIX_STONES, ['laboratory-grown', 'natural']);
});

test('shape, setting, band and piece', () => {
  assert.equal(v('Elongated Cushion 2ct').shape, 'elongated-cushion');
  assert.equal(v('Cushion 2ct').shape, 'cushion');
  assert.equal(v('Emerald cut 2ct').shape, 'emerald');
  assert.equal(v('Old European cut').shape, 'old-european');
  assert.equal(v('Oval Hidden Halo').setting, 'hidden-halo');
  assert.equal(v('Oval Halo').setting, 'halo');
  assert.equal(v('Three Stone Round').setting, 'three-stone');
  assert.equal(v('Trilogy ring').setting, 'three-stone');
  assert.equal(v('Oval solitaire pavé band').band, 'pave');
  assert.equal(v('Oval solitaire pave band').band, 'pave');
  assert.equal(v('Split shank oval').band, 'split-shank');
  assert.equal(v('Oval engagement ring').piece, 'ring');
  assert.equal(v('Tennis Bracelet').piece, 'bracelet');
  assert.equal(v('Diamond Studs').piece, 'earrings');
  assert.equal(v('Solitaire Pendant').piece, 'necklace');
  assert.equal(v('Something', { productType: 'Engagement Rings' }).piece, 'ring');
});

test('complete only when everything the matrix needs is read', () => {
  const full = v('Oval 1.5ct Lab Grown Diamond Solitaire Engagement Ring 18K Yellow Gold', { price: '4,250.00' });
  assert.deepEqual(full, { piece: 'ring', shape: 'oval', carat: 1.5, setting: 'solitaire', band: null, metal: '18k-yellow', stone_type: 'laboratory-grown', price_cents: 425000, currency: 'AUD', complete: true });
  assert.equal(v('Oval 1.5ct 9ct gold lab ring').complete, false);
  assert.equal(v('Oval 1.5ct moissanite 18k ring').complete, false);
  assert.equal(v('Oval lab ring 18k').complete, false);
  assert.equal(v('Oval 1.5ct lab ring 18k', { currency: 'USD' }).complete, false);
  assert.doesNotThrow(() => v(''));
  assert.equal(v('').complete, false);
});

test('only jewellery is kept', () => {
  assert.equal(isJewellery({ title: 'Oval engagement ring', productType: '', tags: [] }), true);
  assert.equal(isJewellery({ title: 'Gift card', productType: 'Gift Card', tags: [] }), false);
  assert.equal(isJewellery({ title: 'Ring cleaning kit', productType: 'Accessories', tags: [] }), false);
  assert.equal(isJewellery({ title: 'Ring box', productType: '', tags: [] }), false);
  assert.equal(isJewellery({ title: 'Tennis bracelet', productType: '', tags: [] }), true);
});
