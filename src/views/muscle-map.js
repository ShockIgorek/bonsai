import { MUSCLE_ZONES, MUSCLE_ZONE_CENTERS, MUSCLE_ZONE_CLIPS, MUSCLE_HEAD_PATHS } from '../data/muscle-zones.js';

const MUSCLE_LABELS = {
  neck: 'Шея',
  traps: 'Трапеции',
  shoulders: 'Плечи',
  chest: 'Грудь',
  biceps: 'Бицепс',
  triceps: 'Трицепс',
  forearms: 'Предплечья',
  abs: 'Пресс',
  obliques: 'Косые',
  lats: 'Широчайшие',
  lowerBack: 'Поясница',
  glutes: 'Ягодицы',
  quads: 'Квадрицепс',
  hamstrings: 'Бицепс бедра',
  calves: 'Икры'
};

// Base anatomy is 406.99 x 354.434; both figures share the same scale.
const MAP_WIDTH = 184;
const MAP_HEIGHT = 350;
const MAP_TOP = 4;
const IMAGE_WIDTH = 406.99;
const IMAGE_HEIGHT = 354.434;

function intensityValue(intensities, muscle) {
  const value = Number(intensities && intensities[muscle]);
  return Number.isFinite(value) ? Math.max(0, Math.min(3, Math.round(value))) : 0;
}

function mirroredMatrix(matrix, center) {
  const [a, b, c, d, e, f] = matrix.split(',').map(Number);
  const e2 = 2 * center - e;
  return [a * -1, b * -1, c, d, e2, f].map(value => {
    const rounded = Math.round(value * 10000) / 10000;
    return Object.is(rounded, -0) ? 0 : rounded;
  }).join(',');
}

function renderPath(path, center, clipId) {
  const mirrored = mirroredMatrix(path.m, center);
  const body = `<path d="${path.d}" transform="matrix(${path.m})" />`
    + `<path d="${path.d}" transform="matrix(${mirrored})" />`;
  return path.clip && clipId ? `<g clip-path="url(#${clipId}-${path.clip})">${body}</g>` : body;
}

function renderClips(side, filterId) {
  const clips = MUSCLE_ZONE_CLIPS[side] || {};
  return Object.entries(clips).map(([name, rect]) => (
    `<clipPath id="${filterId}-${name}"><rect x="${rect.x}" y="${rect.y}" width="${rect.width}" height="${rect.height}" /></clipPath>`
  )).join('');
}

function renderHead(side, clipId) {
  const head = MUSCLE_HEAD_PATHS[side];
  if (!head) return '';
  return `<g class="muscle-head">${renderPath(head, MUSCLE_ZONE_CENTERS[side], clipId)}</g>`;
}

function renderZone(muscle, side, intensities, interactive, clipId) {
  const paths = MUSCLE_ZONES[side] && MUSCLE_ZONES[side][muscle];
  if (!paths || !paths.length) return '';
  const center = MUSCLE_ZONE_CENTERS[side];
  const intensity = intensityValue(intensities, muscle);
  const label = MUSCLE_LABELS[muscle] || muscle;
  const level = intensity > 0 ? ` · ${intensity}/3` : '';
  const attrs = [
    'class="muscle-segment"',
    `data-muscle="${muscle}"`,
    `data-side="${side}"`,
    intensity ? `data-intensity="${intensity}"` : '',
    interactive ? 'tabindex="0" role="button"' : '',
    `aria-label="${label}${level}"`
  ].filter(Boolean).join(' ');

  return `<g ${attrs}><title>${label}${level}</title>${paths.map(path => renderPath(path, center, clipId)).join('')}</g>`;
}

let anatomyFilterCounter = 0;

export function renderMuscleMap(options = {}) {
  const side = options.side === 'back' ? 'back' : 'front';
  const center = MUSCLE_ZONE_CENTERS[side];
  const intensities = options.intensities || {};
  const tone = options.tone === 'planned' ? 'planned' : 'soreness';
  const interactive = options.interactive !== false;
  const label = side === 'back' ? 'Сзади' : 'Спереди';
  const filterId = `anatomyTone${++anatomyFilterCounter}`;
  const viewX = center - MAP_WIDTH / 2;
  const zones = Object.keys(MUSCLE_ZONES[side] || {})
    .map(muscle => renderZone(muscle, side, intensities, interactive, filterId))
    .join('');

  return `
    <div class="muscle-map is-${tone} ${interactive ? 'is-interactive' : ''}" data-muscle-side="${side}">
      <div class="muscle-side-label">${label}</div>
      <svg viewBox="${viewX} ${MAP_TOP} ${MAP_WIDTH} ${MAP_HEIGHT}" role="img" aria-label="Карта мышц: ${label.toLowerCase()}">
        <defs>
          <filter id="${filterId}" x="-10%" y="-10%" width="120%" height="120%">
            <feColorMatrix type="saturate" values="0" />
            <feComponentTransfer>
              <feFuncR type="linear" slope="0.34" />
              <feFuncG type="linear" slope="0.34" />
              <feFuncB type="linear" slope="0.34" />
            </feComponentTransfer>
          </filter>
          ${renderClips(side, filterId)}
        </defs>
        <image href="/assets/muscles.svg" x="0" y="0" width="${IMAGE_WIDTH}" height="${IMAGE_HEIGHT}" class="muscle-anatomy-image" filter="url(#${filterId})" preserveAspectRatio="none" />
        ${renderHead(side, filterId)}
        <g class="muscle-overlay">
          ${zones}
        </g>
      </svg>
    </div>
  `;
}

export function muscleLabel(muscle) {
  return MUSCLE_LABELS[muscle] || muscle;
}
