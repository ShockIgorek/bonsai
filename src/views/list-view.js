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
import { getTimerForTask, getTimerElapsedMs, stopTimer } from '../data/timer-store.js';
import { getCooldownState } from '../logic/cyclic-schedule.js';
import {
  SORT_OPTIONS,
  METRIC_LABELS,
  sortTasks,
  buildFolderTree,
  formatMetricValue,
  formatAverage
} from '../logic/list-sorting.js';
import {
  getQuota,
  getQuotaSessionState
} from '../logic/task-schedule.js';
import { getProgressSegmentEntries } from '../logic/progress-segments.js';
import { getTaskStatus, TASK_STATUS_LABELS } from '../logic/task-status.js';
import { getTaskRecoveryState } from '../data/recovery-store.js';
import { isQuotaError } from '../utils/media-compaction.js';
import { imageAttrs, hydrateImages } from '../utils/image-src.js';
import { fitTextToLines } from '../utils/fit-text.js';
import {
  formatTimerClock,
  formatCountdown,
  formatShortDateTime
} from '../utils/format-time.js';
import { ICONS } from '../utils/icons.js';
import { openTaskView } from './task-view.js';

const SORT_STORAGE = 'bonsai-list-sort';
const GROUP_STORAGE = 'bonsai-list-group';
const ONLY_HIDDEN_STORAGE = 'bonsai-list-only-hidden';
const COLLAPSED_STORAGE = 'bonsai-list-collapsed';
const ROOT_GROUP_ID = '__root-tasks';

function readCollapsedFolders() {
  try {
    const raw = JSON.parse(localStorage.getItem(COLLAPSED_STORAGE) || '[]');
    return new Set(Array.isArray(raw) ? raw.filter(id => typeof id === 'string') : []);
  } catch (err) {
    return new Set();
  }
}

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

  const entries = getProgressSegmentEntries(task, Date.now());

  return `
    <div class="list-row-progress" aria-hidden="true">
      ${entries.map(entry => {
        const stamp = entry.at ? formatShortDateTime(entry.at) : '';
        return `<span class="${entry.status}"${stamp ? ` title="${escapeHtml(stamp)}"` : ''}></span>`;
      }).join('')}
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

function getTaskVisualState(task) {
  const quota = getQuota(task);
  const isQuota = !!quota;
  const quotaState = isQuota ? getQuotaSessionState(task, Date.now()) : null;
  const cooldown = task.type === 'cyclic' && !isQuota
    ? getCooldownState(task, Date.now())
    : null;
  const timer = getTimerForTask(task.id);
  const recovery = getTaskRecoveryState(task);
  const isQuotaDone = !!(quotaState && quotaState.isDone);
  const isQuotaGap = !!(quotaState && quotaState.minGapRemainingMs > 0);

  return {
    quota,
    isQuota,
    quotaState,
    cooldown,
    timer,
    timerRunning: !!(timer && !timer.isPaused),
    timerPaused: !!(timer && timer.isPaused),
    recovery,
    isResting: !!(recovery && recovery.inRest),
    isCooling: !!(cooldown && cooldown.isCooling && !recovery),
    isBonus: !!(cooldown && !cooldown.isCooling && cooldown.bonusActive),
    isQuotaDone,
    isQuotaGap,
    quotaGapPercent: isQuotaGap && quotaState.minGapMs > 0
      ? Math.round(100 - (quotaState.minGapRemainingMs / quotaState.minGapMs) * 100)
      : 0
  };
}

export function renderListView() {
  const main = document.getElementById('main-content');
  if (!main) return;

  if (typeof window.__listCleanup === 'function') {
    window.__listCleanup();
    window.__listCleanup = null;
  }

  const moods = getMoods();
  const activeMoodId = localStorage.getItem('bonsai-active-mood') || 'default';
  const activeMood = moods.find(mood => mood.id === activeMoodId) || moods[0];

  let sort = SORT_OPTIONS.find(option => option.id === (localStorage.getItem(SORT_STORAGE) || 'importance-desc'))
    || SORT_OPTIONS[0];
  let sortId = sort.id;
  let groupByFolder = localStorage.getItem(GROUP_STORAGE) === 'true';
  let onlyHidden = localStorage.getItem(ONLY_HIDDEN_STORAGE) === 'true';
  const collapsedFolders = readCollapsedFolders();
  const expandedDescriptions = new Set();
  let query = '';

  main.innerHTML = `
    <div class="list-view">
      <div class="list-page-head">
        <h2 class="list-title">Задачи</h2>
        <div class="list-head-right">
          <span class="list-count" id="list-count"></span>
          <button class="list-help-btn" id="list-help" type="button" aria-label="Справка">${ICONS.help}</button>
        </div>
      </div>

      <div class="list-toolbar" aria-label="Сортировка и поиск">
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
          <button class="list-hidden-toggle ${onlyHidden ? 'is-active' : ''}" id="list-hidden-toggle" type="button">
            ${onlyHidden ? 'Все задачи' : 'Только скрытые'}
          </button>
        </div>
      </div>

      <div id="list-items"></div>
    </div>
  `;

  const itemsEl = main.querySelector('#list-items');
  const countEl = main.querySelector('#list-count');
  const searchEl = main.querySelector('#list-search');
  const sortEl = main.querySelector('#list-sort');
  const groupEl = main.querySelector('#list-group');
  const hiddenToggle = main.querySelector('#list-hidden-toggle');
  const helpBtn = main.querySelector('#list-help');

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
    const visual = getTaskVisualState(task);
    const status = getTaskStatus(task, {
      hidden: task.hidden,
      timer: visual.timer,
      resting: visual.isResting,
      recovering: !!(visual.recovery && visual.recovery.multiplier < 1)
    });
    const statusLabel = TASK_STATUS_LABELS[status];
    const tinderDisabled = task.hidden ? 'disabled' : '';
    const earlyQuotaRestart = !!(visual.isQuotaDone && visual.quotaState.minGapRemainingMs <= 0);
    const canStart = canCompleteTask(task) || earlyQuotaRestart;
    const completeDisabled = canStart ? '' : 'disabled';
    const hideDisabled = !task.hidden && activeMoodId === 'default' ? 'disabled' : '';
    const metric = formatMetricValue(task, sort.key);
    const metricLabel = METRIC_LABELS[sort.key];
    const thumb = task.image
      ? `<img ${imageAttrs(task.image)} alt="" loading="lazy" draggable="false" />`
      : `<span class="list-row-thumb-placeholder">${ICONS.sprout}</span>`;

    const rowClasses = [
      'list-row',
      task.hidden ? 'is-hidden' : '',
      visual.isCooling ? 'is-cooling' : '',
      visual.isQuotaDone ? 'is-quota-done' : '',
      visual.timerRunning ? 'has-timer-running' : '',
      visual.timerPaused ? 'has-timer-paused' : ''
    ].filter(Boolean).join(' ');

    let thumbOverlay = '';
    if (visual.isCooling) {
      thumbOverlay = `
        <span class="list-row-thumb-overlay">
          ${ICONS.timer}
          <strong>${Math.round(visual.cooldown.ratio * 100)}%</strong>
        </span>
      `;
    } else if (visual.isQuotaDone) {
      thumbOverlay = `
        <span class="list-row-thumb-overlay is-done">
          ${ICONS.check}
          <strong>готово</strong>
        </span>
      `;
    } else if (visual.isQuotaGap) {
      thumbOverlay = `
        <span class="list-row-thumb-overlay">
          ${ICONS.timer}
          <strong>${visual.quotaGapPercent}%</strong>
        </span>
      `;
    }

    const repeatAction = visual.isCooling || earlyQuotaRestart;
    const completeIcon = repeatAction ? ICONS.cyclic : ICONS.check;
    const completeClass = repeatAction ? 'is-repeat' : 'is-complete';
    const completeTitle = earlyQuotaRestart
      ? 'Начать новую квоту досрочно'
      : (visual.isCooling ? 'Выполнить повторно' : completeButtonTitle(task));

    const statusItems = [];
    if (visual.isCooling) {
      statusItems.push(`<span class="list-row-status">${ICONS.timer} восстановится ${formatShortDateTime(visual.cooldown.nextAt)} · ${formatCountdown(visual.cooldown.remainingMs)}</span>`);
    }
    if (visual.isQuotaDone) {
      statusItems.push(`<span class="list-row-status">${ICONS.check} готово ${visual.quotaState.completed}/${visual.quotaState.count} · до ${formatShortDateTime(visual.quotaState.deadline)}</span>`);
    }
    if (visual.isQuotaGap) {
      statusItems.push(`<span class="list-row-status">${ICONS.timer} следующий раз через ${formatCountdown(visual.quotaState.minGapRemainingMs)}</span>`);
    }
    if (visual.isBonus) {
      statusItems.push(`<span class="list-row-status is-bonus">${ICONS.cyclic} бонус +25% до ${formatShortDateTime(visual.cooldown.bonusEndsAt)}</span>`);
    }

    const timerBadge = visual.timer
      ? `<span class="list-row-timer ${visual.timerPaused ? 'is-paused' : ''}" data-timer-task="${task.id}">${ICONS.timer} ${formatTimerClock(getTimerElapsedMs(visual.timer))}${visual.timerPaused ? ' · пауза' : ''}</span>`
      : '';
    const descOpen = expandedDescriptions.has(task.id);

    return `
      <div class="list-row-wrap" data-id="${task.id}">
        <div class="${rowClasses}" data-id="${task.id}">
          ${renderMiniProgress(task)}

          <div class="list-row-content">
            <span class="list-row-thumb-col">
              <span class="list-row-thumb" aria-hidden="true">
                ${thumb}
                ${thumbOverlay}
              </span>
              <span class="task-status is-${status}">${statusLabel}</span>
            </span>

            <button class="list-row-main" type="button" data-action="open" data-id="${task.id}">
              <span class="list-row-title">${escapeHtml(task.name)}</span>
              <span class="list-row-path">${escapeHtml(task.path.slice(1, -1).join(' / ') || 'Без папки')}</span>
              <span class="list-row-meta">
                ${task.type === 'cyclic' ? ICONS.cyclic : ICONS.single}
                ${metric ? `<span class="list-row-metric">${escapeHtml(metric)}</span><span>${metricLabel}</span>` : ''}
                ${timerBadge}
              </span>
              ${statusItems.length ? `<span class="list-row-statuses">${statusItems.join('')}</span>` : ''}
            </button>

            <div class="list-row-actions">
              <button class="list-row-action ${completeClass}" type="button" data-action="complete" data-id="${task.id}" title="${escapeHtml(completeTitle)}" ${completeDisabled}>
                ${completeIcon}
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
              ` : `
                <button class="list-row-action" type="button" data-action="hide" data-id="${task.id}" title="${activeMoodId === 'default' ? 'В «Норме» скрытие недоступно' : `Скрыть для «${activeMood.name}»`}" ${hideDisabled}>
                  ${ICONS.eyeOff}
                </button>
              `}
            </div>
          </div>

          ${task.desc ? `
            <div class="list-row-desc-block">
              <button class="list-row-desc-toggle ${descOpen ? 'is-open' : ''}" type="button" data-action="toggle-desc" data-id="${task.id}" aria-expanded="${descOpen ? 'true' : 'false'}" title="${descOpen ? 'Свернуть описание' : 'Показать описание'}">
                <span class="list-row-desc-chevron" style="display: flex;">${ICONS.chevronDown}</span>
                <span>Описание</span>
              </button>
              <div class="list-row-desc" ${descOpen ? '' : 'hidden'}>${escapeHtml(task.desc)}</div>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  function fitListTitles() {
    itemsEl.querySelectorAll('.list-row-title').forEach(title => {
      fitTextToLines(title, { maxSize: 15, minSize: 11, maxLines: 2 });
    });
  }

  function bindRowActions(taskById, nav) {
    itemsEl.querySelectorAll('[data-action]').forEach(button => {
      button.addEventListener('click', async event => {
        const task = taskById.get(button.dataset.id);
        if (!task) return;
        const action = button.dataset.action;

        if (action === 'toggle-desc') {
          const row = button.closest('.list-row');
          const descEl = row && row.querySelector('.list-row-desc');
          if (!descEl) return;

          const isOpen = button.classList.toggle('is-open');
          button.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
          button.title = isOpen ? 'Свернуть описание' : 'Показать описание';
          descEl.hidden = !isOpen;

          if (isOpen) expandedDescriptions.add(task.id);
          else expandedDescriptions.delete(task.id);
          return;
        }

        if (action === 'open') {
          openTaskView(task, () => renderItems());
          return;
        }

        if (action === 'complete') {
          const visual = getTaskVisualState(task);
          const earlyQuotaRestart = !!(visual.isQuotaDone && visual.quotaState.minGapRemainingMs <= 0);
          if (!canCompleteTask(task) && !earlyQuotaRestart) return;

          if (task.type === 'cyclic') {
            import('./completion-modal.js').then(({ openCompletionModal }) => {
              openCompletionModal(task, activeMoodId, () => renderItems(), {
                forceQuotaRestart: earlyQuotaRestart
              });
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

        if (action === 'hide') {
          if (activeMoodId === 'default') {
            showToast('В «Норме» скрытие недоступно: она всегда показывает все задачи.');
            return;
          }
          hideTaskForMood(activeMoodId, task.id);
          showToast(`Скрыто для «${activeMood.name}».`);
          renderItems();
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

    itemsEl.querySelectorAll('[data-collapse-id]').forEach(button => {
      button.addEventListener('click', () => {
        const id = button.dataset.collapseId;
        if (!id) return;

        if (collapsedFolders.has(id)) collapsedFolders.delete(id);
        else collapsedFolders.add(id);

        localStorage.setItem(COLLAPSED_STORAGE, JSON.stringify([...collapsedFolders]));
        renderItems();
      });
    });
  }

  function sortTimerTasks(tasks) {
    return tasks.slice().sort((a, b) => {
      const aTimer = getTimerForTask(a.id);
      const bTimer = getTimerForTask(b.id);
      const aRank = aTimer ? (aTimer.isPaused ? 1 : 0) : 2;
      const bRank = bTimer ? (bTimer.isPaused ? 1 : 0) : 2;

      if (aRank !== bRank) return aRank - bRank;
      if (aTimer && bTimer) {
        return (bTimer.lastStartedAt - aTimer.lastStartedAt)
          || (bTimer.updatedAt - aTimer.updatedAt);
      }
      return 0;
    });
  }

  function sortWithTimerPriority(tasks, resolver) {
    const timers = [];
    const rest = [];

    for (const task of tasks) {
      if (getTimerForTask(task.id)) timers.push(task);
      else rest.push(task);
    }

    return [
      ...sortTimerTasks(timers),
      ...sortTasks(rest, sort, resolver)
    ];
  }

  function renderCollection(tasks, nav, resolver, allowGroups = true, timerFirst = false) {
    if (groupByFolder && allowGroups) {
      const tree = buildFolderTree(tasks, sort, resolver, nav);
      const searching = !!query.trim();
      const isCollapsed = id => !searching && collapsedFolders.has(id);

      function renderGroupHead({ id, path, name, count, average, depth = 0 }) {
        const collapsed = isCollapsed(id);
        const showAverage = average !== undefined && sort.key !== 'name';
        return `
          <div class="list-group-head" style="padding-left: ${depth * 16}px;">
            <button
              class="list-group-toggle ${collapsed ? 'is-collapsed' : ''}"
              type="button"
              data-collapse-id="${escapeHtml(id)}"
              aria-expanded="${collapsed ? 'false' : 'true'}"
              aria-label="${collapsed ? 'Развернуть' : 'Свернуть'} папку «${escapeHtml(name)}»"
              title="${collapsed ? 'Развернуть' : 'Свернуть'}"
            >
              ${ICONS.chevronDown}
            </button>
            <button class="list-group-header" type="button" data-path="${escapeHtml(JSON.stringify(path))}">
              ${ICONS.folder}
              <span class="list-group-name">${escapeHtml(name)}</span>
              ${showAverage ? `<span class="list-group-avg">ср. ${escapeHtml(formatAverage(average, sort.key))}</span>` : ''}
              <span class="list-group-count">${count}</span>
            </button>
          </div>
        `;
      }

      function renderFolder(node, depth = 0) {
        const collapsed = isCollapsed(node.id);
        return `
          <div class="list-group" data-depth="${depth}">
            ${renderGroupHead({
              id: node.id,
              path: node.path,
              name: node.name,
              count: node.allTasks.length,
              average: node.average,
              depth
            })}
            ${collapsed ? '' : `
              ${node.tasks.map(task => renderRow(task)).join('')}
              ${node.children.map(child => renderFolder(child, depth + 1)).join('')}
            `}
          </div>
        `;
      }

      const rootPath = nav.byId.get(nav.rootId)?.path || [];
      const rootCollapsed = isCollapsed(ROOT_GROUP_ID);
      const rootGroup = tree.rootTasks.length
        ? `
          <div class="list-group list-group-root-tasks">
            ${renderGroupHead({
              id: ROOT_GROUP_ID,
              path: rootPath,
              name: 'Без папки',
              count: tree.rootTasks.length
            })}
            ${rootCollapsed ? '' : tree.rootTasks.map(task => renderRow(task)).join('')}
          </div>
        `
        : '';

      return rootGroup + tree.folders.map(folder => renderFolder(folder)).join('');
    }

    const sorted = timerFirst ? sortWithTimerPriority(tasks, resolver) : sortTasks(tasks, sort, resolver);
    return sorted.map(task => renderRow(task)).join('');
  }

  function renderZone(title, count, content, isHidden = false) {
    return `
      <section class="list-zone ${isHidden ? 'is-hidden-zone' : ''}">
        <div class="list-zone-title">
          <span>${title}</span>
          <span class="list-zone-count">${count}</span>
        </div>
        ${content || '<div class="list-zone-empty">Нет задач</div>'}
      </section>
    `;
  }

  function renderItems() {
    const { nav, resolver, tasks } = collectTasks();
    const taskById = new Map(tasks.map(task => [task.id, task]));
    const activeTasks = tasks.filter(task => !task.hidden);
    const hiddenTasks = tasks.filter(task => task.hidden);
    const search = query.trim();

    countEl.textContent = onlyHidden
      ? `Скрытые: ${hiddenTasks.length}`
      : `Активные: ${activeTasks.length}${hiddenTasks.length ? ` · Скрытые: ${hiddenTasks.length}` : ''}`;

    if (onlyHidden) {
      if (!hiddenTasks.length) {
        itemsEl.innerHTML = `
          <div class="list-empty">
            ${search
              ? `Среди скрытых по запросу «${escapeHtml(search)}» ничего не найдено.`
              : 'Скрытых задач нет.'}
          </div>
        `;
        return;
      }

      itemsEl.innerHTML = renderZone(
        'Скрытые',
        hiddenTasks.length,
        renderCollection(hiddenTasks, nav, resolver, false, !search),
        true
      );
      bindRowActions(taskById, nav);
      fitListTitles();
      hydrateImages(itemsEl);
      return;
    }

    if (!tasks.length) {
      itemsEl.innerHTML = `
        <div class="list-empty">
          ${search
            ? `По запросу «${escapeHtml(search)}» ничего не найдено.`
            : 'Пока нет задач. Добавь первую через Навигацию.'}
        </div>
      `;
      return;
    }

    const timerTasks = search
      ? []
      : activeTasks.filter(task => getTimerForTask(task.id));
    const timerIds = new Set(timerTasks.map(task => task.id));
    const restActive = activeTasks.filter(task => !timerIds.has(task.id));

    const timerZone = timerTasks.length
      ? renderZone(
        'С таймером',
        timerTasks.length,
        sortTimerTasks(timerTasks).map(task => renderRow(task)).join('')
      )
      : '';

    const activeZone = restActive.length
      ? renderZone(
        'Активные',
        restActive.length,
        renderCollection(restActive, nav, resolver, true)
      )
      : '';

    const hiddenZone = hiddenTasks.length
      ? renderZone(
        'Скрытые',
        hiddenTasks.length,
        renderCollection(hiddenTasks, nav, resolver, false, !search),
        true
      )
      : '';

    itemsEl.innerHTML = timerZone + activeZone + hiddenZone;

    bindRowActions(taskById, nav);
    fitListTitles();
    hydrateImages(itemsEl);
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

  helpBtn.addEventListener('click', () => {
    import('./help-modal.js').then(module => module.openHelpModal('list'));
  });

  hiddenToggle.addEventListener('click', () => {
    onlyHidden = !onlyHidden;
    localStorage.setItem(ONLY_HIDDEN_STORAGE, String(onlyHidden));
    hiddenToggle.textContent = onlyHidden ? 'Все задачи' : 'Только скрытые';
    hiddenToggle.classList.toggle('is-active', onlyHidden);
    renderItems();
  });

  renderItems();

  const refreshTimerLabels = () => {
    let missingTimer = false;

    itemsEl.querySelectorAll('[data-timer-task]').forEach(label => {
      const timer = getTimerForTask(label.dataset.timerTask);
      if (!timer) {
        missingTimer = true;
        return;
      }

      label.classList.toggle('is-paused', !!timer.isPaused);
      label.innerHTML = `${ICONS.timer} ${formatTimerClock(getTimerElapsedMs(timer))}${timer.isPaused ? ' · пауза' : ''}`;
    });

    if (missingTimer) renderItems();
  };

  const timerId = window.setInterval(refreshTimerLabels, 1000);
  const cooldownId = window.setInterval(() => {
    const blocked = document.querySelector(
      '.completion-modal-overlay, .task-editor-screen, .task-view-screen, .ui-gallery, .priority-screen'
    );
    if (!blocked) renderItems();
  }, 60000);

  window.__listCleanup = () => {
    window.clearInterval(timerId);
    window.clearInterval(cooldownId);
  };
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
