import { getExercises, getExercise, saveExercise, addCustomExercise } from '../data/exercises-store.js';
import { muscleLabel, MUSCLE_LABELS } from './muscle-map.js';
import { musclePriority } from '../data/muscle-priorities.js';
import {
  EXERCISE_KINDS,
  EXERCISE_EQUIPMENT,
  exerciseKind,
  exerciseEquipment,
  kindLabel,
  equipmentName,
  legacyRoleForKind
} from '../data/exercise-fields.js';

const KIND_ORDER = { warmup: 0, base: 1, variation: 2, isolation: 3, simplified: 4, stretch: 5, cardio: 6 };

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
  return [...getExercises()].sort((a, b) => {
    const kindA = KIND_ORDER[exerciseKind(a)] ?? 9;
    const kindB = KIND_ORDER[exerciseKind(b)] ?? 9;
    if (kindA !== kindB) return kindA - kindB;
    return a.name.localeCompare(b.name, 'ru');
  });
}

function muscleFilters(exercises) {
  const seen = new Map();
  for (const exercise of exercises) {
    if (['stretch', 'warmup'].includes(exerciseKind(exercise))) continue;
    for (const muscle of exercise.primary || []) {
      if (!seen.has(muscle)) seen.set(muscle, muscleLabel(muscle));
    }
  }
  return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1], 'ru'));
}

function matchesFilter(exercise, filter) {
  if (filter === 'all') return true;
  if (filter === 'stretch' || filter === 'warmup') {
    return exerciseKind(exercise) === filter;
  }
  return (exercise.primary || []).includes(filter);
}

function roleBadge(exercise) {
  const kind = exerciseKind(exercise);
  const cls = kind === 'variation'
    ? 'harder'
    : ['isolation', 'simplified', 'cardio'].includes(kind)
      ? 'finisher'
      : kind;
  return `<span class="exercise-role is-${cls}">${kindLabel(kind)}</span>`;
}

function goalLine(exercise) {
  const personal = exercise.personal || {};
  const weight = exercise.weight || personal.load;
  const target = exercise.targetReps || personal.target;
  if (weight && target) return `${weight}${typeof weight === 'number' ? ' кг' : ''} · цель ${target} повт.`;
  if (target) return `Цель: ${target} повт.`;
  if (weight) return `${weight}${typeof weight === 'number' ? ' кг' : ''}`;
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
    ['Вес', exercise.weight ? `${exercise.weight} кг` : personal.load],
    ['1ПМ', exercise.oneRepMax ? `${exercise.oneRepMax} кг` : null],
    ['Целевые повторы', exercise.targetReps ? `${exercise.targetReps}` : null],
    ['Заметка', personal.note]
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
          <div class="training-subtitle">${escapeHtml(equipmentName(exerciseEquipment(exercise)))} · ${escapeHtml(kindLabel(exerciseKind(exercise)))}${exercise.atWork ? ' · на работе' : ''}</div>
        </div>
        <div class="exercise-head-actions">
          <button class="training-back" type="button" data-exercise-edit>Изменить</button>
          <button class="training-back" type="button" data-exercise-back>К списку</button>
        </div>
      </div>

      <div class="exercise-detail-cover">
        <img src="${exercise.image}" alt="${escapeHtml(exercise.name)}">
        ${roleBadge(exercise)}
      </div>

      ${exercise.description ? `
        <div class="exercise-detail-card">
          <div class="exercise-detail-label">Описание</div>
          <p class="exercise-tip">${escapeHtml(exercise.description)}</p>
        </div>
      ` : ''}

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
  let editor = null;

  function renderEditor() {
    const isNew = editor.mode === 'new';
    const exercise = isNew ? null : getExercise(editor.id);
    if (!isNew && !exercise) {
      editor = null;
      renderList();
      return;
    }

    const kind = exercise ? exerciseKind(exercise) : 'base';
    const equipment = exercise ? exerciseEquipment(exercise) : 'none';
    const primary = new Set(exercise ? exercise.primary || [] : []);
    const secondary = new Set(exercise ? exercise.secondary || [] : []);
    let musclesDirty = false;

    const groups = Object.entries(MUSCLE_LABELS).sort((a, b) => a[1].localeCompare(b[1], 'ru'));
    const muscleChipText = () => {
      const names = [...primary, ...secondary].map(muscleLabel);
      return names.length ? names.join(', ') : 'Выбрать группы';
    };

    main.innerHTML = `
      <div class="exercises-view">
        <div class="exercises-header">
          <div>
            <div class="training-kicker">Упражнение</div>
            <h1 class="training-title">${isNew ? 'Новое' : 'Настройки'}</h1>
            <div class="training-subtitle">${escapeHtml(isNew ? 'Своё упражнение' : exercise.name)}</div>
          </div>
          <button class="training-back" type="button" data-editor-cancel>Отмена</button>
        </div>

        <div class="exercise-detail-card">
          ${isNew ? `
            <label class="exercise-field">Имя
              <input type="text" data-field="name" value="" placeholder="Например, жим гири стоя">
            </label>
          ` : ''}

          <label class="exercise-field">Тип
            <select data-field="kind">
              ${EXERCISE_KINDS.map(([key, label]) => `<option value="${key}" ${kind === key ? 'selected' : ''}>${label}</option>`).join('')}
            </select>
          </label>

          <label class="exercise-field">Инвентарь
            <select data-field="equipmentKey">
              ${EXERCISE_EQUIPMENT.map(([key, label]) => `<option value="${key}" ${equipment === key ? 'selected' : ''}>${label}</option>`).join('')}
            </select>
          </label>

          <label class="exercise-check">
            <input type="checkbox" data-field="atWork" ${exercise && exercise.atWork ? 'checked' : ''}>
            <span>Можно делать на работе</span>
          </label>

          <div class="exercise-field">
            <span>Группы мышц</span>
            <button type="button" class="exercise-muscles-btn" id="muscles-open">${escapeHtml(muscleChipText())}</button>
          </div>

          <label class="exercise-field">Описание
            <textarea data-field="description" rows="3" placeholder="Техника, подсказки, ошибки">${escapeHtml(exercise ? exercise.description || '' : '')}</textarea>
          </label>

          <div class="exercise-field-row">
            <label class="exercise-field">1ПМ, кг
              <input type="number" step="0.5" min="0" data-field="oneRepMax" value="${exercise && exercise.oneRepMax ? exercise.oneRepMax : ''}">
            </label>
            <label class="exercise-field">Цель, повторы
              <input type="number" min="0" data-field="targetReps" value="${exercise && exercise.targetReps ? exercise.targetReps : ''}">
            </label>
          </div>

          <label class="exercise-field">Вес, кг
            <input type="number" step="0.5" min="0" data-field="weight" value="${exercise && exercise.weight ? exercise.weight : ''}">
          </label>

          <div class="exercise-form-error" id="editor-error" hidden></div>
        </div>

        <div class="exercise-form-actions">
          <button class="session-primary" type="button" data-editor-save>Сохранить</button>
          <button class="session-secondary" type="button" data-editor-cancel>Отмена</button>
        </div>
      </div>

      <div class="exercise-muscle-modal" id="muscle-modal">
        <div class="exercise-muscle-sheet">
          <div class="exercise-muscle-sheet-head">
            <div>
              <div class="exercise-detail-label">Группы мышц</div>
              <div class="exercise-muscle-sheet-hint">Нажми: основной → вспомогательный → выкл</div>
            </div>
            <button type="button" class="training-back" id="muscles-done">Готово</button>
          </div>
          <div class="exercise-muscle-sheet-list">
            ${groups.map(([key, label]) => `
              <button type="button" class="exercise-muscle-option" data-muscle="${key}">
                <span>${escapeHtml(label)}</span><small></small>
              </button>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    const modal = main.querySelector('#muscle-modal');
    const error = main.querySelector('#editor-error');

    const showError = (text) => {
      if (!error) return;
      error.hidden = false;
      error.textContent = text;
    };

    const syncChip = () => {
      const chip = main.querySelector('#muscles-open');
      if (chip) chip.textContent = muscleChipText();
    };

    main.querySelectorAll('[data-muscle]').forEach(button => {
      const key = button.dataset.muscle;
      const small = button.querySelector('small');
      const sync = () => {
        button.classList.toggle('is-primary', primary.has(key));
        button.classList.toggle('is-secondary', secondary.has(key));
        if (small) small.textContent = primary.has(key) ? 'осн.' : secondary.has(key) ? 'всп.' : '';
      };
      sync();
      button.addEventListener('click', () => {
        if (primary.has(key)) {
          primary.delete(key);
          secondary.add(key);
        } else if (secondary.has(key)) {
          secondary.delete(key);
        } else {
          primary.add(key);
        }
        musclesDirty = true;
        sync();
        syncChip();
      });
    });

    main.querySelector('#muscles-open')?.addEventListener('click', () => {
      modal?.classList.add('is-open');
    });
    main.querySelector('#muscles-done')?.addEventListener('click', () => {
      modal?.classList.remove('is-open');
    });

    main.querySelectorAll('[data-editor-cancel]').forEach(button => {
      button.addEventListener('click', () => {
        editor = null;
        if (openId) renderDetailView();
        else renderList();
      });
    });

    main.querySelector('[data-editor-save]')?.addEventListener('click', () => {
      const values = {};
      main.querySelectorAll('[data-field]').forEach(input => {
        values[input.dataset.field] = input.type === 'checkbox' ? input.checked : input.value.trim();
      });

      if (isNew && !values.name) return showError('Укажи имя упражнения');
      if (!values.kind) return showError('Выбери тип');
      if (!values.equipmentKey) return showError('Выбери инвентарь');
      if (!primary.size) return showError('Выбери хотя бы одну группу мышц');

      const patch = {
        kind: values.kind,
        equipmentKey: values.equipmentKey,
        equipmentLabel: equipmentName(values.equipmentKey),
        atWork: Boolean(values.atWork),
        description: values.description || '',
        oneRepMax: values.oneRepMax ? Number(values.oneRepMax) : null,
        targetReps: values.targetReps ? Number(values.targetReps) : null,
        weight: values.weight ? Number(values.weight) : null,
        primary: [...primary],
        secondary: [...secondary],
        personal: { role: legacyRoleForKind(values.kind) }
      };

      if (musclesDirty) {
        const muscles = {};
        const shares = {};
        for (const muscle of primary) {
          muscles[muscle] = 1;
          shares[muscle] = Math.round(70 / primary.size);
        }
        for (const muscle of secondary) {
          if (muscles[muscle]) continue;
          muscles[muscle] = 0.5;
          shares[muscle] = secondary.size ? Math.round(30 / secondary.size) : 0;
        }
        patch.muscles = muscles;
        patch.shares = shares;
      }

      if (isNew) {
        const created = addCustomExercise({ ...values, ...patch });
        openId = created.id;
      } else {
        saveExercise(exercise.id, patch);
      }

      editor = null;
      renderDetailView();
    });
  }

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
          <div class="exercise-head-actions">
            <button class="training-back" type="button" data-exercise-add>Добавить</button>
            <button class="training-back" type="button" data-exercises-close>К тренировке</button>
          </div>
        </div>

        <div class="exercise-filters">
          <button type="button" class="${filter === 'all' ? 'is-active' : ''}" data-exercise-filter="all">Все</button>
          ${filters.map(([muscle, label]) => `
            <button type="button" class="${filter === muscle ? 'is-active' : ''}" data-exercise-filter="${muscle}">${escapeHtml(label)}</button>
          `).join('')}
          ${exercises.some(item => exerciseKind(item) === 'warmup')
            ? `<button type="button" class="${filter === 'warmup' ? 'is-active' : ''}" data-exercise-filter="warmup">Разминка</button>`
            : ''}
          ${exercises.some(item => exerciseKind(item) === 'stretch')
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

    main.querySelector('[data-exercise-add]')?.addEventListener('click', () => {
      editor = { mode: 'new' };
      renderEditor();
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
    main.querySelector('[data-exercise-edit]')?.addEventListener('click', () => {
      editor = { mode: 'edit', id: openId };
      renderEditor();
    });
  }

  renderList();
}
