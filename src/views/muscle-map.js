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
  'M110 20 C99 20 92 30 92 44 C92 58 98 70 105 76 L105 84 L115 84 L115 76 C122 70 128 58 128 44 C128 30 121 20 110 20 Z',
  'M105 76 L105 94 C100 98 96 106 96 114 L124 114 C124 106 120 98 115 94 L115 76 Z',
  'M94 116 C84 118 76 126 74 138 L70 176 C68 196 72 214 78 226 L78 244 C78 256 86 266 94 270 L126 270 C134 266 142 256 142 244 L142 226 C148 214 152 196 150 176 L146 138 C144 126 136 118 126 116 Z',
  'M80 128 C70 134 64 146 62 162 L58 206 C56 222 60 236 66 242 L72 240 L74 216 L78 180 L84 150 C86 140 84 132 80 128 Z',
  'M140 128 C150 134 156 146 158 162 L162 206 C164 222 160 236 154 242 L148 240 L146 216 L142 180 L136 150 C134 140 136 132 140 128 Z',
  'M66 238 C60 246 58 258 62 268 C66 276 74 278 80 272 C84 266 84 256 78 248 L76 242 Z',
  'M154 238 C160 246 162 258 158 268 C154 276 146 278 140 272 C136 266 136 256 142 248 L144 242 Z',
  'M92 270 C86 290 84 312 88 334 L92 368 C94 390 96 410 98 428 L110 428 C110 410 108 390 108 368 L110 334 C112 312 110 290 106 270 Z',
  'M128 270 C134 290 136 312 132 334 L128 368 C126 390 124 410 122 428 L110 428 C110 410 112 390 112 368 L110 334 C108 312 110 290 114 270 Z',
  'M98 428 L110 428 L110 438 L94 438 C92 434 95 430 98 428 Z',
  'M122 428 L110 428 L110 438 L126 438 C128 434 125 430 122 428 Z',
];

const FRONT_SHAPES = [
  { muscle: 'neck', d: 'M104 96 C108 104 108 112 110 116 C112 112 112 104 116 96 L118 116 L102 116 Z' },
  { muscle: 'shoulders', d: 'M78 124 C70 130 68 140 70 150 C78 152 86 144 90 134 L90 124 Z' },
  { muscle: 'shoulders', d: 'M142 124 C150 130 152 140 150 150 C142 152 134 144 130 134 L130 124 Z' },
  { muscle: 'chest', d: 'M94 122 C104 120 110 126 110 138 L110 160 C100 166 92 160 90 150 L90 132 Z' },
  { muscle: 'chest', d: 'M126 122 C116 120 110 126 110 138 L110 160 C120 166 128 160 130 150 L130 132 Z' },
  { muscle: 'biceps', d: 'M70 152 C68 168 68 186 72 200 C78 202 84 194 86 182 L86 156 C82 152 76 150 70 152 Z' },
  { muscle: 'biceps', d: 'M150 152 C152 168 152 186 148 200 C142 202 136 194 134 182 L134 156 C138 152 144 150 150 152 Z' },
  { muscle: 'forearms', d: 'M70 202 C66 218 66 236 70 248 C76 250 82 242 84 228 L86 204 Z' },
  { muscle: 'forearms', d: 'M150 202 C154 218 154 236 150 248 C144 250 138 242 136 228 L134 204 Z' },
  { muscle: 'obliques', d: 'M90 160 C86 174 86 194 90 210 L98 214 L98 162 Z' },
  { muscle: 'obliques', d: 'M130 160 C134 174 134 194 130 210 L122 214 L122 162 Z' },
  { muscle: 'abs', d: 'M100 160 L110 160 L110 174 L100 174 Z' },
  { muscle: 'abs', d: 'M112 160 L122 160 L122 174 L112 174 Z' },
  { muscle: 'abs', d: 'M100 178 L110 178 L110 192 L100 192 Z' },
  { muscle: 'abs', d: 'M112 178 L122 178 L122 192 L112 192 Z' },
  { muscle: 'abs', d: 'M100 196 L110 196 L110 210 L100 210 Z' },
  { muscle: 'abs', d: 'M112 196 L122 196 L122 210 L112 210 Z' },
  { muscle: 'abs', d: 'M100 214 L122 214 L121 234 L101 234 Z' },
  { muscle: 'quads', d: 'M90 272 C84 290 84 314 88 336 L94 354 L106 350 L106 324 L104 288 C102 278 96 272 90 272 Z' },
  { muscle: 'quads', d: 'M130 272 C136 290 136 314 132 336 L126 354 L114 350 L114 324 L116 288 C118 278 124 272 130 272 Z' },
  { muscle: 'calves', d: 'M90 358 C86 374 86 394 90 410 L94 424 L106 424 L108 412 C110 394 108 374 104 358 Z' },
  { muscle: 'calves', d: 'M130 358 C134 374 134 394 130 410 L126 424 L114 424 L112 412 C110 394 112 374 116 358 Z' },
];

const BACK_SHAPES = [
  { muscle: 'traps', d: 'M94 108 C102 100 118 100 126 108 L130 128 C120 120 100 120 90 128 Z' },
  { muscle: 'shoulders', d: 'M78 124 C70 130 68 140 70 150 C78 152 86 144 90 134 L90 124 Z' },
  { muscle: 'shoulders', d: 'M142 124 C150 130 152 140 150 150 C142 152 134 144 130 134 L130 124 Z' },
  { muscle: 'triceps', d: 'M70 152 C68 168 68 186 72 200 C78 202 84 194 86 182 L86 156 C82 152 76 150 70 152 Z' },
  { muscle: 'triceps', d: 'M150 152 C152 168 152 186 148 200 C142 202 136 194 134 182 L134 156 C138 152 144 150 150 152 Z' },
  { muscle: 'forearms', d: 'M70 202 C66 218 66 236 70 248 C76 250 82 242 84 228 L86 204 Z' },
  { muscle: 'forearms', d: 'M150 202 C154 218 154 236 150 248 C144 250 138 242 136 228 L134 204 Z' },
  { muscle: 'lats', d: 'M90 128 C98 124 106 128 108 138 L108 186 C106 200 98 210 90 210 L84 186 L84 146 Z' },
  { muscle: 'lats', d: 'M130 128 C122 124 114 128 112 138 L112 186 C114 200 122 210 130 210 L136 186 L136 146 Z' },
  { muscle: 'lowerBack', d: 'M98 186 L122 186 L124 226 L96 226 Z' },
  { muscle: 'glutes', d: 'M90 232 C98 224 108 226 110 236 L110 262 C102 272 92 268 88 258 L86 246 Z' },
  { muscle: 'glutes', d: 'M130 232 C122 224 112 226 110 236 L110 262 C118 272 128 268 132 258 L134 246 Z' },
  { muscle: 'hamstrings', d: 'M90 266 C86 290 86 318 90 342 L94 358 L106 354 L106 328 L104 288 C102 276 96 266 90 266 Z' },
  { muscle: 'hamstrings', d: 'M130 266 C134 290 134 318 130 342 L126 358 L114 354 L114 328 L116 288 C118 276 124 266 130 266 Z' },
  { muscle: 'calves', d: 'M90 358 C86 374 86 394 90 410 L94 424 L106 424 L108 412 C110 394 108 374 104 358 Z' },
  { muscle: 'calves', d: 'M130 358 C134 374 134 394 130 410 L126 424 L114 424 L112 412 C110 394 112 374 116 358 Z' },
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
