import { renderListView } from './list-view.js';
import { renderNavView } from './nav-view.js';
import { renderTinderView } from './tinder-view.js';
import { renderTrainingView } from './training-view.js';
import { getActiveActivity } from '../data/activities-store.js';

export function renderMainView(mode = 'tinder') {
  const main = document.getElementById('main-content');
  if (!main) return;

  const activity = getActiveActivity();
  if (activity && activity.type === 'training') {
    renderTrainingView();
    return;
  }

  if (mode === 'list') {
    renderListView();
    return;
  }

  if (mode === 'navigation') {
    renderNavView();
    return;
  }

  // По умолчанию — Тиндер
  renderTinderView();
}
