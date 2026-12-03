import { MUSCLE_ZONES, MUSCLE_ZONE_CENTERS, MUSCLE_ZONE_CLIPS, MUSCLE_HEAD_PATHS } from '../data/muscle-zones.js';

export const MUSCLE_LABELS = {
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
const WIDE_MAP_WIDTH = 360;
const MAP_HEIGHT = 350;
const MAP_TOP = 4;
const IMAGE_WIDTH = 406.99;
const IMAGE_HEIGHT = 354.434;

// [muscle, side of the leader line, anchor point on the muscle]
const LABEL_LAYOUT = {
  front: [
    ['neck', 'right', [110, 62]],
    ['shoulders', 'left', [72, 90]],
    ['chest', 'right', [118, 104]],
    ['biceps', 'left', [54, 114]],
    ['abs', 'right', [111, 140]],
    ['obliques', 'left', [74, 150]],
    ['forearms', 'left', [40, 168]],
    ['quads', 'right', [120, 238]],
    ['calves', 'right', [120, 305]]
  ],
  back: [
    ['neck', 'right', [322, 60]],
    ['traps', 'right', [325, 92]],
    ['shoulders', 'left', [292, 96]],
    ['triceps', 'left', [277, 118]],
    ['lats', 'right', [334, 150]],
    ['forearms', 'left', [256, 168]],
    ['lowerBack', 'right', [334, 190]],
    ['glutes', 'left', [300, 230]],
    ['hamstrings', 'left', [298, 265]],
    ['calves', 'right', [334, 305]]
  ]
};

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

function renderZone(muscle, side, intensities, clipId) {
  const paths = MUSCLE_ZONES[side] && MUSCLE_ZONES[side][muscle];
  if (!paths || !paths.length) return '';
  const center = MUSCLE_ZONE_CENTERS[side];
  const intensity = intensityValue(intensities, muscle);
  const attrs = [
    'class="muscle-segment"',
    `data-muscle="${muscle}"`,
    `data-side="${side}"`,
    intensity ? `data-intensity="${intensity}"` : ''
  ].filter(Boolean).join(' ');

  return `<g ${attrs}>${paths.map(path => renderPath(path, center, clipId)).join('')}</g>`;
}

function renderLabels(side, intensities, center) {
  const layout = LABEL_LAYOUT[side];
  if (!layout) return '';
  const leftX = center - WIDE_MAP_WIDTH / 2 + 76;
  const rightX = center + WIDE_MAP_WIDTH / 2 - 76;

  return layout.map(([muscle, align, anchor]) => {
    const name = MUSCLE_LABELS[muscle] || muscle;
    const intensity = intensityValue(intensities, muscle);
    const text = intensity > 1 ? `${name} ${intensity}` : name;
    const isRight = align === 'right';
    const x = isRight ? rightX : leftX;
    const textX = x;
    const textAnchor = isRight ? 'start' : 'end';
    const lineX = isRight ? x - 5 : x + 5;
    const width = text.length * 5.4 + 12;
    const hitX = isRight ? x - 5 : x - width + 5;
    const y = anchor[1];
    const attrs = [
      'class="muscle-label"',
      `data-muscle="${muscle}"`,
      `data-side="${side}"`,
      intensity ? `data-intensity="${intensity}"` : '',
      'tabindex="0"',
      'role="button"',
      `aria-label="${name}${intensity > 0 ? ` · ${intensity}/3` : ''}"`
    ].join(' ');

    return `<g ${attrs}>`
      + `<line x1="${lineX}" y1="${y}" x2="${anchor[0]}" y2="${anchor[1]}" />`
      + `<circle cx="${anchor[0]}" cy="${anchor[1]}" r="1.7" />`
      + `<rect class="muscle-label-hit" x="${hitX}" y="${y - 9}" width="${width}" height="18" />`
      + `<text x="${textX}" y="${y + 3.2}" text-anchor="${textAnchor}">${text}</text>`
      + `</g>`;
  }).join('');
}

let anatomyFilterCounter = 0;

export function renderMuscleMap(options = {}) {
  const side = options.side === 'back' ? 'back' : 'front';
  const center = MUSCLE_ZONE_CENTERS[side];
  const intensities = options.intensities || {};
  const tone = options.tone === 'planned' ? 'planned' : options.tone === 'injury' ? 'injury' : 'soreness';
  const interactive = options.interactive !== false;
  const label = side === 'back' ? 'Сзади' : 'Спереди';
  const filterId = `anatomyTone${++anatomyFilterCounter}`;
  const mapWidth = interactive ? WIDE_MAP_WIDTH : MAP_WIDTH;
  const viewX = center - mapWidth / 2;
  const zones = Object.keys(MUSCLE_ZONES[side] || {})
    .map(muscle => renderZone(muscle, side, intensities, filterId))
    .join('');

  return `
    <div class="muscle-map is-${tone} ${interactive ? 'is-interactive' : ''}" data-muscle-side="${side}">
      <div class="muscle-side-label">${label}</div>
      <svg viewBox="${viewX} ${MAP_TOP} ${mapWidth} ${MAP_HEIGHT}" role="img" aria-label="Карта мышц: ${label.toLowerCase()}">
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
          <clipPath id="${filterId}-figure">
            <rect x="${side === 'back' ? 204 : 0}" y="0" width="203" height="${IMAGE_HEIGHT}" />
          </clipPath>
        </defs>
        <image href="/assets/muscles.svg" x="0" y="0" width="${IMAGE_WIDTH}" height="${IMAGE_HEIGHT}" class="muscle-anatomy-image" filter="url(#${filterId})" preserveAspectRatio="none" clip-path="url(#${filterId}-figure)" />
        ${renderHead(side, filterId)}
        <g class="muscle-overlay">
          ${zones}
        </g>
        ${interactive ? `<g class="muscle-labels">${renderLabels(side, intensities, center)}</g>` : ''}
      </svg>
    </div>
  `;
}

export function muscleLabel(muscle) {
  return MUSCLE_LABELS[muscle] || muscle;
}
