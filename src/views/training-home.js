import { getTrainingCheckin } from '../data/training-store.js';
import { getRunningTimer } from '../data/timer-store.js';
import { openTimerGuardModal } from './timer-guard-modal.js';
import { getActiveSession, getSessionHistory, sessionStats } from '../data/training-session-store.js';

const READINESS = { sleepy: 'Сонный', normal: 'Норма', fresh: 'Бодр' };
const MOOD = { tired: 'Устал', normal: 'Норма', strong: 'Полон сил' };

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

  const checkin = getTrainingCheckin();
  const active = getActiveSession();
  const history = getSessionHistory();
  const last = history[0] || null;
  const lastStats = last ? sessionStats(last) : null;

  const checkinText = checkin
    ? `Сон ${String(checkin.sleepHours).replace('.', ',')} ч · ${READINESS[checkin.readiness] || 'Норма'} · ${MOOD[checkin.mood] || 'Норма'}`
    : 'Чек-ин не пройден';

  main.innerHTML = `
    <div class="exercises-view training-home">
      <div class="exercises-header">
        <div>
          <div class="training-kicker">Тренировка</div>
          <h1 class="training-title">Сегодня</h1>
          <div class="training-subtitle">${last ? `Последняя: ${last.date} · ${lastStats.sets} подх.` : 'Тренировок ещё не было'}</div>
        </div>
      </div>

      <button class="home-start" type="button" id="home-start">
        ${active ? 'Продолжить тренировку' : 'Начать тренировку'}
      </button>

      <div class="home-status">
        <span>${escapeHtml(checkinText)}</span>
        <span class="home-status-note">${checkin ? 'Чек-ин сохранён' : 'Заполним перед стартом'}</span>
      </div>

      <div class="home-grid">
        ${placeholder('План на неделю', 'Сплит, целевые группы и объём')}
        ${placeholder('Прогресс и рекорды', 'Лучшие результаты и прогноз')}
        ${placeholder('Тело и замеры', 'Вес, пульс, обхваты')}
        ${placeholder('Инвентарь', 'Гиря, гантели, турник, брусья')}
        ${placeholder('Цели', 'Сила, масса, кардио')}
        ${placeholder('Разминка', 'Комплексы и чек-листы')}
      </div>
    </div>
  `;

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
    import('./training-view.js').then(module => module.renderTrainingView());
  });
}
