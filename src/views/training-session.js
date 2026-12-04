import { getExercises } from '../data/exercises-store.js';
import { getTrainingCheckin } from '../data/training-store.js';
import {
  SESSION_MODES,
  getActiveSession,
  startSession,
  addExercise,
  logSet,
  updateLastSet,
  setRestTime,
  setSessionActive,
  addSessionFatigue,
  finishSession,
  cancelSession,
  getSessionHistory,
  sessionStats
} from '../data/training-session-store.js';
import { muscleLabel } from './muscle-map.js';
import { orderForDeck, recoveryUntil, recoveryLabel, markExerciseDone } from '../data/exercise-recovery.js';
import { exerciseKind, kindLabel } from '../data/exercise-fields.js';
import { exercisePriority } from '../data/exercise-priorities.js';
import { isExerciseHidden } from '../data/exercise-visibility.js';

const KIND_ORDER = { warmup: 0, base: 1, variation: 2, isolation: 3, simplified: 4, cardio: 5, stretch: 6 };

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function formatTime(ms) {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function parseLoad(load) {
  const text = String(load || '');
  const numbers = text.match(/\d+([.,]\d+)?/g);
  if (!numbers) return '';
  if (numbers.length > 1 && /[×x]/.test(text)) {
    return Number(numbers[0].replace(',', '.')) * Number(numbers[1].replace(',', '.'));
  }
  return Number(numbers[0].replace(',', '.'));
}

function sortExercises(exercises) {
  return [...exercises].sort((a, b) => {
    const priorityA = a.personal?.priority ?? 0;
    const priorityB = b.personal?.priority ?? 0;
    if (priorityA !== priorityB) return priorityB - priorityA;
    const roleA = KIND_ORDER[exerciseKind(a)] ?? 9;
    const roleB = KIND_ORDER[exerciseKind(b)] ?? 9;
    if (roleA !== roleB) return roleA - roleB;
    return a.name.localeCompare(b.name, 'ru');
  });
}

export function renderTrainingSession(options = {}) {
  const main = document.getElementById('main-content');
  if (!main) return;
  const onExit = typeof options.onExit === 'function' ? options.onExit : null;

  let session = getActiveSession();
  let overlay = Boolean(session && session.active && session.exercises.length);
  let phase = 'idle';
  let workStartedAt = 0;
  let restStartedAt = 0;
  let inputs = { reps: '', weight: '' };
  let confirmFinish = false;
  let deckIndex = 0;
  let summary = null;
  let ticker = null;

  if (overlay && session && session.exercises.length) {
    const last = session.exercises[session.exercises.length - 1];
    const lastSet = last.sets[last.sets.length - 1];
    if (lastSet) {
      inputs = { reps: String(lastSet.reps || ''), weight: lastSet.weight ? String(lastSet.weight) : '' };
      phase = 'rest';
      restStartedAt = Date.now();
    }
  }

  function mode() {
    return SESSION_MODES[session.mode] || SESSION_MODES.strength;
  }

  function currentExercise() {
    return session.exercises[session.exercises.length - 1] || null;
  }

  function stopTicker() {
    if (ticker) {
      clearInterval(ticker);
      ticker = null;
    }
  }

  function startTicker() {
    stopTicker();
    ticker = setInterval(tick, 250);
  }

  function tick() {
    const root = main.querySelector('.session-view');
    if (!root) {
      stopTicker();
      return;
    }
    const timer = root.querySelector('#set-timer');
    if (!timer) return;
    const limit = mode();

    if (phase === 'work') {
      timer.textContent = formatTime(Date.now() - workStartedAt);
      return;
    }

    if (phase !== 'rest') return;

    const elapsed = Date.now() - restStartedAt;
    const min = limit.restMin * 1000;
    const max = limit.restMax * 1000;
    const hint = root.querySelector('#set-hint');

    if (elapsed < min) {
      timer.textContent = formatTime(min - elapsed);
      timer.className = 'set-timer is-mandatory';
      if (hint) hint.textContent = 'Обязательный отдых';
    } else if (elapsed < max) {
      timer.textContent = formatTime(max - elapsed);
      timer.className = 'set-timer is-ready';
      if (hint) hint.textContent = 'Можно начинать';
    } else {
      timer.textContent = formatTime(elapsed - max);
      timer.className = 'set-timer is-over';
      if (hint) hint.textContent = 'Пора начинать';
    }

    const primary = root.querySelector('#session-next-set');
    if (primary) {
      const ready = elapsed >= min;
      primary.disabled = !ready;
      primary.textContent = ready ? 'Начать подход' : `Отдых ${formatTime(min - elapsed)}`;
    }
    const next = root.querySelector('#session-next-exercise');
    if (next) next.disabled = false;
  }

  function stepDots(step) {
    return `
      <div class="training-progress" aria-hidden="true">
        ${['Режим', 'Упражнение', 'Подход'].map((title, index) => {
          const number = index + 1;
          const state = number === step ? 'is-active' : number < step ? 'is-done' : '';
          return `<span class="training-progress-dot ${state}" title="${title}">${number}</span>`;
        }).join('')}
      </div>
    `;
  }

  function header(title, subtitle, step, action = 'finish') {
    return `
      <div class="session-header">
        <div>
          <div class="training-kicker">Тренировка</div>
          <h1 class="training-title">${escapeHtml(title)}</h1>
          <div class="training-subtitle">${escapeHtml(subtitle)}</div>
        </div>
        ${action === 'finish' ? '<button class="training-back" type="button" id="session-finish">Завершить</button>' : ''}
        ${action === 'exit' ? '<button class="training-back" type="button" id="session-exit">Назад</button>' : ''}
      </div>
      ${step ? stepDots(step) : ''}
    `;
  }

  function renderMode() {
    main.innerHTML = `
      <div class="session-view">
        ${header('Режим', 'С чего начинаем', 1, 'exit')}
        <div class="session-modes">
          ${Object.values(SESSION_MODES).map(mode => `
            <button type="button" class="session-mode" data-session-mode="${mode.id}">
              <span class="session-mode-title">${mode.label}</span>
              <span class="session-mode-hint">${mode.hint}</span>
              <span class="session-mode-sets">${mode.requiredSets} обязательных · до ${mode.maxSets}</span>
            </button>
          `).join('')}
        </div>
        <div class="training-note">Отдых обязательный: пропустить его нельзя, начать раньше минимума тоже.</div>
      </div>
    `;
  }

  function pickExercises() {
    const checkin = getTrainingCheckin();
    const injuries = (checkin && checkin.injuries) || {};
    const available = getExercises()
      .filter(exercise => {
        const kind = exerciseKind(exercise);
        if (!['base', 'variation', 'isolation', 'simplified', 'cardio'].includes(kind)) return false;
        const primary = exercise.primary || [];
        if (isExerciseHidden(exercise.id, session.mode)) return false;
        return !primary.some(muscle => injuries[muscle]);
      })
      .map(exercise => {
        const priority = exercisePriority(exercise, session.mode);
        const fatigue = session.fatigue || {};
        const sets = (session.exerciseSets || {})[exercise.id] || 0;
        const muscleFatigue = Math.max(0, ...(exercise.primary || []).map(muscle => fatigue[muscle] || 0));
        const secondaryFatigue = Math.max(0, ...(exercise.secondary || []).map(muscle => fatigue[muscle] || 0));
        const score = Math.max(0, priority - muscleFatigue * 2 - secondaryFatigue * 1.5 - sets);
        return {
          ...exercise,
          personal: { ...(exercise.personal || {}), priority: score },
          _muscleFatigue: muscleFatigue
        };
      });
    return orderForDeck(sortExercises(available));
  }

  function lastResult(exerciseId) {
    const history = getSessionHistory();
    for (const item of history) {
      const entry = (item.exercises || []).find(exercise => exercise.exerciseId === exerciseId);
      if (!entry || !entry.sets || !entry.sets.length) continue;
      const best = entry.sets.reduce((a, b) => ((b.reps || 0) * (b.weight || 0) > (a.reps || 0) * (a.weight || 0) ? b : a));
      return { date: item.date, reps: best.reps, weight: best.weight };
    }
    return null;
  }

  function growthValues(exerciseId) {
    const values = [];
    for (const item of getSessionHistory()) {
      const entry = (item.exercises || []).find(exercise => exercise.exerciseId === exerciseId);
      if (!entry || !entry.sets || !entry.sets.length) continue;
      values.push(Math.max(...entry.sets.map(set => Number(set.reps) || 0)));
      if (values.length >= 8) break;
    }
    return values.reverse();
  }

  function growthBars(exerciseId) {
    const values = growthValues(exerciseId);
    if (!values.length) {
      return `<div class="deck-eq is-empty">${'<span></span>'.repeat(8)}</div>`;
    }
    const max = Math.max(...values, 1);
    return `<div class="deck-eq">${values.map(value => (
      `<span style="--h:${Math.max(8, Math.round(value / max * 100))}%"></span>`
    )).join('')}</div>`;
  }

  function recoveryChip(exercise) {
    const left = recoveryUntil(exercise) - Date.now();
    if (left <= 0) return '';
    return `<span class="deck-recovery">Восстановление ${recoveryLabel(left)}</span>`;
  }

  function deckCard(exercise, index, context) {
    const personal = exercise.personal || {};
    const last = lastResult(exercise.id);
    const weight = exercise.weight || personal.load;
    const target = weight && (exercise.targetReps || personal.target)
      ? `${weight}${typeof weight === 'number' ? ' кг' : ''} · цель ${exercise.targetReps || personal.target} повт.`
      : (exercise.targetReps || personal.target ? `Цель: ${exercise.targetReps || personal.target} повт.` : '');
    const kind = exerciseKind(exercise);
    const kindClass = kind === 'variation'
      ? 'harder'
      : ['isolation', 'simplified', 'cardio'].includes(kind)
        ? 'finisher'
        : kind;
    return `
      <article class="deck-card ${index === 0 ? 'is-top' : 'is-behind'}" style="--i:${index}" ${index === 0 ? 'data-deck-top' : ''}>
        <div class="deck-cover">
          <img src="${exercise.image}" alt="${escapeHtml(exercise.name)}" draggable="false">
        </div>
        <div class="deck-body">
          <div class="deck-badges">
            <span class="exercise-role is-${kindClass}">${kindLabel(kind)}</span>
            ${recoveryChip(exercise)}
            ${exercise._muscleFatigue >= 1 ? `<span class="deck-fatigue">Усталость ${Math.round(exercise._muscleFatigue * 10) / 10}</span>` : ''}
          </div>
          <div class="deck-name">${escapeHtml(exercise.name)}</div>
          <div class="deck-meta">${escapeHtml([weight].filter(Boolean).join(' · '))}</div>
          <div class="deck-muscles">${(exercise.primary || []).map(m => `${escapeHtml(muscleLabel(m))}${(exercise.shares || {})[m] ? ` ${(exercise.shares || {})[m]}%` : ''}`).join(' · ')}</div>
          ${(exercise.secondary || []).length ? `<div class="deck-muscles is-muted">${(exercise.secondary || []).map(m => `${escapeHtml(muscleLabel(m))}${(exercise.shares || {})[m] ? ` ${(exercise.shares || {})[m]}%` : ''}`).join(' · ')}</div>` : ''}
          ${target ? `<div class="deck-target">${escapeHtml(target)}</div>` : ''}
          <div class="deck-last">${last ? `Прошлый раз: ${last.reps}${last.weight ? ` × ${last.weight} кг` : ' повторов'}` : 'Ещё не делал'}</div>
          ${index === 0 && context.previous ? `<div class="deck-previous">Предыдущее: ${escapeHtml(context.previous)}</div>` : ''}
          ${personal.note ? `<div class="deck-note">${escapeHtml(personal.note)}</div>` : ''}
          <div class="deck-growth">
            <span class="deck-growth-label">Рост</span>
            ${growthBars(exercise.id)}
          </div>
        </div>
      </article>
    `;
  }

  function renderPick() {
    const exercises = pickExercises();
    const total = exercises.length;
    if (deckIndex >= total) deckIndex = Math.max(0, total - 1);
    const activeEntry = overlay ? currentExercise() : null;
    const activeExercise = activeEntry
      ? getExercises().find(exercise => exercise.id === activeEntry.exerciseId)
      : null;
    const visible = activeExercise ? [activeExercise] : exercises.slice(deckIndex, deckIndex + 3);
    const done = session.exercises.filter(exercise => exercise.sets.length);
    const lastDone = done[done.length - 1];
    const context = {
      previous: lastDone ? `${lastDone.name} · ${lastDone.sets.length} подх.` : ''
    };

    main.innerHTML = `
      <div class="session-view is-deck">
        <div class="deck-stage">
          <div class="deck-top">
            <span class="deck-mode">${mode().label} · ${total ? deckIndex + 1 : 0} / ${total}</span>
            <button class="deck-finish" type="button" id="session-finish">Завершить</button>
          </div>

          ${total === 0
            ? '<div class="exercise-empty">Нет доступных упражнений.</div>'
            : `<div class="deck" id="deck">
                ${visible.map((exercise, index) => deckCard(exercise, index, context)).join('')}
              </div>`}

          <div class="deck-actions">
            <button type="button" class="deck-btn" id="deck-prev" aria-label="Назад" ${deckIndex === 0 ? 'disabled' : ''}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
            <button type="button" class="deck-start" id="deck-start" ${total === 0 ? 'disabled' : ''}>Начать</button>
            <button type="button" class="deck-btn" id="deck-next" aria-label="Вперёд" ${deckIndex >= total - 1 ? 'disabled' : ''}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>
            </button>
          </div>
          <div class="deck-hint">Свайп — листать · «Начать» — выбрать</div>
          ${overlay && currentExercise() ? renderSetOverlay() : ''}
        </div>
      </div>
    `;
  }

  function stepper(key, value, step, label) {
    const shown = value === '' || value == null ? '—' : String(value);
    return `
      <div class="stepper">
        <button type="button" data-stepper="${key}" data-delta="-${step}" aria-label="Меньше">−</button>
        <div class="stepper-value"><span data-stepper-value="${key}">${shown}</span><small>${label}</small></div>
        <button type="button" data-stepper="${key}" data-delta="${step}" aria-label="Больше">+</button>
      </div>
    `;
  }

  function renderMusclePanel(entry, exercise) {
    if (!exercise) return '';
    const fatigue = session.fatigue || {};
    const entries = Object.entries(fatigue).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const max = Math.max(1, ...entries.map(([, value]) => value));
    const shares = exercise.shares || {};

    return `
      <div class="set-muscles">
        <div class="set-muscle-col">
          <div class="set-muscle-title">За сессию</div>
          ${entries.length ? entries.map(([muscle, value]) => `
            <div class="set-muscle-row">
              <span class="set-muscle-name">${escapeHtml(muscleLabel(muscle))}</span>
              <span class="set-muscle-bar"><i style="width: ${Math.round((value / max) * 100)}%"></i></span>
              <span class="set-muscle-value">${Math.round(value * 10) / 10}</span>
            </div>
          `).join('') : '<div class="set-muscle-empty">Пока пусто</div>'}
        </div>
        <div class="set-muscle-col">
          <div class="set-muscle-title">Упражнение</div>
          ${(exercise.primary || []).map(muscle => `
            <div class="set-muscle-row is-primary">
              <span class="set-muscle-name">${escapeHtml(muscleLabel(muscle))}</span>
              <span class="set-muscle-value">${shares[muscle] ? `${shares[muscle]}%` : ''}</span>
            </div>
          `).join('')}
          ${(exercise.secondary || []).map(muscle => `
            <div class="set-muscle-row is-secondary">
              <span class="set-muscle-name">${escapeHtml(muscleLabel(muscle))}</span>
              <span class="set-muscle-value">${shares[muscle] ? `${shares[muscle]}%` : ''}</span>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function renderSetOverlay() {
    const entry = currentExercise();
    if (!entry) return '';
    const limit = mode();
    const count = entry.sets.length;
    const canSwitch = count >= limit.requiredSets;
    const setNumber = Math.min(count + 1, limit.maxSets);
    return `
      <div class="set-overlay">
        <div class="set-sheet">
          <div class="set-head">
            <div>
              <div class="set-name">${escapeHtml(entry.name)}</div>
              <div class="set-sub">${limit.label} · подход ${setNumber} · готово ${count}</div>
            </div>
            <div class="set-count">${count} / ${limit.maxSets}</div>
          </div>

          ${renderMusclePanel(entry, getExercises().find(item => item.id === entry.exerciseId))}

          ${phase === 'idle' ? `
            <div class="set-timer is-idle">0:00</div>
            <div class="set-hint">Готов начать</div>
            <button type="button" class="set-primary" id="session-start-set">Начать подход</button>
          ` : ''}

          ${phase === 'work' ? `
            <div class="set-timer is-work" id="set-timer">0:00</div>
            <div class="set-hint" id="set-hint">Подход идёт</div>
            <button type="button" class="set-primary is-stop" id="session-end-set">Закончить подход</button>
          ` : ''}

          ${phase === 'rest' ? `
            <div class="set-timer is-mandatory" id="set-timer">${formatTime(limit.restMin * 1000)}</div>
            <div class="set-hint" id="set-hint">Обязательный отдых</div>
            <div class="set-steppers">
              ${stepper('reps', inputs.reps, 1, 'повторы')}
              ${stepper('weight', inputs.weight, 2.5, 'кг')}
            </div>
            ${count < limit.maxSets ? `<button type="button" class="set-primary" id="session-next-set" disabled>Отдых ${formatTime(limit.restMin * 1000)}</button>` : ''}
            ${canSwitch ? '<button type="button" class="set-secondary" id="session-next-exercise">Следующее упражнение</button>' : ''}
          ` : ''}
        </div>
      </div>
    `;
  }

  function renderSummary(finished) {
    const stats = sessionStats(finished);
    const duration = (finished.finishedAt || Date.now()) - finished.startedAt;
    summary = finished;
    main.innerHTML = `
      <div class="session-view">
        ${header('Готово', `${SESSION_MODES[finished.mode].label} · ${formatTime(duration)}`, 0, null)}
        <div class="session-card">
          <div class="session-done-title">Тренировка сохранена</div>
          <div class="session-done-grid">
            <div><span>${stats.sets}</span><small>подходов</small></div>
            <div><span>${stats.reps}</span><small>повторов</small></div>
            <div><span>${Math.round(stats.tonnage)}</span><small>кг объёма</small></div>
          </div>
          <button type="button" class="session-primary" id="session-done">К тренировке</button>
        </div>
      </div>
    `;
  }

  function renderFinishConfirm() {
    const stats = sessionStats(session);
    main.innerHTML = `
      <div class="session-view">
        ${header(currentExercise() ? currentExercise().name : 'Тренировка', 'Завершение', 3, null)}
        <div class="session-card">
          <div class="session-done-title">Завершить тренировку?</div>
          <div class="session-summary">
            <span>Подходов: ${stats.sets}</span>
            <span>Повторов: ${stats.reps}</span>
            <span>Объём: ${Math.round(stats.tonnage)} кг</span>
          </div>
          <p class="training-hint">Дальше можно добавить добивку, заминку и растяжку. Пока просто сохраняем.</p>
          <button type="button" class="session-primary" id="session-confirm-finish">Завершить</button>
          <button type="button" class="session-secondary" id="session-cancel-finish">Продолжить</button>
        </div>
      </div>
    `;
  }

  function render() {
    stopTicker();
    if (summary) {
      renderSummary(summary);
    } else if (!session) {
      renderMode();
    } else if (confirmFinish) {
      renderFinishConfirm();
    } else {
      renderPick();
    }
    bind();
    if (phase === 'work' || phase === 'rest') startTicker();
  }

  function startExercise(exerciseId) {
    const exercise = getExercises().find(item => item.id === exerciseId);
    if (!exercise) return;
    addExercise(session, exercise);
    setSessionActive(session, true);
    inputs = { reps: '', weight: String(parseLoad(exercise.personal?.load) || '') };
    phase = 'idle';
    overlay = true;
    render();
  }

  function startSet() {
    const entry = currentExercise();
    if (!entry) return;
    if (phase === 'rest') {
      setRestTime(session, session.exercises.length - 1, Date.now() - restStartedAt);
    }
    workStartedAt = Date.now();
    phase = 'work';
    render();
  }

  function endSet() {
    const entry = currentExercise();
    if (!entry) return;
    const workMs = Date.now() - workStartedAt;
    logSet(session, session.exercises.length - 1, {
      reps: inputs.reps,
      weight: inputs.weight,
      workMs
    });
    const exercise = getExercises().find(item => item.id === entry.exerciseId);
    if (exercise) addSessionFatigue(session, exercise, 1);
    restStartedAt = Date.now();
    phase = 'rest';
    render();
  }

  function nextExercise() {
    if (phase === 'rest') {
      setRestTime(session, session.exercises.length - 1, Date.now() - restStartedAt);
    }
    const entry = currentExercise();
    if (entry && entry.sets.length) {
      const exercise = getExercises().find(item => item.id === entry.exerciseId);
      if (exercise) markExerciseDone(exercise);
    }
    setSessionActive(session, false);
    phase = 'idle';
    overlay = false;
    deckIndex = 0;
    render();
  }

  function finish(now = Date.now()) {
    const entry = currentExercise();
    if (entry && phase === 'rest') {
      setRestTime(session, session.exercises.length - 1, now - restStartedAt);
    }
    if (entry && entry.sets.length) {
      const exercise = getExercises().find(item => item.id === entry.exerciseId);
      if (exercise) markExerciseDone(exercise, now);
    }
    if (!session.exercises.length) {
      cancelSession();
      session = null;
      phase = 'idle';
      if (onExit) onExit();
      return;
    }
    summary = finishSession(session, now);
    session = null;
    phase = 'idle';
    overlay = false;
    render();
  }

  function bind() {
    main.querySelector('#session-exit')?.addEventListener('click', () => {
      if (onExit) onExit();
    });

    main.querySelectorAll('[data-session-mode]').forEach(button => {
      button.addEventListener('click', () => {
        session = startSession(button.dataset.sessionMode);
        phase = 'idle';
        deckIndex = 0;
        inputs = { reps: '', weight: '' };
        render();
      });
    });

    main.querySelectorAll('[data-session-exercise]').forEach(button => {
      button.addEventListener('click', () => startExercise(button.dataset.sessionExercise));
    });

    const chooseTop = () => {
      const list = pickExercises();
      const exercise = list[deckIndex];
      if (exercise) startExercise(exercise.id);
    };

    const goTo = (next) => {
      const total = pickExercises().length;
      deckIndex = Math.max(0, Math.min(total - 1, next));
      renderPick();
      bind();
    };

    main.querySelector('#deck-start')?.addEventListener('click', chooseTop);
    main.querySelector('#deck-prev')?.addEventListener('click', () => goTo(deckIndex - 1));
    main.querySelector('#deck-next')?.addEventListener('click', () => goTo(deckIndex + 1));

    const card = main.querySelector('[data-deck-top]');
    if (card) {
      let startX = 0;
      let dx = 0;
      let dragging = false;
      const reset = () => {
        card.style.transition = '';
        card.style.transform = '';
      };

      card.addEventListener('pointerdown', (event) => {
        dragging = true;
        startX = event.clientX;
        card.classList.add('is-dragging');
        if (card.setPointerCapture) card.setPointerCapture(event.pointerId);
      });

      card.addEventListener('pointermove', (event) => {
        if (!dragging) return;
        dx = event.clientX - startX;
        card.style.transform = `translate(${dx}px, ${Math.abs(dx) * 0.04}px) rotate(${dx / 40}deg)`;
      });

      const endDrag = () => {
        if (!dragging) return;
        dragging = false;
        card.classList.remove('is-dragging');
        if (dx < -70) goTo(deckIndex + 1);
        else if (dx > 70) goTo(deckIndex - 1);
        else reset();
        dx = 0;
      };

      card.addEventListener('pointerup', endDrag);
      card.addEventListener('pointercancel', endDrag);
      card.addEventListener('pointerleave', endDrag);
    }

    main.querySelector('#session-start-set')?.addEventListener('click', startSet);
    main.querySelector('#session-end-set')?.addEventListener('click', endSet);
    main.querySelector('#session-next-set')?.addEventListener('click', startSet);
    main.querySelector('#session-next-exercise')?.addEventListener('click', nextExercise);

    main.querySelectorAll('[data-stepper]').forEach(button => {
      button.addEventListener('click', () => {
        const key = button.dataset.stepper;
        const delta = Number(button.dataset.delta) || 0;
        const current = Number(inputs[key]) || 0;
        let next = current + delta;
        if (key === 'reps') next = Math.max(0, Math.round(next));
        else next = Math.max(0, Math.round(next * 10) / 10);
        inputs[key] = String(next);
        const display = main.querySelector(`[data-stepper-value="${key}"]`);
        if (display) display.textContent = next === 0 ? '—' : String(next);
        const entry = currentExercise();
        if (entry && entry.sets.length) {
          updateLastSet(session, session.exercises.length - 1, { [key]: next });
        }
      });
    });

    main.querySelector('#session-finish')?.addEventListener('click', () => {
      confirmFinish = true;
      render();
    });

    main.querySelector('#session-cancel-finish')?.addEventListener('click', () => {
      confirmFinish = false;
      render();
    });

    main.querySelector('#session-confirm-finish')?.addEventListener('click', () => finish());

    main.querySelector('#session-done')?.addEventListener('click', () => {
      if (onExit) onExit();
    });
  }

  render();
}
