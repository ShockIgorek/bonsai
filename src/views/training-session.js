import { EXERCISES } from '../data/exercises.js';
import { getTrainingCheckin } from '../data/training-store.js';
import {
  SESSION_MODES,
  getActiveSession,
  startSession,
  addExercise,
  logSet,
  updateLastSet,
  setRestTime,
  finishSession,
  cancelSession,
  getSessionHistory,
  sessionStats
} from '../data/training-session-store.js';
import { muscleLabel } from './muscle-map.js';
import { orderForDeck, recoveryUntil, recoveryLabel, markExerciseDone } from '../data/exercise-recovery.js';

const ROLE_ORDER = { base: 0, harder: 1, finisher: 2 };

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
    const roleA = ROLE_ORDER[a.personal?.role] ?? 9;
    const roleB = ROLE_ORDER[b.personal?.role] ?? 9;
    if (roleA !== roleB) return roleA - roleB;
    return a.name.localeCompare(b.name, 'ru');
  });
}

export function renderTrainingSession(options = {}) {
  const main = document.getElementById('main-content');
  if (!main) return;
  const onExit = typeof options.onExit === 'function' ? options.onExit : null;

  let session = getActiveSession();
  let phase = 'idle';
  let workStartedAt = 0;
  let restStartedAt = 0;
  let inputs = { reps: '', weight: '' };
  let confirmFinish = false;
  let picking = false;
  let deckIndex = 0;
  let summary = null;
  let ticker = null;

  if (session && session.exercises.length) {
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
    const work = root.querySelector('#session-work-timer');
    if (work && phase === 'work') work.textContent = formatTime(Date.now() - workStartedAt);

    const rest = root.querySelector('#session-rest-timer');
    if (rest && phase === 'rest') {
      const elapsed = Date.now() - restStartedAt;
      rest.textContent = formatTime(elapsed);
      const limit = mode();
      const primary = root.querySelector('#session-next-set');
      if (primary) {
        const ready = elapsed >= limit.restMin * 1000;
        primary.disabled = !ready;
        primary.textContent = ready ? 'Начать подход' : `Отдых ${formatTime(limit.restMin * 1000 - elapsed)}`;
      }
      const nextExercise = root.querySelector('#session-next-exercise');
      if (nextExercise) nextExercise.disabled = elapsed < limit.restMin * 1000;
      const hint = root.querySelector('#session-rest-hint');
      if (hint) {
        hint.textContent = elapsed >= limit.restMax * 1000
          ? 'Пора начинать'
          : `Минимум ${formatTime(limit.restMin * 1000)} · максимум ${formatTime(limit.restMax * 1000)}`;
      }
    }
  }

  function persistentInputs() {
    return `
      <div class="session-inputs">
        <label>Повторы
          <input type="number" inputmode="numeric" min="0" data-session-input="reps" value="${escapeHtml(inputs.reps)}" placeholder="—">
        </label>
        <label>Вес, кг
          <input type="number" inputmode="decimal" min="0" step="0.5" data-session-input="weight" value="${escapeHtml(inputs.weight)}" placeholder="—">
        </label>
      </div>
    `;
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
    const available = EXERCISES.filter(exercise => {
      const role = exercise.personal?.role || 'base';
      if (!['base', 'harder', 'finisher'].includes(role)) return false;
      const primary = exercise.primary || [];
      return !primary.some(muscle => injuries[muscle]);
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

  function deckCard(exercise, index) {
    const personal = exercise.personal || {};
    const last = lastResult(exercise.id);
    const target = personal.current && personal.target
      ? `${personal.current} → ${personal.target}`
      : personal.target || personal.current || '';
    return `
      <article class="deck-card ${index === 0 ? 'is-top' : 'is-behind'}" style="--i:${index}" ${index === 0 ? 'data-deck-top' : ''}>
        <div class="deck-cover">
          <img src="${exercise.image}" alt="${escapeHtml(exercise.name)}" draggable="false">
          <span class="exercise-role is-${personal.role || 'base'}">${personal.role === 'finisher' ? 'Добивка' : personal.role === 'harder' ? 'Сложнее' : 'База'}</span>
          ${recoveryChip(exercise)}
        </div>
        <div class="deck-body">
          <div class="deck-title-row">
            <div class="deck-name">${escapeHtml(exercise.name)}</div>
            <div class="deck-priority-block">
              <span class="deck-priority">${personal.priority ?? '—'}</span>
              <small>приоритет</small>
            </div>
          </div>
          <div class="deck-meta">${escapeHtml([personal.load, (exercise.primary || []).map(muscleLabel).join(' · ')].filter(Boolean).join(' · '))}</div>
          ${target ? `<div class="deck-target">${escapeHtml(target)}</div>` : ''}
          <div class="deck-last">${last ? `Прошлый раз: ${last.reps}${last.weight ? ` × ${last.weight} кг` : ' повторов'}` : 'Ещё не делал'}</div>
          ${personal.note ? `<div class="deck-note">${escapeHtml(personal.note)}</div>` : ''}
          <div class="deck-growth">
            <span class="deck-growth-label">Рост</span>
            ${growthBars(exercise.id)}
          </div>
        </div>
        <div class="deck-stamp is-choose">Начать</div>
        <div class="deck-stamp is-skip">Пропустить</div>
      </article>
    `;
  }

  function renderPick() {
    const exercises = pickExercises();
    const checkin = getTrainingCheckin();
    const injuries = Object.keys((checkin && checkin.injuries) || {});
    const done = session.exercises.filter(exercise => exercise.sets.length);
    const lastDone = done[done.length - 1];
    const visible = exercises.slice(deckIndex, deckIndex + 3);
    const finished = exercises.length === 0 || deckIndex >= exercises.length;

    main.innerHTML = `
      <div class="session-view is-deck">
        ${header(mode().label, 'Выбери упражнение', 2)}
        ${injuries.length ? `<div class="session-warning">Исключены зоны травм: ${injuries.map(muscleLabel).join(', ')}</div>` : ''}
        ${lastDone ? `<div class="session-last">Предыдущее: ${escapeHtml(lastDone.name)} · ${lastDone.sets.length} подх.</div>` : ''}

        ${exercises.length === 0 ? '<div class="exercise-empty">Нет доступных упражнений.</div>' : ''}
        ${exercises.length && finished ? `
          <div class="exercise-empty">Колода закончилась.</div>
          <button type="button" class="session-secondary" id="deck-reset">Начать колоду заново</button>
        ` : ''}
        ${exercises.length && !finished ? `
          <div class="deck" id="deck">
            ${visible.map((exercise, index) => deckCard(exercise, index)).join('')}
          </div>
          <div class="deck-actions">
            <button type="button" class="deck-btn is-skip" id="deck-skip" aria-label="Пропустить">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
            <div class="deck-count">${Math.min(deckIndex + 1, exercises.length)} / ${exercises.length}</div>
            <button type="button" class="deck-btn is-choose" id="deck-choose" aria-label="Начать упражнение">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>
            </button>
          </div>
          <div class="deck-hint">Свайп вправо — начать, влево — пропустить</div>
        ` : ''}
      </div>
    `;
  }

  function renderSet() {
    const entry = currentExercise();
    if (!entry) {
      renderPick();
      return;
    }
    const limit = mode();
    const count = entry.sets.length;
    const canAdd = count < limit.maxSets;
    const canSwitch = count >= limit.requiredSets;
    const exercise = EXERCISES.find(item => item.id === entry.exerciseId);
    const personal = (exercise && exercise.personal) || {};
    const meta = [
      personal.load,
      exercise ? (exercise.primary || []).map(muscleLabel).join(' · ') : '',
      personal.target ? `цель: ${personal.target}` : ''
    ].filter(Boolean).join(' · ');

    main.innerHTML = `
      <div class="session-view">
        ${header(entry.name, `${limit.label} · подход ${count + 1} из ${limit.requiredSets} обязательных`, 3)}

        ${meta ? `<div class="session-exercise-meta-line">${escapeHtml(meta)}</div>` : ''}

        <div class="session-card">
          ${phase === 'idle' ? `
            <div class="session-ready">Готов начать первый подход</div>
            <button type="button" class="session-primary" id="session-start-set">Начать подход</button>
          ` : ''}

          ${phase === 'work' ? `
            <div class="session-timer-label">Подход идёт</div>
            <div class="session-timer" id="session-work-timer">0:00</div>
            <button type="button" class="session-primary is-stop" id="session-end-set">Закончить подход</button>
          ` : ''}

          ${phase === 'rest' ? `
            <div class="session-timer-label">Отдых</div>
            <div class="session-timer" id="session-rest-timer">0:00</div>
            <div class="session-rest-hint" id="session-rest-hint">Минимум ${formatTime(limit.restMin * 1000)} · максимум ${formatTime(limit.restMax * 1000)}</div>
            ${persistentInputs()}
            <button type="button" class="session-primary" id="session-next-set" disabled>Отдых ${formatTime(limit.restMin * 1000)}</button>
            ${canSwitch ? `<button type="button" class="session-secondary" id="session-next-exercise" disabled>Следующее упражнение</button>` : ''}
            ${!canAdd ? '<div class="training-note">Лимит подходов на упражнение: 5.</div>' : ''}
          ` : ''}
        </div>

        <div class="session-summary">
          <span>Подходов: ${count}</span>
          <span>Повторов: ${entry.sets.reduce((sum, set) => sum + (set.reps || 0), 0)}</span>
          <span>Макс: ${limit.maxSets}</span>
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
          <button type="button" class="session-primary" id="session-done">К чек-ину</button>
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
    } else if (!session.exercises.length || picking) {
      renderPick();
    } else if (confirmFinish) {
      renderFinishConfirm();
    } else {
      renderSet();
    }
    bind();
    if (phase === 'work' || phase === 'rest') startTicker();
  }

  function startExercise(exerciseId) {
    const exercise = EXERCISES.find(item => item.id === exerciseId);
    if (!exercise) return;
    addExercise(session, exercise);
    inputs = { reps: '', weight: String(parseLoad(exercise.personal?.load) || '') };
    phase = 'idle';
    picking = false;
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
      const exercise = EXERCISES.find(item => item.id === entry.exerciseId);
      if (exercise) markExerciseDone(exercise);
    }
    phase = 'idle';
    picking = true;
    deckIndex = 0;
    render();
  }

  function finish(now = Date.now()) {
    const entry = currentExercise();
    if (entry && phase === 'rest') {
      setRestTime(session, session.exercises.length - 1, now - restStartedAt);
    }
    if (entry && entry.sets.length) {
      const exercise = EXERCISES.find(item => item.id === entry.exerciseId);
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
    picking = false;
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

    const skipTop = () => {
      deckIndex += 1;
      renderPick();
      bind();
    };

    main.querySelector('#deck-choose')?.addEventListener('click', chooseTop);
    main.querySelector('#deck-skip')?.addEventListener('click', skipTop);
    main.querySelector('#deck-reset')?.addEventListener('click', () => {
      deckIndex = 0;
      renderPick();
      bind();
    });

    const card = main.querySelector('[data-deck-top]');
    if (card) {
      let startX = 0;
      let dx = 0;
      let dragging = false;
      const stamps = () => ({
        choose: card.querySelector('.deck-stamp.is-choose'),
        skip: card.querySelector('.deck-stamp.is-skip')
      });
      const reset = () => {
        card.style.transition = '';
        card.style.transform = '';
        const stamp = stamps();
        if (stamp.choose) stamp.choose.style.opacity = '0';
        if (stamp.skip) stamp.skip.style.opacity = '0';
      };
      const fly = (direction) => {
        card.style.transition = 'transform 0.2s ease';
        card.style.transform = `translate(${direction * 520}px, 40px) rotate(${direction * 22}deg)`;
        setTimeout(() => {
          if (direction > 0) chooseTop();
          else skipTop();
        }, 200);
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
        card.style.transform = `translate(${dx}px, ${Math.abs(dx) * 0.06}px) rotate(${dx / 22}deg)`;
        const stamp = stamps();
        if (stamp.choose) stamp.choose.style.opacity = String(Math.max(0, Math.min(1, dx / 90)));
        if (stamp.skip) stamp.skip.style.opacity = String(Math.max(0, Math.min(1, -dx / 90)));
      });

      const endDrag = () => {
        if (!dragging) return;
        dragging = false;
        card.classList.remove('is-dragging');
        if (dx > 90) fly(1);
        else if (dx < -90) fly(-1);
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

    main.querySelectorAll('[data-session-input]').forEach(input => {
      input.addEventListener('input', () => {
        inputs[input.dataset.sessionInput] = input.value;
        const entry = currentExercise();
        if (!entry || !entry.sets.length) return;
        const patch = {};
        patch[input.dataset.sessionInput] = input.dataset.sessionInput === 'weight'
          ? Number(input.value) || 0
          : Number(input.value) || 0;
        updateLastSet(session, session.exercises.length - 1, patch);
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
