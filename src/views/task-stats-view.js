import { getCompletionStats } from '../logic/task-stats.js';
import { ICONS } from '../utils/icons.js';

const PERIODS = [7, 14, 30, 90];

function renderChart(stats) {
  if (!stats.total) {
    return '<div class="task-stats-empty">Пока нет решений. Выполняй и пропускай задачи — график появится.</div>';
  }

  const labelEvery = Math.max(1, Math.ceil(stats.days / 7));

  return `
    <div class="task-stats-chart" role="img" aria-label="Процент выполненных задач по дням">
      ${stats.series.map((day, index) => {
        const showLabel = index === 0
          || index === stats.series.length - 1
          || index % labelEvery === 0;
        const title = day.total
          ? `${day.label}: выполнено ${day.completed}, пропущено ${day.skipped}`
          : `${day.label}: решений не было`;
        return `
          <div class="task-stats-bar-wrap" title="${title}">
            <div class="task-stats-bar ${day.percent === null ? 'is-empty' : ''}" style="height:${day.percent === null ? 0 : Math.max(2, day.percent)}%;"></div>
            <span class="task-stats-bar-label">${showLabel ? day.label : ''}</span>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

export function openTaskStatsView(initialDays = 14) {
  const screen = document.createElement('div');
  screen.className = 'task-stats-screen';
  document.getElementById('app').appendChild(screen);

  let days = PERIODS.includes(Number(initialDays)) ? Number(initialDays) : 14;

  const close = () => screen.remove();

  function render() {
    const stats = getCompletionStats({ days });

    screen.innerHTML = `
      <div class="screen-header screen-header--padded">
        <button class="back-btn" type="button" data-action="close" aria-label="Назад">${ICONS.back}</button>
        <h1 class="screen-header-title">Статистика задач</h1>
        <span class="screen-header-side"></span>
      </div>

      <div class="task-stats-body">
        <div class="task-stats-period">
          ${PERIODS.map(period => `
            <button class="task-stats-period-btn ${period === days ? 'is-active' : ''}" type="button" data-days="${period}">
              ${period} дн.
            </button>
          `).join('')}
        </div>

        <div class="task-stats-hero">
          <div class="task-stats-kicker">Процент выполненных решений</div>
          <div class="task-stats-value">${stats.percent === null ? '—' : `${stats.percent}%`}</div>
          <div class="task-stats-meta">
            <span><strong>${stats.completed}</strong> выполнено</span>
            <span><strong>${stats.skipped}</strong> пропущено</span>
            <span><strong>${stats.total}</strong> решений</span>
          </div>
        </div>

        ${renderChart(stats)}

        <div class="task-stats-note">
          Считается по решениям в Тиндере: выполнение или пропуск. Дни с несколькими решениями весят больше.
          Учитываются последние 90 дней.
        </div>
      </div>
    `;

    screen.querySelector('[data-action="close"]').addEventListener('click', close);
    screen.querySelectorAll('[data-days]').forEach(button => {
      button.addEventListener('click', () => {
        days = Number(button.dataset.days);
        render();
      });
    });
  }

  render();
  return { close };
}
