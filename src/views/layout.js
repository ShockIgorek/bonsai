import {
  getVisibleActivities,
  getActiveActivity,
  getActivityTheme,
  setActiveActivity
} from '../data/activities-store.js';
import { ICONS } from '../utils/icons.js';
import { openBurgerMenu } from './burger-menu.js';
import { getActivityMode, setActivityMode, defaultMode } from '../data/activity-modes.js';
import { getPreferredTimer, getRunningTimers, getTimerElapsedMs } from '../data/timer-store.js';
import { formatTimerClock } from '../utils/format-time.js';
import { getThemeFilter } from '../utils/theme-filter.js';
import { imageAttrs, hydrateImages } from '../utils/image-src.js';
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

export function renderLayout({ showTabs = true, showHeader = true } = {}) {
  const app = document.getElementById('app');
  if (!app) return;

  // Останавливаем таймеры/слушатели прошлого экрана (Тиндер и т.п.),
  // иначе они продолжат работать поверх нового экрана.
  if (typeof window.__tinderCleanup === 'function') {
    window.__tinderCleanup();
    window.__tinderCleanup = null;
  }
  if (typeof window.__globalTimerCleanup === 'function') {
    window.__globalTimerCleanup();
    window.__globalTimerCleanup = null;
  }
  if (typeof window.__listCleanup === 'function') {
    window.__listCleanup();
    window.__listCleanup = null;
  }
  if (typeof window.__navCleanup === 'function') {
    window.__navCleanup();
    window.__navCleanup = null;
  }

  // Текущий режим (для подсветки таб-бара)
  const activities = getVisibleActivities();
  const activeActivity = getActiveActivity();
  const MODES = ['tinder', 'navigation', 'list'];
  let currentMode = localStorage.getItem('bonsai-current-mode') || 'tinder';
  if (!MODES.includes(currentMode)) currentMode = 'tinder';
  localStorage.setItem('bonsai-current-mode', currentMode);

  if (activeActivity) setActivityMode(activeActivity.id, currentMode);

  const activeActivityName = activeActivity ? activeActivity.name : 'Bonsai';
  const isDesktop = DESKTOP_LAYOUT_ENABLED
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(min-width: 1000px)').matches;
  const isTinderFocus = isDesktop && currentMode === 'tinder';

  app.innerHTML = `
    <div class="layout ${isTinderFocus ? 'is-tinder-focus' : ''}">
      ${showHeader ? `
      <header class="header">
        <button class="burger-menu" aria-label="Меню">☰</button>
        <span class="desktop-brand">Bonsai</span>
        <button class="logo-btn" style="background: var(--bg-panel); border: 1px solid var(--border); border-radius: 12px; cursor: pointer; font-size: 16px; font-weight: 700; color: var(--text-main); margin-left: 8px; padding: 8px 16px; font-family: inherit; flex: 1; text-align: left; transition: border-color 0.2s;">${activeActivityName}</button>
        ${isTinderFocus ? `
          <button id="focus-toggle" class="focus-toggle" type="button" title="Показать панели" aria-label="Показать панели">
            ${ICONS.sliders}
          </button>
        ` : ''}
        <button id="global-timer" class="global-timer" type="button" aria-label="Активный таймер">
          ${ICONS.timer}
          <span id="global-timer-value">0:00</span>
        </button>
      </header>
      ` : ''}

      ${showHeader ? '<aside id="desktop-mood-sidebar" class="desktop-mood-sidebar" aria-label="Занятия"></aside>' : ''}

      <main id="main-content" class="main-content"></main>

      ${showTabs ? `
      <nav class="tab-bar">
        <button class="tab-item ${currentMode === 'tinder' ? 'active' : ''}" data-view="tinder">${ICONS.tinder}</button>
        <button class="tab-item ${currentMode === 'navigation' ? 'active' : ''}" data-view="navigation">${ICONS.folder}</button>
        <button class="tab-item ${currentMode === 'list' ? 'active' : ''}" data-view="list">${ICONS.list}</button>
      </nav>
      ` : ''}
    </div>
  `;

  mountGlobalTimer(app);
  mountDesktopMoodSidebar(app);

  // Полный экран Тиндера: панели скрыты, кнопка в шапке возвращает их.
  app.querySelector('#focus-toggle')?.addEventListener('click', (event) => {
    const layout = app.querySelector('.layout');
    if (!layout) return;
    const focused = layout.classList.toggle('is-tinder-focus');
    const button = event.currentTarget;
    const title = focused ? 'Показать панели' : 'Скрыть панели';
    button.title = title;
    button.setAttribute('aria-label', title);
  });

  // Обработчик бургер-меню (открывает меню импорта/экспорта)
  app.querySelector('.burger-menu')?.addEventListener('click', () => {
    openBurgerMenu();
  });

  // Обработчик клика на название настроения (toggle: в настроения / обратно)
  app.querySelector('.logo-btn')?.addEventListener('click', () => {
    const lastScreen = localStorage.getItem('bonsai-last-screen');
    if (lastScreen && lastScreen.startsWith('activities:')) {
      // Возвращаемся на тот режим, откуда пришли (из lastScreen)
      const prevMode = lastScreen.split(':')[1] || 'tinder';
      localStorage.removeItem('bonsai-last-screen');
      // Обновляем текущий режим, чтобы таб-бар подсветился правильно
      localStorage.setItem('bonsai-current-mode', prevMode);
      import('../router.js').then(m => m.showMainView(prevMode));
    } else {
      // Запоминаем текущий режим (по активной кнопке таб-бара)
      const activeTab = document.querySelector('.tab-item.active');
      const currentMode = activeTab ? activeTab.dataset.view : 'tinder';
      localStorage.setItem('bonsai-last-screen', `activities:${currentMode}`);
      import('../router.js').then(m => m.showActivitiesScreen());
    }
  });

  // Обработчик таб-бара
  if (showTabs) {
    app.querySelectorAll('.tab-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.view;
        // Переключаем активный класс
        app.querySelectorAll('.tab-item').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        // Сохраняем режим для активного занятия
        const active = getActiveActivity();
        if (active) setActivityMode(active.id, mode);
        localStorage.setItem('bonsai-current-mode', mode);
        // Рендерим соответствующий режим
        import('../router.js').then(m => m.showMainView(mode));
      });
    });
  }
}


function mountDesktopMoodSidebar(app) {
  const sidebar = app.querySelector('#desktop-mood-sidebar');
  if (!sidebar) return;

  const activities = getVisibleActivities();
  const active = getActiveActivity();
  const activeId = active ? active.id : 'dela';
  const buildId = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : 'dev';

  sidebar.innerHTML = `
    <div class="desktop-moods-head">
      <span class="desktop-moods-title">Занятия</span>
      <span class="desktop-build">сборка ${escapeHtml(buildId)}</span>
    </div>
    <div class="desktop-moods-list">
      ${activities.map(activity => {
        const isActive = activity.id === activeId;
        const filter = getThemeFilter(getActivityTheme(activity));

        return `
          <div class="desktop-mood-card ${isActive ? 'is-active' : ''}">
            <div class="desktop-mood-row">
              <span class="desktop-mood-thumb">
                ${activity.image
                  ? `<img ${imageAttrs(activity.image)} alt="">`
                  : `<span style="filter: ${filter};">${ICONS.sprout}</span>`}
              </span>
              <button class="desktop-mood-select" type="button" data-activity-id="${escapeHtml(activity.id)}">
                <span class="desktop-mood-name">${escapeHtml(activity.name)}</span>
              </button>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  hydrateImages(sidebar);

  sidebar.querySelectorAll('[data-activity-id]').forEach(button => {
    button.addEventListener('click', () => {
      const activity = setActiveActivity(button.dataset.activityId);
      if (!activity) return;
      updateHeaderActivityName();
      const mode = getActivityMode(activity.id) || defaultMode(activity);
      import('../router.js').then(module => module.showMainView(mode));
    });
  });
}

export function updateHeaderActivityName() {
  const logo = document.querySelector('.header .logo-btn');
  if (!logo) return;

  const activity = getActiveActivity();
  logo.textContent = activity ? activity.name : 'Bonsai';
}

// Совместимость со старыми импортами на время переезда.
export const updateHeaderMoodName = updateHeaderActivityName;

function mountGlobalTimer(app) {
  const button = app.querySelector('#global-timer');
  const value = app.querySelector('#global-timer-value');
  if (!button || !value) return;

  const refresh = () => {
    const timer = getPreferredTimer();
    if (!timer) {
      button.style.display = 'none';
      button.classList.remove('is-running');
      return;
    }

    const running = getRunningTimers();
    const isRunning = !timer.isPaused;
    button.style.display = 'inline-flex';
    button.style.opacity = isRunning ? '1' : '0.65';
    button.classList.toggle('is-running', isRunning);
    const clock = formatTimerClock(getTimerElapsedMs(timer));
    value.textContent = running.length > 1 ? `${clock} +${running.length - 1}` : clock;
    button.title = running.length > 1
      ? `Идут таймеры: ${running.map(item => item.taskName).join(', ')}`
      : `${isRunning ? 'Таймер' : 'Пауза'}: ${timer.taskName}`;
  };

  const handleClick = () => {
    const timer = getPreferredTimer();
    if (!timer) return;

    if (timer.taskPath && timer.taskPath.length) {
      localStorage.setItem('bonsai-tinder-last-path', JSON.stringify(timer.taskPath));
    }
    if (timer.moodId) {
      localStorage.setItem('bonsai-active-mood', timer.moodId);
      localStorage.setItem('bonsai-active-activity', 'dela');
    }
    localStorage.setItem('bonsai-current-mode', 'tinder');
    import('../router.js').then(m => m.showMainView('tinder'));
  };

  const handleVisibility = () => {
    if (!document.hidden) refresh();
  };

  button.addEventListener('click', handleClick);
  window.addEventListener('bonsai-timer-change', refresh);
  document.addEventListener('visibilitychange', handleVisibility);
  const interval = window.setInterval(refresh, 1000);
  refresh();

  window.__globalTimerCleanup = () => {
    window.clearInterval(interval);
    window.removeEventListener('bonsai-timer-change', refresh);
    document.removeEventListener('visibilitychange', handleVisibility);
    button.removeEventListener('click', handleClick);
  };
}
