import { renderListView } from './list-view.js';
import { renderNavView } from './nav-view.js';
import { renderTinderView } from './tinder-view.js';
import { renderTrainingView } from './training-view.js';
import { renderExercisesView } from './exercises-view.js';
import { renderTrainingStatsView } from './training-stats-view.js';
import { getActiveActivity } from '../data/activities-store.js';

export function renderMainView(mode = 'tinder') {
  const main = document.getElementById('main-content');
  if (!main) return;

  const activity = getActiveActivity();
  if (activity && activity.type === 'training') {
    if (mode === 'exercises') {
      renderExercisesView({
        onBack: () => import('../router.js').then(module => module.showMainView('workout'))
      });
      return;
    }
    if (mode === 'stats') {
      renderTrainingStatsView();
      return;
    }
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
