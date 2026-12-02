import { renderLayout } from './views/layout.js';
import { renderThemesScreen } from './views/themes.js';
import { renderMoodsScreen } from './views/moods.js';
import { renderMainView } from './views/main-view.js';
import { appendActivity } from './data/activity-store.js';

export function initRouter() {
  const app = document.getElementById('app');
  if (!app) return;

  // Применяем сохранённую тему при старте
  const savedTheme = localStorage.getItem('bonsai-theme') || 'bonsai';
  document.documentElement.setAttribute('data-theme', savedTheme);

  // На телефоне начинаем с выбора настроения, на ПК сразу показываем
  // текущий экран — список настроений всегда доступен слева.
  localStorage.removeItem('bonsai-last-screen');
  renderLayout({ showHeader: true, showTabs: true });

  const isDesktop = typeof window.matchMedia === 'function'
    && window.matchMedia('(min-width: 1000px)').matches;

  if (isDesktop) {
    renderMainView(localStorage.getItem('bonsai-current-mode') || 'tinder');
  } else {
    renderMoodsScreen({ startup: true });
  }
}

export function showMainView(mode = 'tinder') {
  const app = document.getElementById('app');
  if (!app) return;

  // Применяем сохранённую тему
  const savedTheme = localStorage.getItem('bonsai-theme') || 'bonsai';
  document.documentElement.setAttribute('data-theme', savedTheme);

  renderLayout({ showHeader: true, showTabs: true });
  appendActivity('screen', { mode });
  renderMainView(mode);

  import('./views/wake-modal.js').then(module => module.maybePromptWake());
}

export function showMoodsScreen() {
  const app = document.getElementById('app');
  if (!app) return;

  renderLayout({ showHeader: true, showTabs: true });
  appendActivity('screen', { mode: 'moods' });
  renderMoodsScreen();
}

export function showThemesScreen(options) {
  const app = document.getElementById('app');
  if (!app) return;

  renderLayout({ showHeader: true, showTabs: true });
  appendActivity('screen', { mode: 'themes' });
  renderThemesScreen(options);
}
