// The client record's line drawing: the centre stone by shape on a plain band, side stones for three stone.
// Stone outlines match the website's builder (src/js/builder/drawing.js), centred on (200, 120).
import { esc } from './html.js';

const STONE_PATHS = {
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

const key = (v) => String(v ?? '').toLowerCase().trim();

export function ringDrawing({ shape, setting } = {}) {
  const stone = STONE_PATHS[key(shape)] ?? STONE_PATHS.round;
  const three = key(setting) === 'three stone';
  const desc = [shape || 'Round', setting || 'solitaire'].join(', ').toLowerCase();
  const sides = three
    ? `<circle class="draw" pathLength="1" cx="140" cy="128" r="18" style="animation-delay:1s"></circle>
       <circle class="draw" pathLength="1" cx="260" cy="128" r="18" style="animation-delay:1.1s"></circle>`
    : '';
  return `<svg class="ring" viewBox="96 56 208 260" role="img" aria-label="Line drawing of the ring: ${esc(desc)}" fill="none" stroke="currentColor" stroke-width="1.4">
      <ellipse class="draw" pathLength="1" cx="200" cy="244" rx="88" ry="64"></ellipse>
      <ellipse class="draw" pathLength="1" cx="200" cy="244" rx="77" ry="54" style="animation-delay:.2s"></ellipse>
      <path class="draw" pathLength="1" d="${stone}" style="animation-delay:.5s"></path>
      ${sides}
    </svg>`;
}
