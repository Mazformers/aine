import { labelFor } from './options.js';

// Stone outlines in a 400 × 400 box, centred on (200, 120).
export const STONE_PATHS = {
  round: 'M160 120 a40 40 0 1 0 80 0 a40 40 0 1 0 -80 0',
  oval: 'M170 120 a30 44 0 1 0 60 0 a30 44 0 1 0 -60 0',
  emerald: 'M182 80 H218 L228 90 V150 L218 160 H182 L172 150 V90 Z M182 92 H218 V148 H182 Z',
  pear: 'M200 74 C222 100 236 122 236 138 A36 36 0 0 1 164 138 C164 122 178 100 200 74 Z',
  cushion: 'M182 82 H218 Q238 82 238 102 V138 Q238 158 218 158 H182 Q162 158 162 138 V102 Q162 82 182 82 Z',
  radiant: 'M178 80 H222 L230 88 V152 L222 160 H178 L170 152 V88 Z M170 88 L230 152 M230 88 L170 152',
  princess: 'M164 84 H236 V156 H164 Z M164 84 L236 156 M236 84 L164 156',
  marquise: 'M200 70 C228 94 228 146 200 170 C172 146 172 94 200 70 Z',
  asscher: 'M178 84 H222 L236 98 V142 L222 156 H178 L164 142 V98 Z M178 98 H222 V142 H178 Z',
  heart: 'M200 160 C160 132 150 110 162 94 C174 80 194 84 200 100 C206 84 226 80 238 94 C250 110 240 132 200 160 Z',
};

const STONE = '#F8F4EE';
const METAL = { yellow: '#C4AA7E', rose: '#D9A891', white: '#F2EDE3', platinum: '#F2EDE3' };
const DASH = 'stroke-dasharray="3 5"';

function metalColour(metal) {
  if (!metal || metal === 'unsure') return METAL.yellow;
  if (metal === 'platinum') return METAL.platinum;
  return METAL[metal.split('-')[1]] || METAL.yellow;
}

function known(v) {
  return Boolean(v) && v !== 'unsure';
}

function bandMarkup(band, colour, unsure) {
  const ring = '<ellipse cx="200" cy="274" rx="104" ry="100"/><ellipse cx="200" cy="274" rx="92" ry="88"/>';
  if (band === 'pave') {
    const dots = [];
    for (let i = 0; i < 11; i++) {
      const a = (25 + i * 13) * Math.PI / 180;
      dots.push(`<circle cx="${(200 + 98 * Math.cos(a)).toFixed(1)}" cy="${(274 + 94 * Math.sin(a)).toFixed(1)}" r="3.2"/>`);
    }
    return ring + dots.join('');
  }
  if (band === 'split') {
    return ring + '<path d="M124 208 Q156 172 186 176 M134 222 Q168 188 192 186 M276 208 Q244 172 214 176 M266 222 Q232 188 208 186"/>';
  }
  return ring;
}

function settingMarkup(setting, shapePath) {
  const prongs = '<path d="M178 152 L184 176 M222 152 L216 176 M176 176 H224"/>';
  const around = (scale, extra = '') =>
    `<path d="${shapePath}" transform="translate(200 120) scale(${scale}) translate(-200 -120)" ${extra}/>`;
  switch (setting) {
    case 'hidden-halo':
      return prongs + '<path d="M166 158 Q200 180 234 158" stroke-dasharray="1 5" stroke-linecap="round"/>';
    case 'halo':
      return prongs + around(1.3, 'stroke-dasharray="1 5" stroke-linecap="round" stroke-width="2.4"');
    case 'three-stone':
      return prongs + '<circle cx="146" cy="132" r="17"/><circle cx="254" cy="132" r="17"/>';
    case 'bezel':
      return '<path d="M180 160 L186 176 M220 160 L214 176 M176 176 H224"/>' + around(1.14);
    default:
      return prongs;
  }
}

export function renderDrawing(selection = {}) {
  const { shape, setting, band, metal } = selection;
  const shapeId = known(shape) ? shape : 'round';
  const settingId = known(setting) ? setting : 'solitaire';
  const bandId = known(band) ? band : 'plain';
  const colour = metalColour(metal);
  const path = STONE_PATHS[shapeId];
  const flag = (v) => (known(v) ? '' : ` data-unsure="true" ${DASH}`);

  const words = [
    known(shape) ? `${labelFor('shape', shape).toLowerCase()} stone` : 'stone shape not chosen',
    known(setting) ? `${labelFor('setting', setting).toLowerCase()} setting` : 'setting not chosen',
    known(band) ? `${labelFor('band', band).toLowerCase()} band` : 'band not chosen',
    known(metal) ? labelFor('metal', metal) : 'metal not chosen',
  ];

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" role="img" aria-label="Line drawing of a ring: ${words.join(', ')}" fill="none" stroke-width="1.2" stroke-linejoin="round">`
    + `<g data-part="band" data-band="${bandId}" stroke="${colour}"${flag(band)}>${bandMarkup(bandId, colour)}</g>`
    + `<g data-part="setting" data-setting="${settingId}" stroke="${colour}"${flag(setting)}>${settingMarkup(settingId, path)}</g>`
    + `<g data-part="stone" data-shape="${shapeId}" stroke="${STONE}"${flag(shape)}><path d="${path}"/></g>`
    + '</svg>';
}
