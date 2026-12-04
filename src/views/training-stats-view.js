import { getSessionHistory, SESSION_MODES, sessionStats } from '../data/training-session-store.js';

function formatDuration(ms) {
  const total = Math.max(0, Math.round(ms / 60000));
  if (total < 60) return `${total} мин`;
  return `${Math.floor(total / 60)} ч ${total % 60} мин`;
}

function formatDate(value) {
  if (!value) return '';
  const [year, month, day] = value.split('-');
  return `${day}.${month}`;
}

export function renderTrainingStatsView() {
  const main = document.getElementById('main-content');
  if (!main) return;

  const history = getSessionHistory();
  const dayKey = (session) => session.date || '';
  const weekCutoff = Date.now() - 7 * 86400000;
  const monthCutoff = Date.now() - 28 * 86400000;
  const weekDays = new Set(history.filter(s => s.startedAt >= weekCutoff).map(dayKey)).size;
  const monthDays = new Set(history.filter(s => s.startedAt >= monthCutoff).map(dayKey)).size;
  const perWeek = (monthDays / 4).toFixed(1).replace('.', ',');
  const lastAgo = history[0] ? Math.max(0, Math.floor((Date.now() - history[0].startedAt) / 86400000)) : '—';

  const totals = history.reduce((acc, session) => {
    const stats = sessionStats(session);
    acc.sets += stats.sets;
    acc.reps += stats.reps;
    acc.tonnage += stats.tonnage;
    acc.time += (session.finishedAt || session.startedAt) - session.startedAt;
    return acc;
  }, { sets: 0, reps: 0, tonnage: 0, time: 0 });

  main.innerHTML = `
    <div class="exercises-view">
      <div class="exercises-header">
        <div>
          <div class="training-kicker">Тренировка</div>
          <h1 class="training-title">Статистика</h1>
          <div class="training-subtitle">${history.length} тренировок · ${formatDuration(totals.time)}</div>
        </div>
      </div>

      <div class="stats-regularity">
        <div class="exercise-detail-label">Регулярность</div>
        <div class="stats-grid">
          <div class="stats-tile"><span>${weekDays}</span><small>дней за 7</small></div>
          <div class="stats-tile"><span>${monthDays}</span><small>дней за 28</small></div>
          <div class="stats-tile"><span>${perWeek}</span><small>в неделю</small></div>
          <div class="stats-tile"><span>${lastAgo}</span><small>с последней</small></div>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stats-tile"><span>${history.length}</span><small>тренировок</small></div>
        <div class="stats-tile"><span>${totals.sets}</span><small>подходов</small></div>
        <div class="stats-tile"><span>${totals.reps}</span><small>повторов</small></div>
        <div class="stats-tile"><span>${Math.round(totals.tonnage)}</span><small>кг объёма</small></div>
      </div>

      <div class="home-grid" style="margin-bottom: 12px;">
        <div class="home-card"><span class="home-badge">Скоро</span><div class="home-card-title">Объём по мышцам</div><div class="home-card-hint">Подходы и тоннаж за неделю</div></div>
        <div class="home-card"><span class="home-badge">Скоро</span><div class="home-card-title">Рекорды</div><div class="home-card-hint">Лучший вес и повторы</div></div>
        <div class="home-card"><span class="home-badge">Скоро</span><div class="home-card-title">Замеры</div><div class="home-card-hint">Вес, пульс, обхваты</div></div>
        <div class="home-card"><span class="home-badge">Скоро</span><div class="home-card-title">Прогресс</div><div class="home-card-hint">Графики и прогноз</div></div>
      </div>

      ${history.length ? `
        <div class="stats-list">
          ${history.slice(0, 12).map(session => {
            const stats = sessionStats(session);
            const duration = (session.finishedAt || session.startedAt) - session.startedAt;
            const mode = SESSION_MODES[session.mode];
            const exercises = session.exercises.length;
            return `
              <div class="stats-session">
                <div>
                  <div class="stats-session-title">${formatDate(session.date)} · ${mode ? mode.label : session.mode}</div>
                  <div class="stats-session-meta">${exercises} упр · ${stats.sets} подх · ${stats.reps} повт · ${Math.round(stats.tonnage)} кг</div>
                </div>
                <div class="stats-session-time">${formatDuration(duration)}</div>
              </div>
            `;
          }).join('')}
        </div>
      ` : '<div class="exercise-empty">Пока нет тренировок. Начни первую.</div>'}
    </div>
  `;
}
