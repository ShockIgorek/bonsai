import { getActiveActivity, setActiveActivity } from '../data/activities-store.js';
import { getTrainingCheckin, saveTrainingCheckin } from '../data/training-store.js';
import { renderMuscleMap, muscleLabel } from './muscle-map.js';

const PLANNED_MUSCLES = {
  lats: 3,
  biceps: 2,
  traps: 2,
  forearms: 1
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

function sorenessSummary(soreness) {
  const items = Object.entries(soreness || {})
    .filter(([, value]) => Number(value) > 0)
    .sort((a, b) => Number(b[1]) - Number(a[1]));

  if (!items.length) return 'Пока ничего не отмечено.';
  return items.map(([muscle, value]) => `${muscleLabel(muscle)} ${value}/3`).join(' · ');
}

export function renderTrainingView() {
  const main = document.getElementById('main-content');
  if (!main) return;

  const activity = getActiveActivity();
  const saved = getTrainingCheckin();
  let side = 'front';
  let checkin = {
    sleep: saved ? saved.sleep : 3,
    readiness: saved ? saved.readiness : 3,
    soreness: saved && saved.soreness ? { ...saved.soreness } : {}
  };

  function persist() {
    checkin = saveTrainingCheckin(checkin);
    const state = main.querySelector('.training-checkin-state');
    if (state) state.textContent = 'сохранено';
  }

  function updateSorenessSummary() {
    const summary = main.querySelector('#training-soreness-summary');
    if (summary) summary.textContent = sorenessSummary(checkin.soreness);
  }

  function updateMuscleSegments(muscle) {
    const map = main.querySelector('#training-muscle-map');
    if (!map) return;
    const intensity = Number(checkin.soreness[muscle]) || 0;
    map.querySelectorAll(`.muscle-segment[data-muscle="${muscle}"]`).forEach(segment => {
      if (intensity > 0) segment.dataset.intensity = String(intensity);
      else segment.removeAttribute('data-intensity');
    });
    const label = map.querySelector(`.muscle-label[data-muscle="${muscle}"]`);
    if (label) {
      const text = label.querySelector('text');
      const name = muscleLabel(muscle);
      if (text) text.textContent = intensity > 0 ? `${name} ${intensity}` : name;
      if (intensity > 0) label.dataset.intensity = String(intensity);
      else label.removeAttribute('data-intensity');
    }
    updateSorenessSummary();
  }

  function scale(selected, key) {
    return `
      <div class="training-scale" data-scale="${key}">
        ${[1, 2, 3, 4, 5].map(value => `
          <button type="button" class="${value === selected ? 'is-selected' : ''}" data-scale-value="${value}" aria-label="${value} из 5">${value}</button>
        `).join('')}
      </div>
    `;
  }

  function render() {
    main.innerHTML = `
      <div class="training-view">
        <div class="training-header">
          <div>
            <div class="training-kicker">${escapeHtml(activity ? activity.name : 'Тренировка')}</div>
            <h1 class="training-title">Чек-ин</h1>
            <div class="training-subtitle">Сегодня: спина + бицепс</div>
          </div>
          <button class="training-back" type="button" id="training-back">В Дела</button>
        </div>

        <div class="training-plan-card">
          <div class="training-plan-copy">
            <div class="training-plan-label">План на сегодня</div>
            <div class="training-plan-title">Спина + бицепс</div>
            <div class="training-plan-note">Подтягивания · тяга · бицепс</div>
          </div>
          <div class="training-plan-maps">
            ${renderMuscleMap({ side: 'front', intensities: PLANNED_MUSCLES, tone: 'planned', interactive: false })}
            ${renderMuscleMap({ side: 'back', intensities: PLANNED_MUSCLES, tone: 'planned', interactive: false })}
          </div>
        </div>

        <div class="training-checkin-card">
          <div class="training-section-head">
            <div>
              <div class="training-plan-label">Как ты себя чувствуешь?</div>
              <div class="training-section-title">Перед тренировкой</div>
            </div>
            <div class="training-checkin-state">${saved ? 'сохранено' : 'не сохранено'}</div>
          </div>

          <div class="training-field">
            <div class="training-field-head">
              <span>Сон</span>
              <strong>${checkin.sleep}/5</strong>
            </div>
            ${scale(checkin.sleep, 'sleep')}
          </div>

          <div class="training-field">
            <div class="training-field-head">
              <span>Самочувствие</span>
              <strong>${checkin.readiness}/5</strong>
            </div>
            ${scale(checkin.readiness, 'readiness')}
          </div>

          <div class="training-field">
            <div class="training-field-head">
              <span>Что ноет?</span>
              <strong>нажми на мышцу</strong>
            </div>
            <div class="muscle-toggle" role="group" aria-label="Сторона тела">
              <button type="button" class="${side === 'front' ? 'is-active' : ''}" data-muscle-side="front">Спереди</button>
              <button type="button" class="${side === 'back' ? 'is-active' : ''}" data-muscle-side="back">Сзади</button>
            </div>
            <div class="training-muscle-map" id="training-muscle-map">
              ${renderMuscleMap({ side, intensities: checkin.soreness, tone: 'soreness', interactive: true })}
            </div>
            <div class="muscle-legend">
              <span><i data-level="0"></i>нет</span>
              <span><i data-level="1"></i>слабо</span>
              <span><i data-level="2"></i>средне</span>
              <span><i data-level="3"></i>сильно</span>
            </div>
            <div class="training-soreness-summary" id="training-soreness-summary">
              ${escapeHtml(sorenessSummary(checkin.soreness))}
            </div>
          </div>

          <div class="training-actions">
            <button class="training-start" type="button" id="training-start">Начать тренировку</button>
            <button class="training-reset" type="button" id="training-reset">Сбросить чек-ин</button>
          </div>
          <div class="training-note" id="training-note">
            Дальше будет разминка, упражнения и отдых. Пока это чек-ин.
          </div>
          <div class="training-attribution">
            Анатомическая база: OpenStax · T. Kebert · umimeto.org · CC BY-SA 4.0
          </div>
        </div>
      </div>
    `;

    bind();
  }

  function bind() {
    main.querySelectorAll('[data-scale]').forEach(group => {
      group.querySelectorAll('[data-scale-value]').forEach(button => {
        button.addEventListener('click', () => {
          const key = group.dataset.scale;
          checkin[key] = Number(button.dataset.scaleValue) || 3;
          persist();
          group.querySelectorAll('[data-scale-value]').forEach(item => {
            item.classList.toggle('is-selected', item === button);
          });
          const head = group.closest('.training-field')?.querySelector('.training-field-head strong');
          if (head) head.textContent = `${checkin[key]}/5`;
        });
      });
    });

    main.querySelectorAll('[data-muscle-side]').forEach(button => {
      button.addEventListener('click', () => {
        side = button.dataset.muscleSide === 'back' ? 'back' : 'front';
        main.querySelectorAll('[data-muscle-side]').forEach(item => {
          item.classList.toggle('is-active', item === button);
        });
        const map = main.querySelector('#training-muscle-map');
        if (map) {
          map.innerHTML = renderMuscleMap({
            side,
            intensities: checkin.soreness,
            tone: 'soreness',
            interactive: true
          });
        }
      });
    });

    const map = main.querySelector('#training-muscle-map');
    map?.addEventListener('click', (event) => {
      const segment = event.target.closest('.muscle-label');
      if (!segment || !map.contains(segment)) return;
      const muscle = segment.dataset.muscle;
      if (!muscle) return;
      const next = ((Number(checkin.soreness[muscle]) || 0) + 1) % 4;
      if (next === 0) delete checkin.soreness[muscle];
      else checkin.soreness[muscle] = next;
      persist();
      updateMuscleSegments(muscle);
    });

    map?.addEventListener('pointerover', (event) => {
      const label = event.target.closest('.muscle-label');
      if (!label || !map.contains(label)) return;
      map.querySelector(`.muscle-segment[data-muscle="${label.dataset.muscle}"]`)?.classList.add('is-hovered');
    });

    map?.addEventListener('pointerout', (event) => {
      const label = event.target.closest('.muscle-label');
      if (!label) return;
      map.querySelector(`.muscle-segment[data-muscle="${label.dataset.muscle}"]`)?.classList.remove('is-hovered');
    });

    map?.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const segment = event.target.closest('.muscle-label');
      if (!segment || !map.contains(segment)) return;
      event.preventDefault();
      const muscle = segment.dataset.muscle;
      if (!muscle) return;
      const next = ((Number(checkin.soreness[muscle]) || 0) + 1) % 4;
      if (next === 0) delete checkin.soreness[muscle];
      else checkin.soreness[muscle] = next;
      persist();
      updateMuscleSegments(muscle);
    });

    main.querySelector('#training-start')?.addEventListener('click', () => {
      persist();
      const note = main.querySelector('#training-note');
      if (note) note.textContent = 'Чек-ин сохранён. Разминка и сессия — следующий шаг.';
    });

    main.querySelector('#training-reset')?.addEventListener('click', () => {
      checkin = { sleep: 3, readiness: 3, soreness: {} };
      persist();
      render();
    });

    main.querySelector('#training-back')?.addEventListener('click', () => {
      setActiveActivity('dela');
      import('../router.js').then(module => module.showMainView(
        localStorage.getItem('bonsai-current-mode') || 'tinder'
      ));
    });
  }

  render();
}
