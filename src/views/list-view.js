import { getTasksTree } from '../data/tasks-store.js';
import { buildNavIndex } from '../store.js';
import {
  getMoods,
  isTaskHiddenForMood,
  hideTaskForMood,
  showTaskForMood
} from '../data/moods-store.js';
import { createPriorityResolver } from '../data/mood-priorities.js';
import { completeSingleTask } from '../data/archive-store.js';
import { getTimerForTask, stopTimer } from '../data/timer-store.js';
import {
  SORT_OPTIONS,
  METRIC_LABELS,
  sortTasks,
  buildGroups,
  formatMetricValue,
  formatAverage
} from '../logic/list-sorting.js';
import {
  getQuota,
  getQuotaSessionState,
  getQuotaBarSegments
} from '../logic/task-schedule.js';
import { getDisplayStreakSegments } from '../logic/streak.js';
import { isQuotaError } from '../utils/media-compaction.js';
import { ICONS } from '../utils/icons.js';
import { openTaskView } from './task-view.js';

const SORT_STORAGE = 'bonsai-list-sort';
const GROUP_STORAGE = 'bonsai-list-group';
const HIDDEN_STORAGE = 'bonsai-show-hidden';

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function renderMiniProgress(task) {
  if (task.type !== 'cyclic') return '';

  const quota = getQuota(task);
  const states = quota
    ? getQuotaBarSegments(getQuotaSessionState(task, Date.now()))
    : getDisplayStreakSegments(task, Date.now());

  return `
    <div class="list-row-progress" aria-hidden="true">
      ${states.map(state => `<span class="${state}"></span>`).join('')}
    </div>
  `;
}

function canCompleteTask(task) {
  if (task.type !== 'cyclic') return true;
  if (!getQuota(task)) return true;
  const state = getQuotaSessionState(task, Date.now());
  return !!(state && state.canComplete);
}

function completeButtonTitle(task) {
  if (canCompleteTask(task)) {
    return task.type === 'cyclic' ? 'Выполнить' : 'Выполнить и отправить в архив';
  }

  const state = getQuotaSessionState(task, Date.now());
  if (state && state.isDone) return 'Квота закрыта до дедлайна';
  return 'Минимальный интервал ещё не прошёл';
}

export function renderListView() {
  const main = document.getElementById('main-content');
  if (!main) return;

  const moods = getMoods();
  const activeMoodId = localStorage.getItem('bonsai-active-mood') || 'default';
  const activeMood = moods.find(mood => mood.id === activeMoodId) || moods[0];

  let sort = SORT_OPTIONS.find(option => option.id === (localStorage.getItem(SORT_STORAGE) || 'importance-desc'))
    || SORT_OPTIONS[0];
  let sortId = sort.id;
  let groupByFolder = localStorage.getItem(GROUP_STORAGE) === 'true';
  let showHidden = localStorage.getItem(HIDDEN_STORAGE) === 'true';
  let query = '';
  let suppressClickUntil = 0;

  main.innerHTML = `
    <div class="list-view">
      <div class="list-top">
        <div class="list-title-row">
          <h2 class="list-title">Задачи</h2>
          <span class="list-count" id="list-count"></span>
        </div>

        <div class="list-search-wrap">
          ${ICONS.search}
          <input class="list-search" id="list-search" type="search" inputmode="search" placeholder="Поиск по названию" autocomplete="off" />
        </div>

        <div class="list-controls">
          <select class="list-sort" id="list-sort" aria-label="Сортировка">
            ${SORT_OPTIONS.map(option => `<option value="${option.id}" ${option.id === sortId ? 'selected' : ''}>${option.label}</option>`).join('')}
          </select>
          <label class="list-check">
            <input id="list-group" type="checkbox" ${groupByFolder ? 'checked' : ''} />
            Средние по папкам
          </label>
          <button class="list-hidden-toggle ${showHidden ? 'is-active' : ''}" id="list-hidden-toggle" type="button">
            ${showHidden ? 'Скрыть скрытые' : 'Показать скрытые'}
          </button>
        </div>

        <div class="list-hint" id="list-hint"></div>
      </div>

      <div id="list-items"></div>
    </div>
  `;

  const itemsEl = main.querySelector('#list-items');
  const countEl = main.querySelector('#list-count');
  const hintEl = main.querySelector('#list-hint');
  const searchEl = main.querySelector('#list-search');
  const sortEl = main.querySelector('#list-sort');
  const groupEl = main.querySelector('#list-group');
  const hiddenToggle = main.querySelector('#list-hidden-toggle');

  function updateHint() {
    if (!activeMood || activeMoodId === 'default') {
      hintEl.textContent = '«Норма» показывает все задачи. Скрытие доступно в других настроениях.';
      hintEl.style.display = 'flex';
      return;
    }

    hintEl.textContent = showHidden
      ? `Свайп вправо — скрыть или показать задачу для «${activeMood.name}».`
      : `Свайп вправо по задаче — скрыть её для «${activeMood.name}».`;
    hintEl.style.display = 'flex';
  }

  function isHiddenDeep(nav, node) {
    let current = node;
    while (current) {
      if (isTaskHiddenForMood(activeMoodId, current.id)) return true;
      current = current.parentId ? nav.byId.get(current.parentId) : null;
    }
    return false;
  }

  function collectTasks() {
    const tree = getTasksTree();
    const nav = buildNavIndex(tree);
    const resolver = createPriorityResolver(nav, activeMoodId);
    const search = query.trim().toLowerCase();
    const tasks = [];

    nav.byId.forEach(node => {
      if (!node.isLeaf || node.id === nav.rootId) return;

      const hidden = activeMoodId !== 'default' && isHiddenDeep(nav, node);
      if (hidden && !showHidden) return;
      if (search && !node.name.toLowerCase().includes(search)) return;

      tasks.push({
        ...node,
        hidden,
        priority: resolver.resolve(node.id)
      });
    });

    return { nav, resolver, tasks };
  }

  function renderRow(task) {
    const tinderDisabled = task.hidden ? 'disabled' : '';
    const completeDisabled = canCompleteTask(task) ? '' : 'disabled';
    const metric = formatMetricValue(task, sort.key);
    const metricLabel = METRIC_LABELS[sort.key];

    return `
      <div class="list-row-wrap" data-id="${task.id}">
        ${activeMoodId !== 'default' ? `
          <div class="list-row-swipe-hint ${task.hidden ? 'is-show' : 'is-hide'}">
            ${task.hidden ? ICONS.eye : ICONS.eyeOff}
            <span>${task.hidden ? 'Показать' : 'Скрыть'}</span>
          </div>
        ` : ''}

        <div class="list-row ${task.hidden ? 'is-hidden' : ''}" data-id="${task.id}">
          ${renderMiniProgress(task)}

          <div class="list-row-content">
            <button class="list-row-main" type="button" data-action="open" data-id="${task.id}">
              <span class="list-row-title">${escapeHtml(task.name)}</span>
              <span class="list-row-path">${escapeHtml(task.path.slice(0, -1).join(' / ') || 'Корень')}</span>
              <span class="list-row-meta">
                ${task.type === 'cyclic' ? ICONS.cyclic : ICONS.single}
                ${metric ? `<span class="list-row-metric">${escapeHtml(metric)}</span><span>${metricLabel}</span>` : ''}
                ${task.hidden ? '<span class="list-row-badge">скрыта</span>' : ''}
              </span>
            </button>

            <div class="list-row-actions">
              <button class="list-row-action is-complete" type="button" data-action="complete" data-id="${task.id}" title="${escapeHtml(completeButtonTitle(task))}" ${completeDisabled}>
                ${ICONS.check}
              </button>
              <button class="list-row-action is-accent" type="button" data-action="tinder" data-id="${task.id}" title="${task.hidden ? 'Скрыта в этом настроении' : 'Открыть в Тиндере'}" ${tinderDisabled}>
                ${ICONS.tinder}
              </button>
              <button class="list-row-action" type="button" data-action="nav" data-id="${task.id}" title="Открыть в Навигации">
                ${ICONS.folder}
              </button>
              ${task.hidden ? `
                <button class="list-row-action" type="button" data-action="show" data-id="${task.id}" title="Показать для настроения">
                  ${ICONS.eye}
                </button>
              ` : ''}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function bindRowActions(taskById, nav) {
    itemsEl.querySelectorAll('[data-action]').forEach(button => {
      button.addEventListener('click', async event => {
        if (Date.now() < suppressClickUntil) {
          event.preventDefault();
          event.stopPropagation();
          return;
        }

        const task = taskById.get(button.dataset.id);
        if (!task) return;
        const action = button.dataset.action;

        if (action === 'open') {
          openTaskView(task, () => renderItems());
          return;
        }

        if (action === 'complete') {
          if (!canCompleteTask(task)) return;

          if (task.type === 'cyclic') {
            import('./completion-modal.js').then(({ openCompletionModal }) => {
              openCompletionModal(task, activeMoodId, () => renderItems());
            });
            return;
          }

          const confirmed = window.confirm(
            `Выполнить задачу «${task.name}»?\nОна уйдёт в архив.`
          );
          if (!confirmed) return;

          try {
            if (getTimerForTask(task.id)) stopTimer(task.id);
            await completeSingleTask(task, activeMoodId);
            renderItems();
          } catch (err) {
            console.error('Не удалось выполнить задачу из списка', err);
            window.alert(isQuotaError(err)
              ? 'Не хватает места для сохранения. Уменьши или удали фото.'
              : 'Не удалось выполнить задачу. Попробуй ещё раз.');
          }
          return;
        }

        if (action === 'tinder') {
          if (task.hidden) {
            showToast('Сначала покажи задачу для этого настроения.');
            return;
          }
          localStorage.setItem('bonsai-tinder-last-path', JSON.stringify(task.path));
          localStorage.setItem('bonsai-current-mode', 'tinder');
          import('../router.js').then(router => router.showMainView('tinder'));
          return;
        }

        if (action === 'nav') {
          localStorage.setItem('bonsai-nav-target-path', JSON.stringify(task.path));
          localStorage.setItem('bonsai-current-mode', 'navigation');
          import('../router.js').then(router => router.showMainView('navigation'));
          return;
        }

        if (action === 'show') {
          let current = nav.byId.get(task.id);
          while (current) {
            showTaskForMood(activeMoodId, current.id);
            current = current.parentId ? nav.byId.get(current.parentId) : null;
          }
          showToast(`Задача снова видна для «${activeMood.name}».`);
          renderItems();
        }
      });
    });

    itemsEl.querySelectorAll('.list-group-header').forEach(header => {
      header.addEventListener('click', () => {
        if (Date.now() < suppressClickUntil) return;
        try {
          const path = JSON.parse(header.dataset.path);
          localStorage.setItem('bonsai-nav-target-path', JSON.stringify(path));
          localStorage.setItem('bonsai-current-mode', 'navigation');
          import('../router.js').then(router => router.showMainView('navigation'));
        } catch (err) {
          console.warn('Не удалось открыть папку', err);
        }
      });
    });
  }

  function attachSwipe(row, task, nav) {
    let startX = 0;
    let startY = 0;
    let lastDx = 0;
    let swiping = false;
    const wrap = row.closest('.list-row-wrap');
    const hint = wrap ? wrap.querySelector('.list-row-swipe-hint') : null;

    row.addEventListener('touchstart', event => {
      if (event.touches.length !== 1) return;
      startX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
      lastDx = 0;
      swiping = false;
      row.style.transition = 'none';
      if (hint) hint.style.opacity = '0';
    }, { passive: true });

    row.addEventListener('touchmove', event => {
      if (event.touches.length !== 1) return;
      const dx = event.touches[0].clientX - startX;
      const dy = event.touches[0].clientY - startY;

      if (!swiping && Math.abs(dx) > Math.abs(dy) && dx > 10) {
        swiping = true;
      }
      if (!swiping) return;

      lastDx = dx;
      row.style.transform = `translateX(${Math.min(140, Math.max(0, dx))}px)`;
      if (hint) hint.style.opacity = String(Math.min(1, dx / 80));
    }, { passive: true });

    row.addEventListener('touchend', () => {
      row.style.transition = 'transform 0.18s ease-out, opacity 0.18s ease-out';

      if (!swiping || lastDx <= 70) {
        row.style.transform = 'translateX(0)';
        if (hint) hint.style.opacity = '0';
        swiping = false;
        return;
      }

      suppressClickUntil = Date.now() + 500;
      if (hint) hint.style.opacity = '1';
      toggleHidden(row, task, nav);
      swiping = false;
    });
  }

  function toggleHidden(row, task, nav) {
    if (!activeMood || activeMoodId === 'default') {
      row.style.transform = 'translateX(0)';
      showToast('В «Норме» скрытие недоступно: она всегда показывает все задачи.');
      return;
    }

    const wasHidden = task.hidden;
    if (wasHidden) {
      let current = nav.byId.get(task.id);
      while (current) {
        showTaskForMood(activeMoodId, current.id);
        current = current.parentId ? nav.byId.get(current.parentId) : null;
      }
      showToast(`Задача снова видна для «${activeMood.name}».`);
    } else {
      hideTaskForMood(activeMoodId, task.id);
      showToast(`Скрыто для «${activeMood.name}».`);
    }

    row.style.transform = 'translateX(110%)';
    row.style.opacity = '0';
    window.setTimeout(() => renderItems(), 180);
  }

  function renderItems() {
    const { nav, resolver, tasks } = collectTasks();
    const taskById = new Map(tasks.map(task => [task.id, task]));

    countEl.textContent = tasks.length
      ? `${tasks.length} ${tasks.length === 1 ? 'задача' : (tasks.length < 5 ? 'задачи' : 'задач')}`
      : '';

    if (!tasks.length) {
      itemsEl.innerHTML = `
        <div class="list-empty">
          ${query.trim()
            ? `По запросу «${escapeHtml(query.trim())}» ничего не найдено.`
            : (showHidden ? 'Задач нет.' : 'Пока нет задач. Добавь первую через Навигацию.')}
        </div>
      `;
      updateHint();
      return;
    }

    if (groupByFolder) {
      const groups = buildGroups(tasks, sort, resolver, nav);
      itemsEl.innerHTML = groups.map(group => `
        <div class="list-group">
          <button class="list-group-header" type="button" data-path="${escapeHtml(JSON.stringify(group.path))}">
            ${ICONS.folder}
            <span class="list-group-name">${escapeHtml(group.name)}</span>
            ${sort.key !== 'name' ? `<span class="list-group-avg">ср. ${escapeHtml(formatAverage(group.average, sort.key))}</span>` : ''}
            <span class="list-group-count">${group.tasks.length}</span>
          </button>
          ${group.tasks.map(task => renderRow(task)).join('')}
        </div>
      `).join('');
    } else {
      const sorted = sortTasks(tasks, sort, resolver);
      itemsEl.innerHTML = sorted.map(task => renderRow(task)).join('');
    }

    itemsEl.querySelectorAll('.list-row').forEach(row => {
      const task = taskById.get(row.dataset.id);
      if (task) attachSwipe(row, task, nav);
    });

    bindRowActions(taskById, nav);
    updateHint();
  }

  searchEl.addEventListener('input', () => {
    query = searchEl.value;
    renderItems();
  });

  sortEl.addEventListener('change', () => {
    sortId = sortEl.value;
    sort = SORT_OPTIONS.find(option => option.id === sortId) || SORT_OPTIONS[0];
    localStorage.setItem(SORT_STORAGE, sortId);
    renderItems();
  });

  groupEl.addEventListener('change', () => {
    groupByFolder = groupEl.checked;
    localStorage.setItem(GROUP_STORAGE, String(groupByFolder));
    renderItems();
  });

  hiddenToggle.addEventListener('click', () => {
    showHidden = !showHidden;
    localStorage.setItem(HIDDEN_STORAGE, String(showHidden));
    hiddenToggle.textContent = showHidden ? 'Скрыть скрытые' : 'Показать скрытые';
    hiddenToggle.classList.toggle('is-active', showHidden);
    renderItems();
  });

  renderItems();
}

function showToast(message) {
  let toast = document.getElementById('list-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'list-toast';
    toast.className = 'list-toast';
    document.body.appendChild(toast);
  }

  toast.textContent = message;
  toast.classList.add('is-visible');

  if (showToast.timer) window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => {
    toast.classList.remove('is-visible');
  }, 2200);
}
