const VIEW_WIDTH = 240;
const VIEW_HEIGHT = 68;
const PLOT_TOP = 4;
const PLOT_BOTTOM = 46;
const AXIS_Y = 48;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function xForMinutes(minutes) {
  return (clamp(minutes, 0, 1440) / 1440) * VIEW_WIDTH;
}

function visualValue(value) {
  return Math.pow(clamp(value, 0, 1), 0.7);
}

function yForValue(value) {
  const height = PLOT_BOTTOM - PLOT_TOP;
  return PLOT_BOTTOM - visualValue(value) * height;
}

function valueAt(curve, minutes) {
  if (!curve || !curve.length) return 0;

  let closest = curve[0];
  let distance = Math.abs(closest.minutes - minutes);

  for (const sample of curve) {
    const nextDistance = Math.abs(sample.minutes - minutes);
    if (nextDistance < distance) {
      closest = sample;
      distance = nextDistance;
    }
  }

  return closest.value;
}

function formatPointTime(minutes) {
  const value = clamp(Math.round(minutes), 0, 1439);
  const hours = Math.floor(value / 60);
  const mins = value % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function buildCurvePath(curve) {
  if (!curve || !curve.length) {
    return `M 0 ${PLOT_BOTTOM} L ${VIEW_WIDTH} ${PLOT_BOTTOM}`;
  }

  return curve
    .map((sample, index) => {
      const x = xForMinutes(sample.minutes);
      const y = yForValue(sample.value);
      return `${index === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`;
    })
    .join(' ');
}

function buildAreaPath(curve) {
  const line = buildCurvePath(curve);
  return `${line} L ${VIEW_WIDTH} ${PLOT_BOTTOM} L 0 ${PLOT_BOTTOM} Z`;
}

function placeLabels(points) {
  const labels = [];

  const sorted = points
    .filter(point => point.type === 'actual')
    .slice()
    .sort((a, b) => a.minutes - b.minutes);

  sorted.forEach((point, index) => {
    labels.push({
      text: formatPointTime(point.minutes),
      x: xForMinutes(point.minutes),
      y: index % 2 === 0 ? 57 : 65
    });
  });

  return labels;
}

/**
 * Компактный эквалайзер времени для карточки Тиндера.
 * На центральной карточке показываем время точек и текущий маркер.
 */
export function renderTimeEq(profile, options = {}) {
  const interactive = !!options.interactive;
  const animate = !!options.animate;
  const curve = profile && Array.isArray(profile.curve) ? profile.curve : [];
  const points = profile && Array.isArray(profile.points) ? profile.points : [];
  const currentMinutes = profile ? profile.currentMinutes : 0;

  const grid = Array.from({ length: 25 }, (_, index) => {
    const x = (index / 24) * VIEW_WIDTH;
    const major = index % 3 === 0 && index < 24;
    return `<line class="time-eq-grid-line${major ? ' is-major' : ''}" x1="${x}" y1="${PLOT_TOP}" x2="${x}" y2="${AXIS_Y}" />`;
  }).join('');

  const pointMarks = points.map((point, index) => {
    const x = xForMinutes(point.minutes);
    const y = yForValue(valueAt(curve, point.minutes));
    const subjective = point.type === 'subjective';
    const delay = animate ? `style="animation-delay:${0.06 + index * 0.0125}s"` : '';
    return `
      <g class="time-eq-point ${subjective ? 'is-subjective' : 'is-objective'} ${animate ? 'is-animated' : ''}" ${delay}>
        <line class="time-eq-drop" x1="${x.toFixed(2)}" y1="${(y + 2.6).toFixed(2)}" x2="${x.toFixed(2)}" y2="${AXIS_Y}" />
        <line x1="${x.toFixed(2)}" y1="${(y - 2.6).toFixed(2)}" x2="${x.toFixed(2)}" y2="${(y + 2.6).toFixed(2)}" />
        ${subjective ? `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="1.7" />` : ''}
      </g>
    `;
  }).join('');

  const tickMarks = interactive ? points
    .filter(point => point.type === 'actual')
    .map(point => {
      const x = xForMinutes(point.minutes);
      return `<line class="time-eq-axis-tick" x1="${x.toFixed(2)}" y1="${AXIS_Y}" x2="${x.toFixed(2)}" y2="${AXIS_Y + 2}" />`;
    }).join('') : '';

  const labelHtml = interactive ? `
    <div class="time-eq-labels">
      ${placeLabels(points).map(label => `
        <span class="time-eq-time" style="left:${(label.x / VIEW_WIDTH) * 100}%; top:${(label.y / VIEW_HEIGHT) * 100}%;">${label.text}</span>
      `).join('')}
    </div>
  ` : '';

  const subjectiveCount = points.filter(point => point.type === 'subjective').length;
  const actualCount = points.filter(point => point.type === 'actual').length;
  const legend = options.legend && points.length ? `
    <div class="time-eq-legend">
      <span><i class="is-objective"></i>факт ${actualCount}</span>
      ${subjectiveCount ? `<span><i class="is-subjective"></i>предположение ${subjectiveCount}</span>` : ''}
    </div>
  ` : '';

  const currentX = xForMinutes(currentMinutes);
  const currentMarker = interactive
    ? `
      <span class="time-eq-now ${animate ? 'is-animated' : ''}" style="left:${(currentX / VIEW_WIDTH) * 100}%;"></span>
      <span class="time-eq-now-label" style="left:${(currentX / VIEW_WIDTH) * 100}%;">${formatPointTime(currentMinutes)}</span>
    `
    : '';

  return `
    <div class="time-eq ${interactive ? 'is-interactive' : 'is-passive'} ${animate ? 'is-animated' : ''}" aria-hidden="true">
      <svg viewBox="0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}" preserveAspectRatio="none" role="presentation">
        ${grid}
        <path class="time-eq-area ${animate ? 'is-animated' : ''}" d="${buildAreaPath(curve)}" />
        <path class="time-eq-curve ${animate ? 'is-animated' : ''}" d="${buildCurvePath(curve)}" pathLength="1" />
        ${pointMarks}
        ${tickMarks}
      </svg>
      ${labelHtml}
      ${currentMarker}
      ${legend}
    </div>
  `;
}
