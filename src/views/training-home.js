import { getRunningTimer } from '../data/timer-store.js';
import { openTimerGuardModal } from './timer-guard-modal.js';
import { getActiveSession, getSessionHistory, sessionStats, startSession, SESSION_MODES } from '../data/training-session-store.js';

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function placeholder(title, hint) {
  return `
    <div class="home-card">
      <span class="home-badge">Скоро</span>
      <div class="home-card-title">${title}</div>
      <div class="home-card-hint">${hint}</div>
    </div>
  `;
}

export function renderTrainingHome() {
  const main = document.getElementById('main-content');
  if (!main) return;

  const active = getActiveSession();
  const history = getSessionHistory();
  const last = history[0] || null;
  const lastStats = last ? sessionStats(last) : null;

  main.innerHTML = `
    <div class="exercises-view training-home">
      <div class="exercises-header">
        <div>
          <div class="training-kicker">Тренировка</div>
          <h1 class="training-title">Сегодня</h1>
          <div class="training-subtitle">${last ? `Последняя: ${last.date} · ${lastStats.sets} подх.` : 'Тренировок ещё не было'}</div>
        </div>
      </div>

      <button class="home-start" type="button" id="home-start">Тренировка</button>

      <div class="home-grid">
        <button class="home-card home-card-action" type="button" id="home-calibrate">
          <div class="home-card-title">Калибровка</div>
          <div class="home-card-hint">Что важнее: приоритеты упражнений по режимам</div>
        </button>
        ${placeholder('Прогресс и рекорды', 'Лучшие результаты и прогноз')}
        ${placeholder('Тело и замеры', 'Вес, пульс, обхваты')}
        ${placeholder('Инвентарь', 'Гиря, гантели, турник, брусья')}
        ${placeholder('Цели', 'Сила, масса, кардио')}
        ${placeholder('Разминка', 'Комплексы и чек-листы')}
      </div>
    </div>
  `;

  const startWithMode = (mode) => {
    startSession(mode);
    import('./training-session.js').then(module => module.renderTrainingSession({
      onExit: () => renderTrainingHome()
    }));
  };

  main.querySelector('#home-calibrate')?.addEventListener('click', () => {
    import('./exercise-calibration.js').then(module => module.renderExerciseCalibration({
      onDone: () => renderTrainingHome()
    }));
  });

  main.querySelector('#home-start')?.addEventListener('click', () => {
    if (getRunningTimer()) {
      openTimerGuardModal();
      return;
    }
    if (active) {
      import('./training-session.js').then(module => module.renderTrainingSession({
        onExit: () => renderTrainingHome()
      }));
      return;
    }

    const modal = document.createElement('div');
    modal.className = 'mode-modal';
    modal.innerHTML = `
      <div class="mode-sheet">
        <div class="exercise-detail-label">Режим тренировки</div>
        <div class="mode-list">
          ${Object.values(SESSION_MODES).map(item => `
            <button type="button" class="mode-option" data-mode="${item.id}">
              <span class="mode-option-title">${item.label}</span>
              <span class="mode-option-hint">${item.hint}</span>
            </button>
          `).join('')}
        </div>
        <button type="button" class="session-secondary" data-mode-cancel>Отмена</button>
      </div>
    `;
    document.getElementById('app').appendChild(modal);
    modal.querySelectorAll('[data-mode]').forEach(button => {
      button.addEventListener('click', () => {
        modal.remove();
        startWithMode(button.dataset.mode);
      });
    });
    modal.querySelector('[data-mode-cancel]')?.addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (event) => {
      if (event.target === modal) modal.remove();
    });
  });
}
