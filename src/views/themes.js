import { getMoods, updateMood } from '../data/moods-store.js';
import { getThemeFilter } from '../utils/theme-filter.js';
import { ICONS } from '../utils/icons.js';
import { DESKTOP_LAYOUT_ENABLED } from '../utils/layout-flags.js';

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

export const THEMES = [
  { id: 'bonsai', name: 'Bonsai' },
  { id: 'dark', name: 'Dark' },
  { id: 'light', name: 'Light' },
  { id: 'ember', name: 'Ember' },
  { id: 'training', name: 'Dojo' },
  { id: 'ice', name: 'Ice' },
  { id: 'neon', name: 'Neon' },
  { id: 'vice', name: 'Vice' },
  { id: 'nuance', name: 'Nuance' },
  { id: 'noir', name: 'Noir' },
  { id: 'aqua', name: 'Aqua' },
  { id: 'sunset', name: 'Sunset' },
  { id: 'amber', name: 'Amber' },
  { id: 'forest', name: 'Forest' }
];

/**
 * Экран выбора темы.
 * @param {object} options
 * @param {string} [options.forMoodId] — если задан, тема сохраняется в это настроение
 *                                       и после выбора возвращаемся на экран настроений.
 */
function leaveThemesScreen() {
  const isDesktop = DESKTOP_LAYOUT_ENABLED
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(min-width: 1000px)').matches;

  if (isDesktop) {
    const mode = localStorage.getItem('bonsai-current-mode') || 'tinder';
    import('../router.js').then(m => m.showMainView(mode));
  } else {
    import('../router.js').then(m => m.showMoodsScreen());
  }
}

export function renderThemesScreen({ forMoodId } = {}) {
  const app = document.getElementById('main-content');
  if (!app) return;

  const moods = getMoods();

  // Какая тема сейчас активна для контекста?
  let currentTheme;
  if (forMoodId) {
    const mood = moods.find(m => m.id === forMoodId);
    currentTheme = mood?.theme || 'bonsai';
  } else {
    currentTheme = localStorage.getItem('bonsai-theme') || 'bonsai';
  }
  document.documentElement.setAttribute('data-theme', currentTheme);

  app.innerHTML = `
    <div class="themes-screen">
      <div class="screen-header">
        <button class="back-btn" type="button" aria-label="Назад">${ICONS.back}</button>
        <h1 class="screen-header-title">${forMoodId ? 'Тема настроения' : 'Выбери тему'}</h1>
        <span class="screen-header-side"></span>
      </div>
      <div class="themes-list">
        ${THEMES.map(t => {
          const filter = getThemeFilter(t.id);
          const assignedMoods = moods.filter(m => (m.theme || 'bonsai') === t.id);
          const isCurrent = t.id === currentTheme;

          return `
          <button class="theme-card ${isCurrent ? 'is-current' : ''}" data-theme="${t.id}">
            <div class="theme-preview" data-theme="${t.id}">
              <div class="theme-bg" style="background: var(--bg-card);"></div>
              <div class="theme-preview-img" style="background-image: url('/assets/bonsai-preview.jpg'); filter: ${filter};"></div>

              <div class="theme-preview-overlay">
                <div class="theme-preview-header">
                  <span class="theme-preview-title">${t.name}</span>
                  <span style="display: flex; align-items: center; gap: 8px;">
                    ${isCurrent ? '<span class="theme-current-badge">сейчас</span>' : ''}
                    <span class="theme-preview-badge"></span>
                  </span>
                </div>
                <div class="theme-preview-desc">Пример описания задачи</div>
                <div class="theme-preview-btn">Сделать</div>
              </div>
            </div>

            <div class="theme-usage">
              ${assignedMoods.length
                ? `
                  <span class="theme-usage-title">Используется:</span>
                  ${assignedMoods.map(m => `
                    <span class="theme-usage-chip ${m.id === forMoodId ? 'is-current' : ''}">${escapeHtml(m.name)}</span>
                  `).join('')}
                `
                : `<span class="theme-usage-empty">${isCurrent ? 'Сейчас активна, не привязана к настроению' : 'Не используется'}</span>`}
            </div>
          </button>
        `}).join('')}
      </div>
    </div>
  `;

  // Назад: либо в настроения (если был контекст), либо в настроения (по умолчанию)
  app.querySelector('.back-btn')?.addEventListener('click', () => {
    leaveThemesScreen();
  });

  app.querySelectorAll('.theme-card').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const theme = btn.dataset.theme;

      if (forMoodId) {
        // Сохраняем тему в конкретное настроение
        updateMood(forMoodId, { theme });
        // И применяем её глобально, чтобы пользователь сразу увидел
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('bonsai-theme', theme);
        leaveThemesScreen();
      } else {
        // Глобальная тема (как раньше)
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('bonsai-theme', theme);
        renderThemesScreen();
      }
    });
  });
}

