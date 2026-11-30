import { getMoods } from '../data/moods-store.js';
import { ICONS } from '../utils/icons.js';
import { getPreferredTimer, getTimerElapsedMs } from '../data/timer-store.js';
import { formatTimerClock } from '../utils/format-time.js';
import { buildNavIndex } from '../store.js';
import { getTasksTree } from '../data/tasks-store.js';
import { getMoodSorting, getSortingSummary } from '../logic/tinder-ranking.js';
import { getMoodTopNodes } from '../logic/mood-summary.js';
import { getThemeFilter } from '../utils/theme-filter.js';
import { imageAttrs, hydrateImages } from '../utils/image-src.js';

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

  // Текущий режим (для подсветки таб-бара)
  const currentMode = localStorage.getItem('bonsai-current-mode') || 'tinder';

  const moods = getMoods();
  const activeMoodId = localStorage.getItem('bonsai-active-mood') || 'default';
  const activeMood = moods.find(m => m.id === activeMoodId) || moods[0];
  const activeMoodName = activeMood ? activeMood.name : 'Bonsai';

  app.innerHTML = `
    <div class="layout">
      ${showHeader ? `
      <header class="header">
        <button class="burger-menu" aria-label="Меню">☰</button>
        <span class="desktop-brand">Bonsai</span>
        <button class="logo-btn" style="background: var(--bg-panel); border: 1px solid var(--border); border-radius: 12px; cursor: pointer; font-size: 16px; font-weight: 700; color: var(--text-main); margin-left: 8px; padding: 8px 16px; font-family: inherit; flex: 1; text-align: left; transition: border-color 0.2s;">${activeMoodName}</button>
        <button id="global-timer" class="global-timer" type="button" aria-label="Активный таймер">
          ${ICONS.timer}
          <span id="global-timer-value">0:00</span>
        </button>
      </header>
      ` : ''}

      ${showHeader ? '<aside id="desktop-mood-sidebar" class="desktop-mood-sidebar" aria-label="Настроения"></aside>' : ''}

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

  // Обработчик бургер-меню (открывает меню импорта/экспорта)
  app.querySelector('.burger-menu')?.addEventListener('click', () => {
    import('./burger-menu.js').then(m => m.openBurgerMenu());
  });

  // Обработчик клика на название настроения (toggle: в настроения / обратно)
  app.querySelector('.logo-btn')?.addEventListener('click', () => {
    const lastScreen = localStorage.getItem('bonsai-last-screen');
    if (lastScreen && lastScreen.startsWith('moods:')) {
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
      localStorage.setItem('bonsai-last-screen', `moods:${currentMode}`);
      import('../router.js').then(m => m.showMoodsScreen());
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
        // Сохраняем режим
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

  const moods = getMoods();
  const nav = buildNavIndex(getTasksTree());
  const activeMoodId = localStorage.getItem('bonsai-active-mood') || 'default';

  sidebar.innerHTML = `
    <div class="desktop-moods-head">
      <span class="desktop-moods-title">Настроения</span>
      <button class="desktop-moods-add" type="button" data-mood-add aria-label="Добавить настроение">${ICONS.plus}</button>
    </div>
    <div class="desktop-moods-list">
      ${moods.map(mood => {
        const isActive = mood.id === activeMoodId;
        const sorting = getSortingSummary(getMoodSorting(mood))
          .map(item => item.word)
          .join(' → ');
        const topNodes = getMoodTopNodes(nav, mood.id, 2)
          .map(node => node.name)
          .join(' · ');
        const filter = getThemeFilter(mood.theme || 'bonsai');

        return `
          <div class="desktop-mood-card ${isActive ? 'is-active' : ''}">
            <div class="desktop-mood-row">
              <span class="desktop-mood-thumb" style="filter: ${filter};">
                ${mood.image
                  ? `<img ${imageAttrs(mood.image)} alt="" draggable="false">`
                  : ICONS.sprout}
              </span>
              <button class="desktop-mood-select" type="button" data-mood-id="${escapeHtml(mood.id)}">
                <span class="desktop-mood-name">${escapeHtml(mood.name)}</span>
                <span class="desktop-mood-sort">${escapeHtml(sorting)}</span>
              </button>
              <button class="desktop-mood-edit" type="button" data-edit-mood="${escapeHtml(mood.id)}" aria-label="Редактировать настроение">${ICONS.edit}</button>
            </div>
            ${isActive ? `
              <div class="desktop-mood-focus">
                <span class="desktop-mood-focus-label">В фокусе</span>
                <span class="desktop-mood-focus-list">${escapeHtml(topNodes || 'Пока нет задач')}</span>
              </div>
              <button class="desktop-mood-calibrate" type="button" data-calibrate-mood="${escapeHtml(mood.id)}">
                ${ICONS.sliders}
                <span>Калибровка</span>
              </button>
            ` : ''}
          </div>
        `;
      }).join('')}
    </div>
  `;

  hydrateImages(sidebar);

  sidebar.querySelectorAll('[data-mood-id]').forEach(button => {
    button.addEventListener('click', () => {
      const moodId = button.dataset.moodId;
      const mood = moods.find(item => item.id === moodId);
      if (!mood) return;

      localStorage.setItem('bonsai-active-mood', moodId);
      const theme = mood.theme || 'bonsai';
      document.documentElement.setAttribute('data-theme', theme);
      localStorage.setItem('bonsai-theme', theme);
      updateHeaderMoodName();

      const mode = localStorage.getItem('bonsai-current-mode') || 'tinder';
      import('../router.js').then(module => module.showMainView(mode));
    });
  });

  sidebar.querySelectorAll('[data-calibrate-mood]').forEach(button => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      const mood = moods.find(item => item.id === button.dataset.calibrateMood);
      if (!mood) return;

      import('./priority-test.js').then(module => {
        module.openPriorityTest(mood, () => {
          mountDesktopMoodSidebar(app);
          const mode = localStorage.getItem('bonsai-current-mode') || 'tinder';
          import('../router.js').then(router => router.showMainView(mode));
        });
      });
    });
  });

  sidebar.querySelectorAll('[data-edit-mood]').forEach(button => {
    button.addEventListener('click', () => {
      const mood = moods.find(item => item.id === button.dataset.editMood);
      if (!mood) return;
      import('./mood-modal.js').then(module => {
        module.openMoodModal(mood, () => {
          mountDesktopMoodSidebar(app);
          updateHeaderMoodName();
          const mode = localStorage.getItem('bonsai-current-mode') || 'tinder';
          import('../router.js').then(router => router.showMainView(mode));
        });
      });
    });
  });

  sidebar.querySelector('[data-mood-add]')?.addEventListener('click', () => {
    import('./mood-modal.js').then(module => {
      module.openMoodModal(null, () => {
        mountDesktopMoodSidebar(app);
        const mode = localStorage.getItem('bonsai-current-mode') || 'tinder';
        import('../router.js').then(router => router.showMainView(mode));
      });
    });
  });
}

export function updateHeaderMoodName() {
  const logo = document.querySelector('.header .logo-btn');
  if (!logo) return;

  const moods = getMoods();
  const activeMoodId = localStorage.getItem('bonsai-active-mood') || 'default';
  const activeMood = moods.find(m => m.id === activeMoodId) || moods[0];

  logo.textContent = activeMood ? activeMood.name : 'Bonsai';
}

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

    const isRunning = !timer.isPaused;
    button.style.display = 'inline-flex';
    button.style.opacity = isRunning ? '1' : '0.65';
    button.classList.toggle('is-running', isRunning);
    value.textContent = formatTimerClock(getTimerElapsedMs(timer));
    button.title = `${isRunning ? 'Таймер' : 'Пауза'}: ${timer.taskName}`;
  };

  const handleClick = () => {
    const timer = getPreferredTimer();
    if (!timer) return;

    if (timer.taskPath && timer.taskPath.length) {
      localStorage.setItem('bonsai-tinder-last-path', JSON.stringify(timer.taskPath));
    }
    if (timer.moodId) {
      localStorage.setItem('bonsai-active-mood', timer.moodId);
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
