import { getActiveActivity, setActiveActivity } from '../data/activities-store.js';
import { getTrainingCheckin, saveTrainingCheckin } from '../data/training-store.js';
import { renderMuscleMap, muscleLabel } from './muscle-map.js';
import { renderExercisesView } from './exercises-view.js';
import { renderTrainingSession } from './training-session.js';

const PLANNED_MUSCLES = {
  chest: 3,
  triceps: 2,
  shoulders: 1
};

const SLEEP_CHOICES = [6, 7, 7.5, 8, 9];

const READINESS_OPTIONS = [
  { id: 'sleepy', label: 'Сонный' },
  { id: 'normal', label: 'Норма' },
  { id: 'fresh', label: 'Бодр' }
];

const MOOD_OPTIONS = [
  { id: 'tired', label: 'Устал' },
  { id: 'normal', label: 'Норма' },
  { id: 'strong', label: 'Полон сил' }
];

const STEP_TITLES = ['Состояние', 'Зоны', 'Итог'];

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function formatHours(value) {
  return String(Number(value) || 0).replace('.', ',');
}

function optionLabel(options, id) {
  const option = options.find(item => item.id === id);
  return option ? option.label : options[1].label;
}

function zoneText(zones) {
  const keys = Object.keys(zones || {});
  if (!keys.length) return 'нет';
  return keys.map(muscleLabel).join(', ');
}

function zoneList(zones) {
  const keys = Object.keys(zones || {});
  return keys.length ? keys.map(muscleLabel).join(' · ') : 'Ничего не отмечено';
}

function metric(value, unit, label, key) {
  return `
    <label class="training-metric">
      <span>${label}</span>
      <span class="training-metric-input">
        <input type="number" inputmode="decimal" data-metric="${key}" value="${value == null ? '' : value}" placeholder="—">
        <small>${unit}</small>
      </span>
    </label>
  `;
}

function choiceGroup(options, selected, attr) {
  return `
    <div class="training-choice" role="group">
      ${options.map(option => `
        <button type="button" class="${option.id === selected ? 'is-selected' : ''}" data-${attr}="${option.id}">${option.label}</button>
      `).join('')}
    </div>
  `;
}

function stepDots(step) {
  return `
    <div class="training-progress" aria-hidden="true">
      ${STEP_TITLES.map((title, index) => {
        const number = index + 1;
        const state = number === step ? 'is-active' : number < step ? 'is-done' : '';
        return `<span class="training-progress-dot ${state}">${number}</span>`;
      }).join('')}
    </div>
  `;
}

export function renderCheckinMarkup(state) {
  const { activityName, checkin, step, zoneMode, zoneSide, zoneOpen } = state;
  const saved = Boolean(state.saved);
  const sleep = Number(checkin.sleepHours) || 7.5;
  const soreness = checkin.soreness || {};
  const injuries = checkin.injuries || {};

  return `
    <div class="training-view">
      <div class="training-header">
        <div>
          <div class="training-kicker">${escapeHtml(activityName || 'Тренировка')}</div>
          <h1 class="training-title">Чек-ин</h1>
          <div class="training-subtitle">Шаг ${step} из 3 · ${STEP_TITLES[step - 1]}</div>
        </div>
        <div class="training-header-actions">
          <button class="training-back" type="button" id="training-exercises">Упражнения</button>
          <button class="training-back" type="button" id="training-back">В Дела</button>
        </div>
      </div>

      ${stepDots(step)}

      <section class="training-step" data-step-panel="1" ${step === 1 ? '' : 'hidden'}>
        <div class="training-plan-card">
          <div class="training-plan-copy">
            <div class="training-plan-label">План на сегодня</div>
            <div class="training-plan-title">Грудь</div>
            <div class="training-plan-note">Отжимания · брусья · гиря</div>
          </div>
          <div class="training-plan-maps">
            ${renderMuscleMap({ side: 'front', intensities: PLANNED_MUSCLES, tone: 'planned', interactive: false })}
            ${renderMuscleMap({ side: 'back', intensities: PLANNED_MUSCLES, tone: 'planned', interactive: false })}
          </div>
        </div>

        <div class="training-card">
          <div class="training-card-head">
            <div class="training-card-title">Сон</div>
            <div class="training-card-value" id="sleep-value">${formatHours(sleep)} ч</div>
          </div>
          <div class="training-sleep">
            <button type="button" class="training-step-btn" data-sleep-step="-0.5" aria-label="Меньше на полчаса">−</button>
            <div class="training-sleep-value"><strong>${formatHours(sleep)}</strong><span>ч</span></div>
            <button type="button" class="training-step-btn" data-sleep-step="0.5" aria-label="Больше на полчаса">+</button>
          </div>
          <div class="training-chips">
            ${SLEEP_CHOICES.map(hours => `
              <button type="button" class="${hours === sleep ? 'is-selected' : ''}" data-sleep-set="${hours}">${formatHours(hours)}</button>
            `).join('')}
          </div>
        </div>

        <div class="training-card">
          <div class="training-card-head">
            <div class="training-card-title">Бодрость</div>
            <div class="training-card-value" id="readiness-value">${optionLabel(READINESS_OPTIONS, checkin.readiness)}</div>
          </div>
          ${choiceGroup(READINESS_OPTIONS, checkin.readiness, 'readiness')}
        </div>

        <div class="training-card">
          <div class="training-card-head">
            <div class="training-card-title">Настроение</div>
            <div class="training-card-value" id="mood-value">${optionLabel(MOOD_OPTIONS, checkin.mood)}</div>
          </div>
          ${choiceGroup(MOOD_OPTIONS, checkin.mood, 'mood')}
        </div>

        <details class="training-card training-metrics">
          <summary>
            <span>Вес, рост, пульс</span>
            <small>необязательно</small>
          </summary>
          <div class="training-metric-grid">
            ${metric(checkin.weight, 'кг', 'Вес', 'weight')}
            ${metric(checkin.height, 'см', 'Рост', 'height')}
            ${metric(checkin.pulse, 'уд/мин', 'Пульс', 'pulse')}
          </div>
        </details>
      </section>

      <section class="training-step" data-step-panel="2" ${step === 2 ? '' : 'hidden'}>
        <div class="training-card">
          <div class="training-card-title">Что ноет и где травма</div>
          <p class="training-hint">
            Гипертрофия — мышцу можно тренировать, но со сниженным объёмом.
            Травма — зона исключается.
          </p>

          <div class="training-zone-row">
            <span class="training-zone-mark is-soreness"></span>
            <div>
              <strong>Ноет</strong>
              <div class="training-zone-value" id="zone-soreness-list">${escapeHtml(zoneList(soreness))}</div>
            </div>
          </div>

          <div class="training-zone-row">
            <span class="training-zone-mark is-injury"></span>
            <div>
              <strong>Травма</strong>
              <div class="training-zone-value" id="zone-injuries-list">${escapeHtml(zoneList(injuries))}</div>
            </div>
          </div>

          <button type="button" class="training-secondary" data-open-zones>Указать зоны</button>
        </div>
      </section>

      <section class="training-step" data-step-panel="3" ${step === 3 ? '' : 'hidden'}>
        <div class="training-card">
          <div class="training-card-title">Итог</div>
          <dl class="training-summary">
            <div><dt>Сон</dt><dd>${formatHours(sleep)} ч</dd></div>
            <div><dt>Бодрость</dt><dd>${optionLabel(READINESS_OPTIONS, checkin.readiness)}</dd></div>
            <div><dt>Настроение</dt><dd>${optionLabel(MOOD_OPTIONS, checkin.mood)}</dd></div>
            <div class="training-summary-metrics" ${checkin.weight || checkin.height || checkin.pulse ? '' : 'hidden'}>
              <dt>Параметры</dt>
              <dd>
                ${checkin.weight ? `${escapeHtml(checkin.weight)} кг` : ''}
                ${checkin.height ? `${escapeHtml(checkin.height)} см` : ''}
                ${checkin.pulse ? `${escapeHtml(checkin.pulse)} уд/мин` : ''}
              </dd>
            </div>
            <div><dt>Ноет</dt><dd>${escapeHtml(zoneText(soreness))}</dd></div>
            <div><dt>Травмы</dt><dd>${escapeHtml(zoneText(injuries))}</dd></div>
          </dl>
        </div>
        <div class="training-note" id="training-note">
          Дальше будет разминка, упражнения и отдых. Пока это чек-ин.
        </div>
        <div class="training-attribution">
          Анатомическая база: OpenStax · T. Kebert · umimeto.org · CC BY-SA 4.0
        </div>
      </section>

      <div class="training-nav">
        <button type="button" class="training-secondary" id="training-prev" ${step === 1 ? 'hidden' : ''}>Назад</button>
        <button type="button" class="training-primary" id="training-next" ${step === 3 ? 'hidden' : ''}>Далее</button>
        <button type="button" class="training-primary" id="training-start" ${step === 3 ? '' : 'hidden'}>Начать тренировку</button>
        <span class="training-save-state">${saved ? 'сохранено' : 'черновик'}</span>
      </div>

      <div class="training-modal ${zoneOpen ? 'is-open' : ''}" id="training-zones" aria-hidden="${zoneOpen ? 'false' : 'true'}">
        <div class="training-modal-backdrop" data-close-zones></div>
        <div class="training-modal-card" role="dialog" aria-modal="true" aria-label="Гипертрофия и травмы">
          <div class="training-modal-head">
            <div>
              <div class="training-plan-label">Чек-ин</div>
              <div class="training-card-title">Гипертрофия и травмы</div>
            </div>
            <button type="button" class="training-icon-btn" data-close-zones aria-label="Закрыть">×</button>
          </div>

          <div class="training-choice" data-zone-mode>
            <button type="button" class="${zoneMode === 'soreness' ? 'is-selected' : ''}" data-zone-mode-value="soreness">Ноет</button>
            <button type="button" class="${zoneMode === 'injury' ? 'is-selected' : ''}" data-zone-mode-value="injury">Травма</button>
          </div>

          <div class="muscle-toggle" role="group" aria-label="Сторона тела">
            <button type="button" class="${zoneSide === 'front' ? 'is-active' : ''}" data-muscle-side="front">Спереди</button>
            <button type="button" class="${zoneSide === 'back' ? 'is-active' : ''}" data-muscle-side="back">Сзади</button>
          </div>
          <div class="training-modal-hint">Нажми на название мышцы, чтобы отметить или снять</div>

          <div class="training-muscle-map" id="training-muscle-map">
            ${renderMuscleMap({
              side: zoneSide,
              intensities: zoneMode === 'injury' ? injuries : soreness,
              tone: zoneMode === 'injury' ? 'injury' : 'soreness',
              interactive: true
            })}
          </div>

          <div class="muscle-legend" data-tone="${zoneMode}">
            <span><i data-level="0"></i>нет</span>
            <span><i data-level="1"></i><span id="zone-legend-label">${zoneMode === 'injury' ? 'травма' : 'ноет'}</span></span>
          </div>

          <button type="button" class="training-primary" data-close-zones>Готово</button>
        </div>
      </div>
    </div>
  `;
}

export function renderTrainingView() {
  const main = document.getElementById('main-content');
  if (!main) return;

  const activity = getActiveActivity();
  const saved = getTrainingCheckin();
  let step = 1;
  let screen = 'checkin';
  let zoneMode = 'soreness';
  let zoneSide = 'front';
  let zoneOpen = false;
  let checkin = saved && saved.sleepHours !== undefined
    ? { ...saved }
    : {
      sleepHours: 7.5,
      readiness: 'normal',
      mood: 'normal',
      weight: null,
      height: null,
      pulse: null,
      soreness: {},
      injuries: {}
    };

  function persist() {
    checkin = saveTrainingCheckin(checkin);
    const state = main.querySelector('.training-save-state');
    if (state) state.textContent = 'сохранено';
  }

  function render() {
    if (screen === 'exercises') {
      renderExercisesView({
        onBack: () => {
          screen = 'checkin';
          render();
        }
      });
      return;
    }
    const scroller = main.querySelector('.training-view');
    const scrollTop = scroller ? scroller.scrollTop : 0;
    main.innerHTML = renderCheckinMarkup({
      activityName: activity ? activity.name : 'Тренировка',
      checkin,
      step,
      zoneMode,
      zoneSide,
      zoneOpen,
      saved: Boolean(getTrainingCheckin())
    });
    const next = main.querySelector('.training-view');
    if (next) next.scrollTop = scrollTop;
    bind();
  }

  function updateSleepUi() {
    const value = formatHours(checkin.sleepHours);
    const label = main.querySelector('#sleep-value');
    if (label) label.textContent = `${value} ч`;
    main.querySelectorAll('[data-sleep-set]').forEach(button => {
      button.classList.toggle('is-selected', Number(button.dataset.sleepSet) === checkin.sleepHours);
    });
  }

  function updateChoiceUi(attr, value, valueId) {
    main.querySelectorAll(`[data-${attr}]`).forEach(button => {
      button.classList.toggle('is-selected', button.dataset[attr] === value);
    });
    const label = main.querySelector(`#${valueId}`);
    if (!label) return;
    const options = attr === 'readiness' ? READINESS_OPTIONS : MOOD_OPTIONS;
    label.textContent = optionLabel(options, value);
  }

  function renderZoneMap() {
    const holder = main.querySelector('#training-muscle-map');
    if (!holder) return;
    holder.innerHTML = renderMuscleMap({
      side: zoneSide,
      intensities: zoneMode === 'injury' ? checkin.injuries : checkin.soreness,
      tone: zoneMode === 'injury' ? 'injury' : 'soreness',
      interactive: true
    });
  }

  function setStep(next) {
    step = Math.max(1, Math.min(3, next));
    render();
  }

  function updateSummaries() {
    const soreness = main.querySelector('#zone-soreness-list');
    const injuries = main.querySelector('#zone-injuries-list');
    if (soreness) soreness.textContent = zoneList(checkin.soreness);
    if (injuries) injuries.textContent = zoneList(checkin.injuries);
  }

  function updateZoneVisuals(muscle) {
    const map = main.querySelector('#training-muscle-map');
    if (!map) return;
    const source = zoneMode === 'injury' ? checkin.injuries : checkin.soreness;
    const active = Boolean(source && source[muscle]);
    map.querySelectorAll(`.muscle-segment[data-muscle="${muscle}"]`).forEach(segment => {
      if (active) segment.dataset.intensity = '1';
      else segment.removeAttribute('data-intensity');
    });
    const label = map.querySelector(`.muscle-label[data-muscle="${muscle}"]`);
    if (label) {
      if (active) label.dataset.intensity = '1';
      else label.removeAttribute('data-intensity');
    }
  }

  function toggleZone(muscle) {
    const source = zoneMode === 'injury' ? checkin.injuries : checkin.soreness;
    const other = zoneMode === 'injury' ? checkin.soreness : checkin.injuries;
    if (source[muscle]) delete source[muscle];
    else {
      source[muscle] = 1;
      if (other) delete other[muscle];
    }
    persist();
    updateZoneVisuals(muscle);
    updateSummaries();
  }

  function openZones() {
    zoneOpen = true;
    const modal = main.querySelector('#training-zones');
    if (modal) {
      modal.classList.add('is-open');
      modal.setAttribute('aria-hidden', 'false');
    }
  }

  function closeZones() {
    zoneOpen = false;
    const modal = main.querySelector('#training-zones');
    if (modal) {
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
    }
  }

  function bind() {
    main.querySelectorAll('[data-sleep-step]').forEach(button => {
      button.addEventListener('click', () => {
        const delta = Number(button.dataset.sleepStep) || 0;
        checkin.sleepHours = Math.max(0, Math.min(14, (Number(checkin.sleepHours) || 7.5) + delta));
        persist();
        updateSleepUi();
      });
    });

    main.querySelectorAll('[data-sleep-set]').forEach(button => {
      button.addEventListener('click', () => {
        checkin.sleepHours = Number(button.dataset.sleepSet) || 7.5;
        persist();
        updateSleepUi();
      });
    });

    main.querySelectorAll('[data-readiness]').forEach(button => {
      button.addEventListener('click', () => {
        checkin.readiness = button.dataset.readiness;
        persist();
        updateChoiceUi('readiness', checkin.readiness, 'readiness-value');
      });
    });

    main.querySelectorAll('[data-mood]').forEach(button => {
      button.addEventListener('click', () => {
        checkin.mood = button.dataset.mood;
        persist();
        updateChoiceUi('mood', checkin.mood, 'mood-value');
      });
    });

    main.querySelectorAll('[data-metric]').forEach(input => {
      input.addEventListener('change', () => {
        const value = input.value.trim();
        checkin[input.dataset.metric] = value === '' ? null : Number(value);
        persist();
      });
    });

    main.querySelector('#training-prev')?.addEventListener('click', () => setStep(step - 1));
    main.querySelector('#training-next')?.addEventListener('click', () => setStep(step + 1));

    main.querySelectorAll('[data-open-zones]').forEach(button => {
      button.addEventListener('click', openZones);
    });

    main.querySelectorAll('[data-close-zones]').forEach(button => {
      button.addEventListener('click', closeZones);
    });

    main.querySelectorAll('[data-zone-mode-value]').forEach(button => {
      button.addEventListener('click', () => {
        zoneMode = button.dataset.zoneModeValue === 'injury' ? 'injury' : 'soreness';
        main.querySelectorAll('.training-choice[data-zone-mode] button').forEach(item => {
          item.classList.toggle('is-selected', item.dataset.zoneModeValue === zoneMode);
        });
        const legend = main.querySelector('#zone-legend-label');
        if (legend) legend.textContent = zoneMode === 'injury' ? 'травма' : 'ноет';
        renderZoneMap();
      });
    });

    main.querySelectorAll('[data-muscle-side]').forEach(button => {
      button.addEventListener('click', () => {
        zoneSide = button.dataset.muscleSide === 'back' ? 'back' : 'front';
        main.querySelectorAll('[data-muscle-side]').forEach(item => {
          item.classList.toggle('is-active', item.dataset.muscleSide === zoneSide);
        });
        renderZoneMap();
      });
    });

    const map = main.querySelector('#training-muscle-map');
    map?.addEventListener('click', (event) => {
      const label = event.target.closest('.muscle-label');
      if (!label || !map.contains(label)) return;
      toggleZone(label.dataset.muscle);
    });

    map?.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const label = event.target.closest('.muscle-label');
      if (!label || !map.contains(label)) return;
      event.preventDefault();
      toggleZone(label.dataset.muscle);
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

    main.querySelector('#training-start')?.addEventListener('click', () => {
      persist();
      renderTrainingSession({
        onExit: () => {
          screen = 'checkin';
          render();
        }
      });
    });

    main.querySelector('#training-exercises')?.addEventListener('click', () => {
      screen = 'exercises';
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
