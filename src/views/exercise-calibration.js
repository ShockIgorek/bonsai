import { getExercises } from '../data/exercises-store.js';
import { exerciseKind, kindLabel } from '../data/exercise-fields.js';
import { muscleLabel } from './muscle-map.js';
import { setModePriorities, exercisePriority } from '../data/exercise-priorities.js';
import { isExerciseHidden, setExerciseHidden } from '../data/exercise-visibility.js';
import { SESSION_MODES } from '../data/training-session-store.js';

const POOL = {
  strength: ['base', 'variation', 'isolation'],
  mass: ['base', 'variation', 'isolation', 'simplified'],
  cardio: ['cardio', 'simplified', 'base']
};
const PAIR_COUNT = 10;

const VISIBILITY_MODES = [
  ['strength', 'Сила'],
  ['mass', 'Масса'],
  ['cardio', 'Кардио'],
  ['stretch', 'Растяжка']
];

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function buildPairs(ids, count) {
  const pairs = [];
  const seen = new Set();
  let guard = 0;
  while (pairs.length < count && guard < 400 && ids.length > 1) {
    guard += 1;
    const a = ids[Math.floor(Math.random() * ids.length)];
    const b = ids[Math.floor(Math.random() * ids.length)];
    if (a === b) continue;
    const key = [a, b].sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    pairs.push([a, b]);
  }
  return pairs;
}

export function renderExerciseCalibration(options = {}) {
  const main = document.getElementById('main-content');
  if (!main) return;
  const onDone = typeof options.onDone === 'function' ? options.onDone : null;

  let step = 'mode';
  let mode = 'strength';
  let pairs = [];
  let index = 0;
  let scores = {};
  let eligible = [];
  let result = null;
  let hiddenMode = 'strength';

  function header(subtitle, title = 'Калибровка') {
    return `
      <div class="exercises-header">
        <div>
          <div class="training-kicker">Тренировка</div>
          <h1 class="training-title">${title}</h1>
          <div class="training-subtitle">${escapeHtml(subtitle)}</div>
        </div>
        <button class="training-back" type="button" data-calib-cancel>Закрыть</button>
      </div>
    `;
  }

  function renderMode() {
    main.innerHTML = `
      <div class="exercises-view">
        ${header('Что важнее после пропуска')}
        <div class="mode-list">
          ${Object.values(SESSION_MODES).map(item => `
            <button type="button" class="mode-option" data-calib-mode="${item.id}">
              <span class="mode-option-title">${item.label}</span>
              <span class="mode-option-hint">${item.hint}</span>
            </button>
          `).join('')}
        </div>
        <button type="button" class="session-secondary" id="calib-hidden">Скрытые упражнения по режимам</button>
        <div class="training-note">
          Сравниваем упражнения попарно, без групп мышц. Приоритет нужен, чтобы после долгого пропуска первыми шли база и важное, а добивки — только когда есть силы.
        </div>
      </div>
    `;
    bind();
  }

  function start(modeId) {
    mode = modeId;
    eligible = getExercises().filter(exercise => (
      POOL[mode].includes(exerciseKind(exercise)) && !isExerciseHidden(exercise.id, mode)
    ));
    pairs = buildPairs(eligible.map(exercise => exercise.id), Math.min(PAIR_COUNT, Math.max(0, eligible.length - 1)));
    scores = {};
    for (const exercise of eligible) scores[exercise.id] = exercisePriority(exercise, mode);
    index = 0;
    step = 'compare';
    render();
  }

  function renderCompare() {
    if (!pairs.length) {
      finish();
      return;
    }
    if (index >= pairs.length) {
      finish();
      return;
    }
    const [aId, bId] = pairs[index];
    const a = eligible.find(exercise => exercise.id === aId);
    const b = eligible.find(exercise => exercise.id === bId);
    if (!a || !b) {
      index += 1;
      renderCompare();
      return;
    }

    const ranked = [...eligible].sort((a, b) => (
      (scores[b.id] || 0) - (scores[a.id] || 0) || a.name.localeCompare(b.name, 'ru')
    ));
    const rankById = new Map(ranked.map((exercise, position) => [exercise.id, position + 1]));

    main.innerHTML = `
      <div class="exercises-view">
        ${header(`${SESSION_MODES[mode].label} · ${Math.min(index + 1, pairs.length)} / ${pairs.length}`)}
        <div class="calib-bar"><i style="width: ${Math.round((index / pairs.length) * 100)}%"></i></div>
        <div class="calib-question">Какое упражнение важнее?</div>
        <div class="calib-pair">
          ${[a, b].map(exercise => `
            <button type="button" class="calib-card" data-calib-pick="${exercise.id}">
              <span class="calib-cover"><img src="${exercise.image}" alt="" loading="lazy"><span class="calib-rank">#${rankById.get(exercise.id) || '—'}</span></span>
              <span class="calib-name">${escapeHtml(exercise.name)}</span>
              <span class="calib-meta">${escapeHtml(kindLabel(exerciseKind(exercise)))} · ${escapeHtml((exercise.primary || []).map(muscleLabel).join(' · '))}</span>
            </button>
          `).join('')}
        </div>
        <div class="calib-actions">
          <button type="button" class="session-secondary" id="calib-equal">Одинаково</button>
          <button type="button" class="session-secondary" id="calib-finish">Закончить</button>
        </div>
      </div>
    `;
    bind();
  }

  function computePriorities() {
    const values = eligible.map(exercise => scores[exercise.id] || 0);
    const max = Math.max(...values);
    const min = Math.min(...values);
    const map = {};
    for (const exercise of eligible) {
      const score = scores[exercise.id] || 0;
      map[exercise.id] = max === min ? 5 : Math.round(1 + ((score - min) / (max - min)) * 9);
    }
    return map;
  }

  function finish() {
    const map = computePriorities();
    setModePriorities(mode, map);
    result = eligible
      .map(exercise => ({ exercise, priority: map[exercise.id] }))
      .sort((a, b) => b.priority - a.priority || a.exercise.name.localeCompare(b.exercise.name, 'ru'));
    step = 'done';
    render();
  }

  function renderDone() {
    main.innerHTML = `
      <div class="exercises-view">
        ${header(`${SESSION_MODES[mode].label} · сохранено`, 'Готово')}
        <div class="exercise-detail-label">Приоритеты</div>
        <div class="calib-result">
          ${result.map(({ exercise, priority }) => `
            <div class="calib-result-row">
              <span class="calib-result-priority">${priority}</span>
              <span class="calib-result-name">${escapeHtml(exercise.name)}</span>
            </div>
          `).join('')}
        </div>
        <button type="button" class="session-primary" id="calib-done">Готово</button>
      </div>
    `;
    bind();
  }

  function renderHidden() {
    const exercises = getExercises().sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    main.innerHTML = `
      <div class="exercises-view">
        ${header('Что показывать в каждом режиме')}
        <div class="hidden-tabs">
          ${VISIBILITY_MODES.map(([key, label]) => `
            <button type="button" class="${hiddenMode === key ? 'is-active' : ''}" data-hidden-mode="${key}">${label}</button>
          `).join('')}
        </div>
        <div class="hidden-list">
          ${exercises.map(exercise => {
            const hidden = isExerciseHidden(exercise.id, hiddenMode);
            return `
              <button type="button" class="hidden-row ${hidden ? 'is-hidden' : ''}" data-hidden-id="${exercise.id}">
                <span class="hidden-row-main">
                  <span class="hidden-row-name">${escapeHtml(exercise.name)}</span>
                  <span class="hidden-row-meta">${escapeHtml(kindLabel(exerciseKind(exercise)))}</span>
                </span>
                <span class="hidden-row-state">${hidden ? 'скрыто' : 'видно'}</span>
              </button>
            `;
          }).join('')}
        </div>
        <button type="button" class="session-primary" id="hidden-done">Готово</button>
      </div>
    `;
    bind();
  }

  function render() {
    if (step === 'mode') renderMode();
    else if (step === 'hidden') renderHidden();
    else if (step === 'compare') renderCompare();
    else renderDone();
  }

  function bind() {
    main.querySelector('#calib-hidden')?.addEventListener('click', () => {
      step = 'hidden';
      render();
    });

    main.querySelectorAll('[data-hidden-mode]').forEach(button => {
      button.addEventListener('click', () => {
        hiddenMode = button.dataset.hiddenMode;
        render();
      });
    });

    main.querySelectorAll('[data-hidden-id]').forEach(button => {
      button.addEventListener('click', () => {
        const id = button.dataset.hiddenId;
        setExerciseHidden(id, hiddenMode, !isExerciseHidden(id, hiddenMode));
        render();
      });
    });

    main.querySelector('#hidden-done')?.addEventListener('click', () => {
      step = 'mode';
      render();
    });

    main.querySelectorAll('[data-calib-mode]').forEach(button => {
      button.addEventListener('click', () => start(button.dataset.calibMode));
    });

    main.querySelectorAll('[data-calib-pick]').forEach(button => {
      button.addEventListener('click', () => {
        const winnerId = button.dataset.calibPick;
        const [aId, bId] = pairs[index];
        const loserId = winnerId === aId ? bId : aId;
        scores[winnerId] = (scores[winnerId] || 0) + 1;
        scores[loserId] = (scores[loserId] || 0) - 1;
        index += 1;
        render();
      });
    });

    main.querySelector('#calib-equal')?.addEventListener('click', () => {
      index += 1;
      render();
    });

    main.querySelector('#calib-finish')?.addEventListener('click', finish);
    main.querySelector('#calib-done')?.addEventListener('click', () => {
      if (onDone) onDone();
    });
    main.querySelector('[data-calib-cancel]')?.addEventListener('click', () => {
      if (onDone) onDone();
    });
  }

  render();
}
