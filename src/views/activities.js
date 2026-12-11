import {
  getVisibleActivities,
  getActiveActivity,
  getActivityMood,
  getActivityTheme,
  setActiveActivity
} from '../data/activities-store.js';
import { getTasksTree } from '../data/tasks-store.js';
import { buildNavIndex } from '../store.js';
import { getActivityMode, defaultMode } from '../data/activity-modes.js';
import { openActivitySettings } from './activity-settings.js';
import { ICONS } from '../utils/icons.js';
import { getMoodTopNodes } from '../logic/mood-summary.js';
import { updateHeaderActivityName } from './layout.js';
import { getThemeFilter } from '../utils/theme-filter.js';
import { getMoods } from '../data/moods-store.js';

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

export function renderActivitiesScreen({ startup = false } = {}) {
  const main = document.getElementById('main-content');
  if (!main) return;

  const activities = getVisibleActivities();
  const active = getActiveActivity();
  const activeId = active ? active.id : 'dela';
  const nav = buildNavIndex(getTasksTree());
  const moods = getMoods();
  const moodTag = localStorage.getItem('bonsai-mood-tag') || '';

  main.innerHTML = `
    <div class="moods-screen">
      <div class="screen-header">
        <button class="back-btn" type="button" aria-label="Назад">${ICONS.back}</button>
        <h1 class="screen-header-title">Занятия</h1>
        <span class="screen-header-side"></span>
      </div>

      <div class="mood-tag-section">
        <div class="mood-tag-title">Настроение</div>
        <div class="mood-tag-row">
          <button class="mood-tag ${moodTag ? '' : 'is-active'}" type="button" data-mood-tag="">Без настроения</button>
          ${moods.map(mood => `
            <button class="mood-tag ${moodTag === mood.id ? 'is-active' : ''}" type="button" data-mood-tag="${escapeHtml(mood.id)}">${escapeHtml(mood.name)}</button>
          `).join('')}
        </div>
        <div class="mood-tag-note">Колода поднимет задачи с этим настроением выше. Остальные останутся на месте.</div>
      </div>

      <div class="moods-grid">
        ${activities.map(activity => {
          const isActive = activity.id === activeId;
          const theme = getActivityTheme(activity);
          const filter = getThemeFilter(theme);
          const mood = getActivityMood(activity);
          const topNodes = mood ? getMoodTopNodes(nav, mood.id, 3) : [];

          return `
          <div class="mood-card ${isActive ? 'is-active' : ''}" data-activity="${escapeHtml(activity.id)}" data-theme="${theme}" role="button" tabindex="0">
            <div class="mood-cover">
              ${activity.image
                ? `<img class="mood-cover-img" src="${escapeHtml(activity.image)}" alt="">`
                : `<div class="mood-cover-placeholder" style="filter: ${filter};">
                    ${ICONS.sprout}
                  </div>`}
              <button class="mood-settings-btn" type="button" data-activity-settings="${escapeHtml(activity.id)}" aria-label="Настройки занятия">
                ${ICONS.sliders}
              </button>
            </div>

            <div class="mood-info">
              <span class="mood-name">${escapeHtml(activity.name)}</span>
              ${activity.description ? `<span class="mood-desc">${escapeHtml(activity.description)}</span>` : ''}

              ${activity.soon ? `
                <div style="display:inline-flex; align-self:flex-start; padding:2px 7px; border:1px dashed var(--border); border-radius:999px; font-size:9px; font-weight:800; letter-spacing:0.3px; text-transform:uppercase; color:var(--text-muted);">
                  скоро
                </div>
              ` : `
                <div class="mood-top">
                  <div class="mood-top-title">Сейчас в фокусе</div>
                  <div class="mood-top-list">
                    ${topNodes.length
                      ? topNodes.map(node => escapeHtml(node.name)).join(' · ')
                      : 'Пока нет задач'}
                  </div>
                </div>

                <button class="mood-priority-btn" type="button" data-calibrate-activity="${escapeHtml(activity.id)}">
                  Калибровка
                </button>
              `}
            </div>

            ${isActive ? `<div class="mood-active-badge">${ICONS.check}</div>` : ''}
          </div>
        `}).join('')}
      </div>
    </div>
  `;

  main.querySelectorAll('.mood-card[data-activity]').forEach(card => {
    card.addEventListener('click', (event) => {
      if (event.target.closest('[data-calibrate-activity]') || event.target.closest('[data-activity-settings]')) return;
      const activity = setActiveActivity(card.dataset.activity);
      if (!activity) return;

      updateHeaderActivityName();
      const mode = getActivityMode(activity.id) || defaultMode(activity);
      import('../router.js').then(module => module.showMainView(mode));
    });
  });

  if (!main.dataset.settingsBound) {
    main.dataset.settingsBound = '1';
    main.addEventListener('click', (event) => {
      const button = event.target.closest('[data-activity-settings]');
      if (!button) return;
      event.stopPropagation();
      const activity = getVisibleActivities().find(item => item.id === button.dataset.activitySettings);
      if (!activity) return;
      openActivitySettings(activity, () => renderActivitiesScreen({ startup }));
    });
  }

  main.querySelectorAll('[data-mood-tag]').forEach(button => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      const value = button.dataset.moodTag || '';
      if (value) localStorage.setItem('bonsai-mood-tag', value);
      else localStorage.removeItem('bonsai-mood-tag');

      main.querySelectorAll('[data-mood-tag]').forEach(item => {
        item.classList.toggle('is-active', item.dataset.moodTag === value);
      });
    });
  });

  main.querySelectorAll('[data-calibrate-activity]').forEach(button => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      const activity = activities.find(item => item.id === button.dataset.calibrateActivity);
      const mood = getActivityMood(activity);
      if (!mood) return;

      import('./priority-test.js').then(module => {
        module.openPriorityTest(mood, () => renderActivitiesScreen({ startup }));
      });
    });
  });

  main.querySelector('.back-btn')?.addEventListener('click', () => {
    const mode = localStorage.getItem('bonsai-current-mode') || 'tinder';
    import('../router.js').then(module => module.showMainView(mode));
  });
}
