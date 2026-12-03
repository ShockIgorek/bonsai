import { EXERCISES, getExercise } from '../data/exercises.js';
import { muscleLabel } from './muscle-map.js';
import { musclePriority } from '../data/muscle-priorities.js';

const ROLE_ORDER = { warmup: 0, base: 1, harder: 2, finisher: 3, stretch: 4 };
const ROLE_LABELS = {
  warmup: 'Разминка',
  base: 'База',
  harder: 'Сложнее',
  finisher: 'Добивка',
  stretch: 'Растяжка'
};

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function sectionSubtitle(filter, count, exercises) {
  if (filter === 'all') return `${count} шт · база для сессии`;
  if (filter === 'warmup') return `${count} шт · разминка`;
  if (filter === 'stretch') return `${count} шт · растяжка`;
  return `${count} шт · ${muscleLabel(filter)} · важность группы ${musclePriority(filter)}/10`;
}

function sortedExercises() {
  return [...EXERCISES].sort((a, b) => {
    const roleA = ROLE_ORDER[a.personal && a.personal.role] ?? 9;
    const roleB = ROLE_ORDER[b.personal && b.personal.role] ?? 9;
    if (roleA !== roleB) return roleA - roleB;
    return a.name.localeCompare(b.name, 'ru');
  });
}

function muscleFilters(exercises) {
  const seen = new Map();
  for (const exercise of exercises) {
    if (exercise.personal && ['stretch', 'warmup'].includes(exercise.personal.role)) continue;
    for (const muscle of exercise.primary || []) {
      if (!seen.has(muscle)) seen.set(muscle, muscleLabel(muscle));
    }
  }
  return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1], 'ru'));
}

function matchesFilter(exercise, filter) {
  if (filter === 'all') return true;
  if (filter === 'stretch' || filter === 'warmup') {
    return Boolean(exercise.personal && exercise.personal.role === filter);
  }
  return (exercise.primary || []).includes(filter);
}

function roleBadge(exercise) {
  const role = exercise.personal && exercise.personal.role;
  if (!role || !ROLE_LABELS[role]) return '';
  return `<span class="exercise-role is-${role}">${ROLE_LABELS[role]}</span>`;
}

function goalLine(exercise) {
  const personal = exercise.personal || {};
  if (personal.current && personal.target) return `${personal.current} → ${personal.target}`;
  if (personal.target) return `Цель: ${personal.target}`;
  if (personal.current) return `Сейчас: ${personal.current}`;
  return personal.goal || '';
}

function renderCard(exercise) {
  const personal = exercise.personal || {};
  const goal = goalLine(exercise);
  const meta = [exercise.equipmentLabel, personal.load].filter(Boolean).join(' · ');
  return `
    <article class="exercise-card" data-exercise="${exercise.id}" tabindex="0" role="button">
      <div class="exercise-cover">
        <img src="${exercise.image}" alt="${escapeHtml(exercise.name)}" loading="lazy">
      </div>
      <div class="exercise-card-body">
        <div class="exercise-card-top">
          ${roleBadge(exercise)}
          ${personal.featured ? '<span class="exercise-priority">Приоритет</span>' : ''}
          <span class="exercise-equipment">${escapeHtml(meta)}</span>
        </div>
        <div class="exercise-card-title">${escapeHtml(exercise.name)}</div>
        <div class="exercise-card-muscles">${(exercise.primary || []).map(muscleLabel).join(' · ')}</div>
        ${goal ? `<div class="exercise-card-goal">${escapeHtml(goal)}</div>` : ''}
        ${personal.note ? `<div class="exercise-card-note">${escapeHtml(personal.note)}</div>` : ''}
      </div>
    </article>
  `;
}

function renderMusclePanel(exercise) {
  const shares = exercise.shares || {};
  const row = (muscle) => {
    const share = shares[muscle];
    return `<span class="exercise-muscle"><span>${escapeHtml(muscleLabel(muscle))}</span>${share ? `<small>${share}%</small>` : ''}</span>`;
  };
  return `
    <div class="exercise-detail-card">
      <div class="exercise-detail-label">Мышцы</div>
      <div class="exercise-muscle-group">
        <div class="exercise-muscle-title">Основные</div>
        <div class="exercise-muscle-list">${(exercise.primary || []).map(row).join('')}</div>
      </div>
      ${(exercise.secondary || []).length ? `
        <div class="exercise-muscle-group">
          <div class="exercise-muscle-title">Вспомогательные</div>
          <div class="exercise-muscle-list is-muted">${exercise.secondary.map(row).join('')}</div>
        </div>
      ` : ''}
    </div>
  `;
}

function renderPersonalPanel(exercise) {
  const personal = exercise.personal || {};
  const rows = [
    ['Снаряд', personal.load],
    ['Сейчас', personal.current],
    ['Цель', personal.target],
    ['Задача', personal.goal],
    ['Заметка', personal.note],
    ['Важность', personal.priority ? `${personal.priority}/10` : null]
  ].filter(([, value]) => value);
  if (!rows.length) return '';
  return `
    <div class="exercise-detail-card">
      <div class="exercise-detail-label">Мои заметки</div>
      <dl class="exercise-personal">
        ${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}
      </dl>
    </div>
  `;
}

export function renderExerciseDetail(exercise) {
  const volume = exercise.volume || {};
  const volumeRows = [
    ['Новичок', volume.novice],
    ['Средний', volume.medium],
    ['Продвинутый', volume.advanced]
  ].filter(([, value]) => value);

  return `
    <div class="exercises-view">
      <div class="exercises-header">
        <div>
          <div class="training-kicker">Упражнение</div>
          <h1 class="training-title">${escapeHtml(exercise.name)}</h1>
          <div class="training-subtitle">${escapeHtml(exercise.equipmentLabel)} · ${escapeHtml(exercise.levelLabel || '')}</div>
        </div>
        <button class="training-back" type="button" data-exercise-back>К списку</button>
      </div>

      <div class="exercise-detail-cover">
        <img src="${exercise.image}" alt="${escapeHtml(exercise.name)}">
        ${roleBadge(exercise)}
      </div>

      ${renderPersonalPanel(exercise)}
      ${renderMusclePanel(exercise)}

      ${exercise.steps && exercise.steps.length ? `
        <div class="exercise-detail-card">
          <div class="exercise-detail-label">Шаги</div>
          <ol class="exercise-steps">
            ${exercise.steps.map(step => `<li>${escapeHtml(step)}</li>`).join('')}
          </ol>
        </div>
      ` : ''}

      ${exercise.mistakes && exercise.mistakes.length ? `
        <div class="exercise-detail-card">
          <div class="exercise-detail-label">Ошибки</div>
          <div class="exercise-mistakes">
            ${exercise.mistakes.map(item => `
              <div class="exercise-mistake">
                <div>${escapeHtml(item.text)}</div>
                <small>${escapeHtml(item.fix)}</small>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      ${exercise.cues && exercise.cues.length ? `
        <div class="exercise-detail-card">
          <div class="exercise-detail-label">Подсказки</div>
          <div class="exercise-cues">
            ${exercise.cues.map(cue => `<span>${escapeHtml(cue)}</span>`).join('')}
          </div>
        </div>
      ` : ''}

      ${volumeRows.length ? `
        <div class="exercise-detail-card">
          <div class="exercise-detail-label">Подходы и повторы</div>
          <dl class="exercise-personal">
            ${volumeRows.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}
          </dl>
        </div>
      ` : ''}

      ${exercise.tip ? `
        <div class="exercise-detail-card">
          <div class="exercise-detail-label">Совет</div>
          <p class="exercise-tip">${escapeHtml(exercise.tip)}</p>
        </div>
      ` : ''}

      <a class="exercise-source" href="${exercise.source}" target="_blank" rel="noreferrer">Открыть на FitAI</a>
    </div>
  `;
}

export function renderExercisesView(options = {}) {
  const main = document.getElementById('main-content');
  if (!main) return;
  const onBack = typeof options.onBack === 'function' ? options.onBack : null;
  let filter = 'all';
  let openId = null;

  function renderList() {
    const exercises = sortedExercises();
    const filters = muscleFilters(exercises);
    const visible = exercises.filter(exercise => matchesFilter(exercise, filter));

    main.innerHTML = `
      <div class="exercises-view">
        <div class="exercises-header">
          <div>
            <div class="training-kicker">Тренировка</div>
            <h1 class="training-title">Упражнения</h1>
            <div class="training-subtitle">${sectionSubtitle(filter, visible.length, exercises)}</div>
          </div>
          <button class="training-back" type="button" data-exercises-close>К чек-ину</button>
        </div>

        <div class="exercise-filters">
          <button type="button" class="${filter === 'all' ? 'is-active' : ''}" data-exercise-filter="all">Все</button>
          ${filters.map(([muscle, label]) => `
            <button type="button" class="${filter === muscle ? 'is-active' : ''}" data-exercise-filter="${muscle}">${escapeHtml(label)}</button>
          `).join('')}
          ${exercises.some(item => item.personal && item.personal.role === 'warmup')
            ? `<button type="button" class="${filter === 'warmup' ? 'is-active' : ''}" data-exercise-filter="warmup">Разминка</button>`
            : ''}
          ${exercises.some(item => item.personal && item.personal.role === 'stretch')
            ? `<button type="button" class="${filter === 'stretch' ? 'is-active' : ''}" data-exercise-filter="stretch">Растяжка</button>`
            : ''}
        </div>

        ${visible.length
          ? `<div class="exercise-list">${visible.map(renderCard).join('')}</div>`
          : '<div class="exercise-empty">Пока пусто. Добавь упражнения.</div>'}
      </div>
    `;

    main.querySelector('[data-exercises-close]')?.addEventListener('click', () => {
      if (onBack) onBack();
    });

    main.querySelectorAll('[data-exercise-filter]').forEach(button => {
      button.addEventListener('click', () => {
        filter = button.dataset.exerciseFilter;
        renderList();
      });
    });

    main.querySelectorAll('[data-exercise]').forEach(card => {
      const open = () => {
        openId = card.dataset.exercise;
        renderDetailView();
      };
      card.addEventListener('click', open);
      card.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        open();
      });
    });
  }

  function renderDetailView() {
    const exercise = getExercise(openId);
    if (!exercise) {
      openId = null;
      renderList();
      return;
    }
    main.innerHTML = renderExerciseDetail(exercise);
    main.querySelector('[data-exercise-back]')?.addEventListener('click', () => {
      openId = null;
      renderList();
    });
  }

  renderList();
}
