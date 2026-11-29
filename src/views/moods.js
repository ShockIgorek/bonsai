import { getMoods } from '../data/moods-store.js';
import { getTasksTree } from '../data/tasks-store.js';
import { buildNavIndex } from '../store.js';
import { ICONS } from '../utils/icons.js';
import { getMoodSorting, getSortingSummary } from '../logic/tinder-ranking.js';
import { getMoodTopNodes } from '../logic/mood-summary.js';
import { updateHeaderMoodName } from './layout.js';
import { openMoodModal } from './mood-modal.js';
import { getThemeFilter } from '../utils/theme-filter.js';

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

export function renderMoodsScreen({ startup = false } = {}) {
  const main = document.getElementById('main-content');
  if (!main) return;

  const moods = getMoods();
  const activeMoodId = localStorage.getItem('bonsai-active-mood') || 'default';
  const nav = buildNavIndex(getTasksTree());

  main.innerHTML = `
    <div class="moods-screen">
      <div class="moods-header">
        <button class="back-btn" type="button" aria-label="Назад">${ICONS.back}</button>
        <h1 class="moods-title">Настроения</h1>
        <button class="help-btn" type="button" aria-label="Справка">${ICONS.help}</button>
      </div>

      <div class="moods-grid">
        ${moods.map(m => {
          const isActive = m.id === activeMoodId;
          const theme = m.theme || 'bonsai';
          const filter = getThemeFilter(theme);
          const sortingSummary = getSortingSummary(getMoodSorting(m));
          const topNodes = getMoodTopNodes(nav, m.id, 3);

          return `
          <div class="mood-card ${isActive ? 'is-active' : ''}" data-mood="${m.id}" data-theme="${theme}" role="button" tabindex="0">
            
            <div class="mood-cover">
              ${m.image
                ? `<img src="${m.image}" alt="${escapeHtml(m.name)}" style="filter: ${filter};" onerror="this.style.display='none'"/>`
                : `<div class="mood-cover-placeholder" style="filter: ${filter};">${ICONS.sprout}</div>`}
            </div>

            <div class="mood-info">
              <span class="mood-name">${escapeHtml(m.name)}</span>
              ${m.description ? `<span class="mood-desc">${escapeHtml(m.description)}</span>` : ''}

              <div class="mood-sorting">
                <div class="mood-sorting-summary">
                  <span class="mood-sorting-prefix">Сначала:</span>
                  ${sortingSummary.map((item, index) => `
                    <span class="mood-sorting-word ${index === 0 ? 'is-top' : ''}">${escapeHtml(item.word)}</span>${index < sortingSummary.length - 1 ? '<span class="mood-sorting-arrow">→</span>' : ''}
                  `).join('')}
                </div>
                <button class="mood-sorting-edit" type="button" data-sorting="${m.id}" aria-label="Настроить сортировку" title="Настроить сортировку">${ICONS.sliders}</button>
              </div>

              <div class="mood-top">
                <div class="mood-top-title">Сейчас в фокусе</div>
                <div class="mood-top-list">
                  ${topNodes.length
                    ? topNodes.map(node => escapeHtml(node.name)).join(' · ')
                    : 'Пока нет задач'}
                </div>
              </div>

              <button class="mood-priority-btn" type="button" data-priority="${m.id}">
                Калибровка
              </button>
            </div>

            <button class="edit-mood-btn" data-edit="${m.id}" aria-label="Редактировать">${ICONS.edit}</button>
            
            ${isActive ? `<div class="mood-active-badge">${ICONS.check}</div>` : ''}
          </div>
        `}).join('')}

        <div class="mood-card add-mood" data-mood="add" role="button" tabindex="0">
          <span class="add-mood-plus" aria-hidden="true">${ICONS.plus}</span>
          <span class="add-mood-label">Добавить</span>
        </div>
      </div>
    </div>
  `;

  main.querySelectorAll('.mood-card:not(.add-mood)').forEach(card => {
    card.addEventListener('click', (e) => {
      if (
        e.target.closest('.edit-mood-btn') ||
        e.target.closest('.mood-priority-btn') ||
        e.target.closest('.mood-sorting-edit')
      ) return;
      const moodId = card.dataset.mood;
      const mood = moods.find(m => m.id === moodId);
      if (!mood) return;

      localStorage.setItem('bonsai-active-mood', moodId);
      document.documentElement.setAttribute('data-theme', mood.theme || 'bonsai');
      localStorage.setItem('bonsai-theme', mood.theme || 'bonsai');
      updateHeaderMoodName();

      if (startup) {
        // При запуске выбор настроения сразу ведёт в приложение
        const mode = localStorage.getItem('bonsai-current-mode') || 'tinder';
        import('../router.js').then(m => m.showMainView(mode));
      } else {
        renderMoodsScreen();
      }
    });
  });

  main.querySelectorAll('.edit-mood-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const mood = moods.find(m => m.id === btn.dataset.edit);
      if (mood) openMoodModal(mood, () => renderMoodsScreen({ startup }));
    });
  });

  main.querySelectorAll('.mood-priority-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const mood = moods.find(m => m.id === btn.dataset.priority);
      if (!mood) return;
      import('./priority-test.js').then(module => module.openPriorityTest(
        mood,
        () => renderMoodsScreen({ startup })
      ));
    });
  });

  main.querySelectorAll('.mood-sorting-edit').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const mood = moods.find(m => m.id === btn.dataset.sorting);
      if (!mood) return;
      import('./sorting-modal.js').then(module => module.openSortingModal(
        mood,
        () => renderMoodsScreen({ startup })
      ));
    });
  });

  main.querySelector('.add-mood')?.addEventListener('click', () => {
    openMoodModal(null, () => renderMoodsScreen({ startup }));
  });

  main.querySelector('.help-btn')?.addEventListener('click', () => {
    import('./help-modal.js').then(module => module.openHelpModal('moods'));
  });

  main.querySelector('.back-btn')?.addEventListener('click', () => {
    const lastScreen = localStorage.getItem('bonsai-last-screen');
    localStorage.removeItem('bonsai-last-screen');

    const mode = lastScreen && lastScreen.startsWith('moods:')
      ? lastScreen.split(':')[1]
      : (localStorage.getItem('bonsai-current-mode') || 'tinder');

    import('../router.js').then(m => m.showMainView(mode));
  });
}
