import { renderLayout } from './views/layout.js';
import { renderThemesScreen } from './views/themes.js';
import { renderActivitiesScreen } from './views/activities.js';
import { renderMainView } from './views/main-view.js';
import { appendActivity } from './data/activity-store.js';
import { getActiveActivity } from './data/activities-store.js';
import { resolveActivityMode, setActivityMode } from './data/activity-modes.js';

export function initRouter() {
  const app = document.getElementById('app');
  if (!app) return;

  // Применяем сохранённую тему при старте
  const savedTheme = localStorage.getItem('bonsai-theme') || 'bonsai';
  document.documentElement.setAttribute('data-theme', savedTheme);

  // На телефоне начинаем с выбора настроения, на ПК сразу показываем
  // текущий экран — список настроений всегда доступен слева.
  localStorage.removeItem('bonsai-last-screen');

  const isDesktop = typeof window.matchMedia === 'function'
    && window.matchMedia('(min-width: 1000px)').matches;

  if (isDesktop) {
    const activity = getActiveActivity();
    const mode = resolveActivityMode(activity);
    localStorage.setItem('bonsai-current-mode', mode);
    renderLayout({ showHeader: true, showTabs: true });
    renderMainView(mode);
    appendActivity('screen', { mode });
  } else {
    renderLayout({ showHeader: true, showTabs: true });
    renderActivitiesScreen({ startup: true });
  }
}

export function showMainView(mode = 'tinder') {
  const app = document.getElementById('app');
  if (!app) return;

  const active = getActiveActivity();
  if (active) setActivityMode(active.id, mode);
  localStorage.setItem('bonsai-current-mode', mode);

  // Применяем сохранённую тему
  const savedTheme = localStorage.getItem('bonsai-theme') || 'bonsai';
  document.documentElement.setAttribute('data-theme', savedTheme);

  renderLayout({ showHeader: true, showTabs: true });
  appendActivity('screen', { mode });
  renderMainView(mode);

  import('./views/wake-modal.js').then(module => module.maybePromptWake());
}

export function showActivitiesScreen() {
  const app = document.getElementById('app');
  if (!app) return;

  renderLayout({ showHeader: true, showTabs: true });
  appendActivity('screen', { mode: 'activities' });
  renderActivitiesScreen();
}

// Совместимость со старыми вызовами на время переезда.
export const showMoodsScreen = showActivitiesScreen;

export function showThemesScreen(options) {
  const app = document.getElementById('app');
  if (!app) return;

  renderLayout({ showHeader: true, showTabs: true });
  appendActivity('screen', { mode: 'themes' });
  renderThemesScreen(options);
}
