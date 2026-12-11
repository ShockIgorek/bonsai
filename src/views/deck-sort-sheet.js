import { escapeHtml } from '../utils/escape-html.js';

const GROUPS = [
  {
    metric: 'importance',
    title: 'Важность',
    options: [
      { order: 'desc', label: 'важные → неважные' },
      { order: 'asc', label: 'неважные → важные' }
    ]
  },
  {
    metric: 'time',
    title: 'Время',
    options: [
      { order: 'asc', label: 'короткие → длинные' },
      { order: 'desc', label: 'длинные → короткие' }
    ]
  },
  {
    metric: 'difficulty',
    title: 'Сложность',
    options: [
      { order: 'asc', label: 'простые → сложные' },
      { order: 'desc', label: 'сложные → простые' }
    ]
  },
  {
    metric: 'frequency',
    title: 'Частота',
    options: [
      { order: 'desc', label: 'частые → редкие' },
      { order: 'asc', label: 'редкие → частые' }
    ]
  }
];

/**
 * Выбор сортировки колоды. Один тап по строке — новый порядок.
 */
export function openDeckSortSheet(options = {}) {
  const current = options.current || { metric: 'importance', order: 'desc' };
  const onSelect = typeof options.onSelect === 'function' ? options.onSelect : null;
  const onBreakdown = typeof options.onBreakdown === 'function' ? options.onBreakdown : null;

  const overlay = document.createElement('div');
  overlay.className = 'completion-modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card deck-sort-card">
      <div class="modal-header">
        <div style="min-width:0; flex:1;">
          <h2 class="modal-title">Сортировка колоды</h2>
          <div class="deck-sort-subtitle">
            ${escapeHtml(options.taskName || '')}
          </div>
        </div>
        <button class="modal-close" type="button" data-action="close" aria-label="Закрыть">x</button>
      </div>

      <div class="modal-body deck-sort-body">
        ${GROUPS.map(group => `
          <div class="deck-sort-group">
            <div class="deck-sort-title">${escapeHtml(group.title)}</div>
            <div class="deck-sort-options">
              ${group.options.map(option => `
                <button
                  class="deck-sort-option ${current.metric === group.metric && current.order === option.order ? 'is-active' : ''}"
                  type="button"
                  data-metric="${group.metric}"
                  data-order="${option.order}"
                >${escapeHtml(option.label)}</button>
              `).join('')}
            </div>
          </div>
        `).join('')}

        ${onBreakdown ? `
          <button class="deck-sort-breakdown" type="button" data-action="breakdown">
            Почему такая важность?
          </button>
        ` : ''}
      </div>
    </div>
  `;

  const close = () => overlay.remove();

  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) close();
  });

  overlay.querySelector('[data-action="close"]')?.addEventListener('click', close);

  overlay.querySelectorAll('[data-metric]').forEach(button => {
    button.addEventListener('click', () => {
      const next = {
        metric: button.dataset.metric,
        order: button.dataset.order
      };
      close();
      if (onSelect) onSelect(next);
    });
  });

  overlay.querySelector('[data-action="breakdown"]')?.addEventListener('click', () => {
    close();
    if (onBreakdown) onBreakdown();
  });

  document.getElementById('app').appendChild(overlay);
  return overlay;
}
