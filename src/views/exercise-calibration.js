import { getExercises } from '../data/exercises-store.js';
import { exerciseKind, kindLabel } from '../data/exercise-fields.js';
import { muscleLabel, MUSCLE_LABELS } from './muscle-map.js';
import { setModePriorities, exercisePriority } from '../data/exercise-priorities.js';
import { isExerciseHidden, setExerciseHidden } from '../data/exercise-visibility.js';
import { getMuscleBase, setMuscleBase } from '../data/muscle-load.js';
import { SESSION_MODES } from '../data/training-session-store.js';

const POOL = {
  strength: ['base', 'variation', 'isolation'],
  mass: ['base', 'variation', 'isolation', 'simplified'],
  cardio: ['cardio', 'simplified', 'base']
};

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

function shuffle(list) {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function renderExerciseCalibration(options = {}) {
  const main = document.getElementById('main-content');
  if (!main) return;
  const onDone = typeof options.onDone === 'function' ? options.onDone : null;

  let step = 'mode';
  let mode = 'strength';
  let hiddenMode = 'strength';
  let eligible = [];
  let current = [];
  let winners = [];
  let round = 0;
  let match = 0;
  let eliminated = {};
  let done = 0;
  let total = 0;
  let champion = null;
  let result = null;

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
        <button type="button" class="session-secondary" id="calib-accents">Акценты мышц</button>
        <div class="training-note">
          Турнир: пары, победители идут дальше, пока не останется чемпион. Потом места распределяются по раундам. Скрытые упражнения не участвуют.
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
    current = shuffle(eligible.map(exercise => exercise.id));
    winners = [];
    round = 0;
    match = 0;
    eliminated = {};
    done = 0;
    total = Math.max(0, eligible.length - 1);
    champion = null;
    step = 'compare';
    if (current.length <= 1) finish();
    else render();
  }

  function currentPair() {
    if (current.length < 2) return null;
    const a = current[match * 2];
    const b = current[match * 2 + 1];
    if (!a || !b) return null;
    return [a, b];
  }

  function renderCompare() {
    const pair = currentPair();
    if (!pair) {
      finish();
      return;
    }
    const [aId, bId] = pair;
    const a = eligible.find(exercise => exercise.id === aId);
    const b = eligible.find(exercise => exercise.id === bId);
    if (!a || !b) {
      finish();
      return;
    }
    const matchesInRound = Math.floor(current.length / 2);
    const progress = total ? Math.round((done / total) * 100) : 0;

    main.innerHTML = `
      <div class="exercises-view">
        ${header(`${SESSION_MODES[mode].label} · раунд ${round + 1} · матч ${match + 1} / ${matchesInRound}`)}
        <div class="calib-bar"><i style="width: ${progress}%"></i></div>
        <div class="calib-question">Какое упражнение важнее?</div>
        <div class="calib-pair">
          ${[a, b].map(exercise => `
            <button type="button" class="calib-card" data-calib-pick="${exercise.id}">
              <span class="calib-cover"><img src="${exercise.image}" alt="" loading="lazy"></span>
              <span class="calib-name">${escapeHtml(exercise.name)}</span>
              <span class="calib-meta">${escapeHtml(kindLabel(exerciseKind(exercise)))} · ${escapeHtml((exercise.primary || []).map(muscleLabel).join(' · '))}</span>
            </button>
          `).join('')}
        </div>
        <div class="calib-actions">
          <button type="button" class="session-secondary" id="calib-finish">Закончить</button>
          <span class="calib-counter">${done} / ${total}</span>
        </div>
      </div>
    `;
    bind();
  }

  function pick(winnerId) {
    const pair = currentPair();
    if (!pair) return;
    const [aId, bId] = pair;
    const loserId = winnerId === aId ? bId : aId;
    eliminated[loserId] = round;
    winners.push(winnerId);
    done += 1;
    match += 1;

    if (match >= Math.floor(current.length / 2)) {
      if (current.length % 2 === 1) winners.push(current[current.length - 1]);
      current = winners;
      winners = [];
      round += 1;
      match = 0;
    }

    if (current.length <= 1) {
      champion = current[0] || null;
      finish();
      return;
    }
    render();
  }

  function buildRanking() {
    const aliveStage = round + 1;
    return eligible
      .map(exercise => ({
        exercise,
        stage: eliminated[exercise.id] != null ? eliminated[exercise.id] : aliveStage
      }))
      .sort((a, b) => (
        b.stage - a.stage
        || exercisePriority(b.exercise, mode) - exercisePriority(a.exercise, mode)
        || a.exercise.name.localeCompare(b.exercise.name, 'ru')
      ));
  }

  function finish() {
    const ranking = buildRanking();
    const count = ranking.length;
    const map = {};
    const rows = ranking.map((item, index) => {
      const place = index + 1;
      const priority = count <= 1 ? 5 : Math.round(10 - ((place - 1) / (count - 1)) * 9);
      map[item.exercise.id] = priority;
      return { exercise: item.exercise, place, priority };
    });
    setModePriorities(mode, map);
    result = { rows, champion };
    step = 'done';
    render();
  }

  function renderDone() {
    const rows = result ? result.rows : [];
    main.innerHTML = `
      <div class="exercises-view">
        ${header(`${SESSION_MODES[mode].label} · сохранено`, 'Итог')}
        <div class="exercise-detail-label">Места и приоритеты</div>
        <div class="calib-result">
          ${rows.map(({ exercise, place, priority }) => `
            <div class="calib-result-row ${place === 1 ? 'is-champion' : ''}">
              <span class="calib-result-place">${place}</span>
              <span class="calib-result-name">${escapeHtml(exercise.name)}</span>
              <span class="calib-result-priority">${priority}</span>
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

  function renderAccents() {
    main.innerHTML = `
      <div class="exercises-view">
        ${header('Базовый запас мышц, по умолчанию 10')}
        <div class="accent-list">
          ${Object.entries(MUSCLE_LABELS).map(([key, label]) => {
            const base = getMuscleBase(key);
            return `
              <div class="accent-row">
                <span class="accent-name">${escapeHtml(label)}</span>
                <span class="accent-controls">
                  <button type="button" data-accent="-1" data-accent-muscle="${key}">−</button>
                  <b>${base}</b>
                  <button type="button" data-accent="1" data-accent-muscle="${key}">+</button>
                </span>
              </div>
            `;
          }).join('')}
        </div>
        <div class="training-note">Больше 10 — акцент на группу: она дольше держит запас и меньше проваливается в приоритете.</div>
        <button type="button" class="session-primary" id="accents-done">Готово</button>
      </div>
    `;
    bind();
  }

  function render() {
    if (step === 'mode') renderMode();
    else if (step === 'hidden') renderHidden();
    else if (step === 'accents') renderAccents();
    else if (step === 'compare') renderCompare();
    else renderDone();
  }

  function bind() {
    main.querySelector('#calib-hidden')?.addEventListener('click', () => {
      step = 'hidden';
      render();
    });

    main.querySelector('#calib-accents')?.addEventListener('click', () => {
      step = 'accents';
      render();
    });

    main.querySelectorAll('[data-accent]').forEach(button => {
      button.addEventListener('click', () => {
        const muscle = button.dataset.accentMuscle;
        const delta = Number(button.dataset.accent) || 0;
        setMuscleBase(muscle, getMuscleBase(muscle) + delta);
        render();
      });
    });

    main.querySelector('#accents-done')?.addEventListener('click', () => {
      step = 'mode';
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
      button.addEventListener('click', () => pick(button.dataset.calibPick));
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
