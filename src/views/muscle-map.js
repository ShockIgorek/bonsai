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

const BASE_SHAPES = [
  '<circle cx="110" cy="38" r="23" />',
  '<path d="M97 58 L123 58 L127 82 L93 82 Z" />',
  '<path d="M86 82 Q110 72 134 82 L146 130 L138 214 L82 214 L74 130 Z" />',
  '<path d="M86 210 L134 210 L131 246 L89 246 Z" />',
  '<path d="M75 88 Q64 92 64 120 L68 170 L82 170 L86 120 Z" />',
  '<path d="M145 88 Q156 92 156 120 L152 170 L138 170 L134 120 Z" />',
  '<path d="M64 168 L68 228 L80 232 L84 174 Z" />',
  '<path d="M156 168 L152 228 L140 232 L136 174 Z" />',
  '<path d="M88 244 L106 244 L104 330 L98 410 L88 410 L84 330 Z" />',
  '<path d="M132 244 L114 244 L116 330 L122 410 L132 410 L136 330 Z" />',
  '<path d="M84 410 L104 410 L104 424 L78 424 Z" />',
  '<path d="M136 410 L116 410 L116 424 L142 424 Z" />'
];

const FRONT_SHAPES = [
  { muscle: 'neck', d: 'M100 62 L120 62 L118 82 L102 82 Z' },
  { muscle: 'shoulders', d: 'M88 82 Q76 84 74 96 L78 112 Q88 110 94 100 L94 88 Z' },
  { muscle: 'shoulders', d: 'M132 82 Q144 84 146 96 L142 112 Q132 110 126 100 L126 88 Z' },
  { muscle: 'chest', d: 'M94 88 Q108 84 108 98 L108 126 Q98 130 92 120 L92 98 Z' },
  { muscle: 'chest', d: 'M126 88 Q112 84 112 98 L112 126 Q122 130 128 120 L128 98 Z' },
  { muscle: 'biceps', d: 'M74 112 Q84 108 88 118 L86 162 Q78 168 72 158 L70 126 Z' },
  { muscle: 'biceps', d: 'M146 112 Q136 108 132 118 L134 162 Q142 168 148 158 L150 126 Z' },
  { muscle: 'forearms', d: 'M70 162 Q80 160 84 168 L80 222 Q74 230 68 220 L66 176 Z' },
  { muscle: 'forearms', d: 'M150 162 Q140 160 136 168 L140 222 Q146 230 152 220 L154 176 Z' },
  { muscle: 'obliques', d: 'M90 132 L98 135 L98 205 L90 210 Q84 190 84 160 Z' },
  { muscle: 'obliques', d: 'M130 132 L122 135 L122 205 L130 210 Q136 190 136 160 Z' },
  { muscle: 'abs', d: 'M99 132 L108 132 L108 146 L99 146 Z' },
  { muscle: 'abs', d: 'M112 132 L121 132 L121 146 L112 146 Z' },
  { muscle: 'abs', d: 'M99 150 L108 150 L108 164 L99 164 Z' },
  { muscle: 'abs', d: 'M112 150 L121 150 L121 164 L112 164 Z' },
  { muscle: 'abs', d: 'M99 168 L108 168 L108 182 L99 182 Z' },
  { muscle: 'abs', d: 'M112 168 L121 168 L121 182 L112 182 Z' },
  { muscle: 'abs', d: 'M100 186 L120 186 L119 204 L101 204 Z' },
  { muscle: 'quads', d: 'M88 225 Q102 222 106 235 L104 315 Q96 325 88 315 L84 250 Z' },
  { muscle: 'quads', d: 'M132 225 Q118 222 114 235 L116 315 Q124 325 132 315 L136 250 Z' },
  { muscle: 'calves', d: 'M88 330 Q100 326 104 338 L100 400 Q94 410 88 398 L86 350 Z' },
  { muscle: 'calves', d: 'M132 330 Q120 326 116 338 L120 400 Q126 410 132 398 L134 350 Z' }
];

const BACK_SHAPES = [
  { muscle: 'neck', d: 'M100 62 L120 62 L118 82 L102 82 Z' },
  { muscle: 'traps', d: 'M92 68 L128 68 L136 92 L110 100 L84 92 Z' },
  { muscle: 'shoulders', d: 'M88 82 Q76 84 74 96 L78 112 Q88 110 94 100 L94 88 Z' },
  { muscle: 'shoulders', d: 'M132 82 Q144 84 146 96 L142 112 Q132 110 126 100 L126 88 Z' },
  { muscle: 'triceps', d: 'M74 112 Q84 108 88 118 L86 162 Q78 168 72 158 L70 126 Z' },
  { muscle: 'triceps', d: 'M146 112 Q136 108 132 118 L134 162 Q142 168 148 158 L150 126 Z' },
  { muscle: 'forearms', d: 'M70 162 Q80 160 84 168 L80 222 Q74 230 68 220 L66 176 Z' },
  { muscle: 'forearms', d: 'M150 162 Q140 160 136 168 L140 222 Q146 230 152 220 L154 176 Z' },
  { muscle: 'lats', d: 'M88 100 Q104 96 108 108 L108 168 L96 180 L84 166 L82 120 Z' },
  { muscle: 'lats', d: 'M132 100 Q116 96 112 108 L112 168 L124 180 L136 166 L138 120 Z' },
  { muscle: 'lowerBack', d: 'M96 178 L124 178 L126 214 L94 214 Z' },
  { muscle: 'glutes', d: 'M88 215 Q102 210 108 225 L106 262 Q96 270 88 260 L84 235 Z' },
  { muscle: 'glutes', d: 'M132 215 Q118 210 112 225 L114 262 Q124 270 132 260 L136 235 Z' },
  { muscle: 'hamstrings', d: 'M86 262 Q100 260 104 274 L102 338 Q94 348 86 338 L82 285 Z' },
  { muscle: 'hamstrings', d: 'M134 262 Q120 260 116 274 L118 338 Q126 348 134 338 L138 285 Z' },
  { muscle: 'calves', d: 'M88 342 Q100 338 104 350 L100 402 Q94 412 88 400 L86 360 Z' },
  { muscle: 'calves', d: 'M132 342 Q120 338 116 350 L120 402 Q126 412 132 400 L134 360 Z' }
];

function intensityValue(intensities, muscle) {
  const value = Number(intensities && intensities[muscle]);
  return Number.isFinite(value) ? Math.max(0, Math.min(3, Math.round(value))) : 0;
}

function renderShape(shape, side, intensities, interactive) {
  const intensity = intensityValue(intensities, shape.muscle);
  const label = MUSCLE_LABELS[shape.muscle] || shape.muscle;
  const level = intensity > 0 ? ` · ${intensity}/3` : '';
  const attrs = [
    `class="muscle-segment"`,
    `data-muscle="${shape.muscle}"`,
    `data-side="${side}"`,
    intensity ? `data-intensity="${intensity}"` : '',
    interactive ? 'tabindex="0" role="button"' : '',
    `aria-label="${label}${level}"`
  ].filter(Boolean).join(' ');

  return `<path ${attrs} d="${shape.d}"><title>${label}${level}</title></path>`;
}

export function renderMuscleMap(options = {}) {
  const side = options.side === 'back' ? 'back' : 'front';
  const shapes = side === 'back' ? BACK_SHAPES : FRONT_SHAPES;
  const intensities = options.intensities || {};
  const tone = options.tone === 'planned' ? 'planned' : 'soreness';
  const interactive = options.interactive !== false;
  const label = side === 'back' ? 'Сзади' : 'Спереди';

  return `
    <div class="muscle-map is-${tone} ${interactive ? 'is-interactive' : ''}" data-muscle-side="${side}">
      <div class="muscle-side-label">${label}</div>
      <svg viewBox="0 0 220 440" role="img" aria-label="Карта мышц: ${label.toLowerCase()}">
        <g class="muscle-base">${BASE_SHAPES.map(shape => `<path d="${shape}" />`).join('')}</g>
        <g class="muscle-segments">
          ${shapes.map(shape => renderShape(shape, side, intensities, interactive)).join('')}
        </g>
      </svg>
    </div>
  `;
}

export function muscleLabel(muscle) {
  return MUSCLE_LABELS[muscle] || muscle;
}
