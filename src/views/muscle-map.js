const MUSCLE_LABELS = {
  neck: 'Шея',
  traps: 'Трапеции',
  shoulders: 'Плечи',
  chest: 'Грудь',
  serratus: 'Зубчатые',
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

const HEAD_SHAPES = [
  'M110 14 C99 14 90 27 90 44 C90 60 98 74 106 80 L106 92 L114 92 L114 80 C122 74 130 60 130 44 C130 27 121 14 110 14 Z',
  'M104 78 L104 96 C98 100 94 108 94 116 L126 116 C126 108 122 100 116 96 L116 78 Z'
];

const FRONT_SHAPES = [
  { muscle: 'neck', d: 'M106 74 C109 82 109 90 110 94 C111 90 111 82 114 74 L116 94 L104 94 Z' },
  { muscle: 'shoulders', d: 'M78 124 C70 130 68 140 70 150 C78 152 86 144 90 134 L90 124 Z' },
  { muscle: 'shoulders', d: 'M142 124 C150 130 152 140 150 150 C142 152 134 144 130 134 L130 124 Z' },
  { muscle: 'chest', d: 'M94 122 C84 124 82 136 84 150 L86 164 C94 168 104 166 110 160 L110 138 C110 126 102 120 94 122 Z' },
  { muscle: 'chest', d: 'M126 122 C136 124 138 136 136 150 L134 164 C126 168 116 166 110 160 L110 138 C110 126 118 120 126 122 Z' },
  { muscle: 'serratus', d: 'M82 136 C78 148 80 160 86 170 L96 168 L94 138 Z' },
  { muscle: 'serratus', d: 'M138 136 C142 148 140 160 134 170 L124 168 L126 138 Z' },
  { muscle: 'biceps', d: 'M58 148 C56 166 56 186 62 200 C70 202 78 194 80 180 L80 152 C74 146 64 144 58 148 Z' },
  { muscle: 'biceps', d: 'M162 148 C164 166 164 186 158 200 C150 202 142 194 140 180 L140 152 C146 146 156 144 162 148 Z' },
  { muscle: 'forearms', d: 'M58 200 C54 218 54 236 60 248 C68 250 76 242 78 226 L80 202 Z' },
  { muscle: 'forearms', d: 'M162 200 C166 218 166 236 160 248 C152 250 144 242 142 226 L140 202 Z' },
  { muscle: 'obliques', d: 'M82 164 C78 184 80 204 86 218 L98 220 L98 170 Z' },
  { muscle: 'obliques', d: 'M138 164 C142 184 140 204 134 218 L122 220 L122 170 Z' },
  { muscle: 'abs', d: 'M100 160 L110 160 L110 174 L100 174 Z' },
  { muscle: 'abs', d: 'M112 160 L122 160 L122 174 L112 174 Z' },
  { muscle: 'abs', d: 'M100 178 L110 178 L110 192 L100 192 Z' },
  { muscle: 'abs', d: 'M112 178 L122 178 L122 192 L112 192 Z' },
  { muscle: 'abs', d: 'M100 196 L110 196 L110 210 L100 210 Z' },
  { muscle: 'abs', d: 'M112 196 L122 196 L122 210 L112 210 Z' },
  { muscle: 'abs', d: 'M100 214 L122 214 L121 234 L101 234 Z' },
  { muscle: 'quads', d: 'M86 258 C80 278 80 302 86 324 L94 340 L108 336 L108 310 L106 272 C104 260 94 256 86 258 Z' },
  { muscle: 'quads', d: 'M134 258 C140 278 140 302 134 324 L126 340 L112 336 L112 310 L114 272 C116 260 126 256 134 258 Z' },
  { muscle: 'calves', d: 'M88 332 C84 350 84 372 88 390 L94 404 L108 404 L110 390 C112 372 110 350 104 332 Z' },
  { muscle: 'calves', d: 'M132 332 C136 350 136 372 132 390 L126 404 L112 404 L110 390 C108 372 110 350 116 332 Z' },
];

const BACK_SHAPES = [
  { muscle: 'traps', d: 'M94 108 C102 100 118 100 126 108 L130 128 C120 120 100 120 90 128 Z' },
  { muscle: 'shoulders', d: 'M78 124 C70 130 68 140 70 150 C78 152 86 144 90 134 L90 124 Z' },
  { muscle: 'shoulders', d: 'M142 124 C150 130 152 140 150 150 C142 152 134 144 130 134 L130 124 Z' },
  { muscle: 'triceps', d: 'M58 148 C56 166 56 186 62 200 C70 202 78 194 80 180 L80 152 C74 146 64 144 58 148 Z' },
  { muscle: 'triceps', d: 'M162 148 C164 166 164 186 158 200 C150 202 142 194 140 180 L140 152 C146 146 156 144 162 148 Z' },
  { muscle: 'forearms', d: 'M58 200 C54 218 54 236 60 248 C68 250 76 242 78 226 L80 202 Z' },
  { muscle: 'forearms', d: 'M162 200 C166 218 166 236 160 248 C152 250 144 242 142 226 L140 202 Z' },
  { muscle: 'lats', d: 'M88 128 C98 122 108 128 110 140 L110 188 C108 202 100 212 90 212 L82 188 L82 144 Z' },
  { muscle: 'lats', d: 'M132 128 C122 122 112 128 110 140 L110 188 C112 202 120 212 130 212 L138 188 L138 144 Z' },
  { muscle: 'lowerBack', d: 'M98 186 L122 186 L124 226 L96 226 Z' },
  { muscle: 'glutes', d: 'M88 230 C96 220 108 222 110 234 L110 262 C102 274 90 270 84 258 L82 246 Z' },
  { muscle: 'glutes', d: 'M132 230 C124 220 112 222 110 234 L110 262 C118 274 130 270 136 258 L138 246 Z' },
  { muscle: 'hamstrings', d: 'M86 254 C82 280 82 306 88 330 L94 346 L108 342 L108 314 L106 274 C104 262 94 252 86 254 Z' },
  { muscle: 'hamstrings', d: 'M134 264 C138 290 138 318 132 342 L126 358 L112 354 L112 326 L114 286 C116 274 126 264 134 264 Z' },
  { muscle: 'calves', d: 'M88 332 C84 350 84 372 88 390 L94 404 L108 404 L110 390 C112 372 110 350 104 332 Z' },
  { muscle: 'calves', d: 'M132 332 C136 350 136 372 132 390 L126 404 L112 404 L110 390 C108 372 110 350 116 332 Z' },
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

let anatomyFilterCounter = 0;

export function renderMuscleMap(options = {}) {
  const side = options.side === 'back' ? 'back' : 'front';
  const shapes = side === 'back' ? BACK_SHAPES : FRONT_SHAPES;
  const intensities = options.intensities || {};
  const tone = options.tone === 'planned' ? 'planned' : 'soreness';
  const interactive = options.interactive !== false;
  const label = side === 'back' ? 'Сзади' : 'Спереди';
  const filterId = `anatomyTone${++anatomyFilterCounter}`;

  const anatomyViewBox = side === 'back'
    ? '203.495 0 203.495 354.434'
    : '0 0 203.495 354.434';

  return `
    <div class="muscle-map is-${tone} ${interactive ? 'is-interactive' : ''}" data-muscle-side="${side}">
      <div class="muscle-side-label">${label}</div>
      <svg viewBox="0 0 220 440" role="img" aria-label="Карта мышц: ${label.toLowerCase()}">
        <defs>
          <filter id="${filterId}" x="-10%" y="-10%" width="120%" height="120%">
            <feColorMatrix type="saturate" values="0" />
            <feComponentTransfer>
              <feFuncR type="linear" slope="0.55" />
              <feFuncG type="linear" slope="0.55" />
              <feFuncB type="linear" slope="0.55" />
            </feComponentTransfer>
          </filter>
        </defs>
        <svg x="-16" y="0" width="252" height="440" viewBox="${anatomyViewBox}" preserveAspectRatio="xMidYMid meet">
          <image href="/assets/muscles.svg" x="0" y="0" width="406.99" height="354.434" class="muscle-anatomy-image" filter="url(#${filterId})" />
        </svg>
        <g class="muscle-head-cover" transform="translate(${side === 'back' ? 12 : 0},0)">
          ${HEAD_SHAPES.map(shape => `<path d="${shape}" />`).join('')}
        </g>
        <g class="muscle-overlay">
          ${shapes.map(shape => renderShape(shape, side, intensities, interactive)).join('')}
        </g>
      </svg>
    </div>
  `;
}

export function muscleLabel(muscle) {
  return MUSCLE_LABELS[muscle] || muscle;
}
