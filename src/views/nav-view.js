import { buildNavIndex } from '../store.js';
import { getTasksTree, saveTasksTree } from '../data/tasks-store.js';
import { getMoods } from '../data/moods-store.js';
import { createPriorityResolver } from '../data/priority-resolver.js';
import { metricOpacity, metricTextShadow } from '../utils/metric-style.js';
import { getThemeFilter } from '../utils/theme-filter.js';
import { getTaskStatus, TASK_STATUS_LABELS } from '../logic/task-status.js';
import { getTaskRecoveryState } from '../data/recovery-store.js';
import { getCooldownState } from '../logic/cyclic-schedule.js';
import { getLastCompletionAt } from '../logic/recovery.js';
import { cooldownPercent, cooldownSweepDegrees, cooldownShadeBackground } from '../utils/cooldown-display.js';
import { getTimerForTask, getTimerElapsedMs, stopTimer } from '../data/timer-store.js';
import { completeSingleTask } from '../data/archive-store.js';
import { formatDigitalTimer } from '../utils/format-time.js';
import { isQuotaError } from '../utils/media-compaction.js';
import { imageAttrs, hydrateImages } from '../utils/image-src.js';
import { escapeHtml } from '../utils/escape-html.js';
import { getTaskCreatedAt } from '../logic/task-frequency.js';
import { ICONS } from '../utils/icons.js';
import { openAddTaskModal, openEditTaskModal, openDeleteTaskModal } from './task-modal.js';
import { openTaskView } from './task-view.js';
import { openHorizonForTask } from './task-horizon.js';

const navSortStyle = document.createElement('style');
navSortStyle.textContent = `
  .nav-item-ghost { opacity: 0.25; }
  .nav-item-chosen { outline: 2px solid var(--accent); outline-offset: 2px; cursor: grabbing; }
  .nav-item-drag {
    opacity: 0.95;
    z-index: 20;
    border-color: var(--accent);
    box-shadow: 0 8px 24px color-mix(in srgb, var(--bg-main) 70%, transparent);
  }
  .nav-item-drop-target { outline: 2px solid var(--accent); outline-offset: 2px; }
  .nav-item-target { border-color: var(--accent) !important; box-shadow: 0 0 0 2px var(--accent), 0 0 18px color-mix(in srgb, var(--accent) 24%, transparent) !important; }
  .nav-crumb-drop-target { color: var(--accent) !important; }

  .nav-drag-bar {
    position: fixed;
    left: 50%;
    bottom: 80px;
    transform: translateX(-50%);
    z-index: 200000;
    display: flex;
    align-items: stretch;
    gap: 8px;
    max-width: calc(100vw - 16px);
    padding: 8px;
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: 16px;
    box-shadow: var(--shadow);
    user-select: none;
  }
  .nav-drag-descend, .nav-drag-trash {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 14px;
    border-radius: 12px;
    background: var(--bg-panel);
    font-size: 13px;
    font-weight: 700;
    white-space: nowrap;
  }
  .nav-drag-descend {
    flex: 1;
    min-width: 0;
    max-width: 260px;
    overflow: hidden;
    text-overflow: ellipsis;
    border: 1px solid var(--accent);
    color: var(--accent);
  }
  .nav-drag-descend-disabled {
    opacity: 0.45;
    border-color: var(--border);
    color: var(--text-muted);
  }
  .nav-drag-trash {
    flex-shrink: 0;
    border: 1px solid var(--danger);
    color: var(--danger);
  }
  .nav-drag-trash svg { width: 18px; height: 18px; stroke: var(--danger); flex-shrink: 0; }
  .nav-drag-descend-active {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
    background: color-mix(in srgb, var(--accent) 18%, var(--bg-panel));
  }
  .nav-drag-trash-active {
    outline: 2px solid var(--danger);
    outline-offset: 2px;
    background: color-mix(in srgb, var(--danger) 20%, var(--bg-panel));
  }

  .nav-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
    gap: 16px;
    overflow-y: auto;
    align-content: start;
  }
  .nav-item {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-start;
    gap: 2px;
    height: 214px;
    overflow: hidden;
    cursor: pointer;
    padding: 6px 6px;
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: 16px;
    transition: transform 0.15s, border-color 0.15s;
    user-select: none;
    -webkit-touch-callout: none;
    -webkit-user-drag: none;
    touch-action: manipulation;
    box-sizing: border-box;
  }
  .nav-item > * {
    flex-shrink: 0;
  }
  .nav-item.is-folder {
    background: var(--bg-panel);
  }
  .nav-item.is-folder .nav-item-media-frame {
    background: var(--bg-card);
  }
  .nav-item-meta-slot {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 18px;
    flex: 0 0 18px;
    overflow: hidden;
  }
  .nav-item-meta-slot .nav-item-status {
    margin-top: 0;
    min-height: 0;
  }
  .nav-item-name {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 32px;
    flex: 0 0 32px;
    overflow: hidden;
  }
  .nav-item-name span {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    width: 100%;
    font-size: 13px;
    font-weight: 600;
    line-height: 1.2;
    text-align: center;
    color: var(--text-main);
    word-break: break-word;
  }
  .nav-item-media-frame {
    position: relative;
    width: 78px;
    height: 78px;
    flex: 0 0 auto;
    border-radius: 16px;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--bg-panel);
  }
  .nav-item-photo {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    pointer-events: none;
    -webkit-user-drag: none;
  }
  .nav-item-emoji {
    font-size: 40px;
    line-height: 1;
  }
  .nav-folder-photos {
    display: grid;
    width: 100%;
    height: 100%;
    gap: 2px;
    background: var(--bg-panel);
  }
  .nav-folder-photos img {
    width: 100%;
    height: 100%;
    min-width: 0;
    min-height: 0;
    object-fit: cover;
    display: block;
    pointer-events: none;
    -webkit-user-drag: none;
  }
  .nav-folder-fallback {
    color: var(--text-muted);
  }
  .nav-folder-fallback svg {
    width: 36px;
    height: 36px;
    stroke: currentColor;
    opacity: 0.75;
  }
  .nav-folder-count {
    position: absolute;
    top: 6px;
    right: 6px;
    z-index: 3;
    min-width: 18px;
    height: 18px;
    padding: 0 4px;
    border-radius: 9px;
    background: color-mix(in srgb, var(--bg-main) 74%, transparent);
    color: var(--text-main);
    font-size: 11px;
    font-weight: 800;
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
  }
  .nav-item-percent {
    max-width: 100%;
    color: var(--accent);
    font-size: 10.5px;
    font-weight: 800;
    line-height: 1.3;
    text-align: center;
    white-space: nowrap;
  }
  .nav-item-completions {
    position: absolute;
    top: 6px;
    right: 8px;
    z-index: 3;
    font-size: 11px;
    font-weight: 800;
    line-height: 1.2;
    letter-spacing: 0.3px;
    color: var(--text-secondary);
    font-variant-numeric: tabular-nums;
  }
  .nav-cooldown-shade {
    position: absolute;
    inset: 0;
    z-index: 1;
    pointer-events: none;
    transition: background 0.3s linear;
  }
  .nav-cooldown-hand {
    position: absolute;
    left: 50%;
    top: 0;
    bottom: 50%;
    width: 2px;
    margin-left: -1px;
    transform-origin: 50% 100%;
    background: color-mix(in srgb, var(--text-main) 35%, transparent);
    box-shadow: 0 0 6px 1px color-mix(in srgb, var(--bg-main) 95%, transparent);
    z-index: 2;
    pointer-events: none;
    will-change: transform;
  }
  .nav-cooldown-percent {
    position: absolute;
    inset: 0;
    z-index: 3;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--text-main);
    font-size: 11px;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    text-shadow: 0 1px 3px rgba(0, 0, 0, 0.8);
    pointer-events: none;
  }
  .nav-item-cooldown-label {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    max-width: 100%;
    padding: 1px 6px;
    border: 1px solid color-mix(in srgb, var(--accent) 28%, var(--border));
    border-radius: 999px;
    background: color-mix(in srgb, var(--accent) 8%, var(--bg-main));
    color: var(--accent);
    font-size: 10px;
    font-weight: 700;
    line-height: 1.35;
    white-space: nowrap;
    box-sizing: border-box;
  }
  .nav-task-timer {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    width: 100%;
    min-height: 14px;
    color: var(--accent);
    font-size: 10px;
    font-weight: 800;
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .nav-task-timer:empty {
    visibility: hidden;
  }
  .nav-task-timer svg {
    width: 12px;
    height: 12px;
    flex: 0 0 auto;
    stroke: currentColor;
  }
  .nav-task-timer.is-paused {
    color: var(--text-secondary);
  }
  .nav-item-actions {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 14px;
    height: 34px;
    flex: 0 0 34px;
  }
  .nav-card-footer {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 14px;
    flex: 0 0 14px;
    margin-top: auto;
    box-sizing: border-box;
  }
  .nav-task-since {
    color: var(--text-muted);
    font-size: 10px;
    font-weight: 600;
    line-height: 1.2;
    text-align: center;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .nav-card-marquee {
    overflow: hidden;
    white-space: nowrap;
    text-align: center;
    color: var(--text-muted);
    font-size: 10px;
    line-height: 1.25;
    mask-image: linear-gradient(to right, transparent 0, black 6px, black calc(100% - 6px), transparent 100%);
    -webkit-mask-image: linear-gradient(to right, transparent 0, black 6px, black calc(100% - 6px), transparent 100%);
  }
  .nav-card-marquee span {
    display: inline-block;
    min-width: 100%;
    white-space: nowrap;
  }
  .nav-card-marquee.is-running span {
    animation: navCardMarquee var(--nav-marquee-duration, 9s) linear infinite;
  }
  @keyframes navCardMarquee {
    0% { transform: translateX(100%); }
    100% { transform: translateX(-100%); }
  }
  .nav-action-btn {
    appearance: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    padding: 0;
    border: 2px solid var(--border);
    border-radius: 50%;
    background: var(--bg-panel);
    color: var(--text-main);
    cursor: pointer;
    transition: transform 0.15s, border-color 0.15s, background 0.15s;
    -webkit-tap-highlight-color: transparent;
  }
  .nav-action-btn svg {
    width: 19px;
    height: 19px;
    stroke: currentColor;
  }
  .nav-action-btn:active {
    transform: scale(0.94);
  }
  .nav-action-btn:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }
  .nav-action-timer.is-running {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--bg-main);
    animation: navActionTimerPulse 1.4s ease-out infinite;
  }
  .nav-action-timer.is-running svg {
    stroke: var(--bg-main);
  }
  .nav-action-timer.is-paused {
    border-color: var(--accent);
  }
  .nav-action-complete {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--bg-main);
  }
  .nav-action-complete svg {
    stroke: var(--bg-main);
  }
  @keyframes navActionTimerPulse {
    0%, 100% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--accent) 35%, transparent); }
    50% { box-shadow: 0 0 0 5px color-mix(in srgb, var(--accent) 0%, transparent); }
  }
`;
document.head.appendChild(navSortStyle);

function navTaskWord(count) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'задачи';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'задач';
  return 'задач';
}

function formatNavRemaining(ms) {
  const totalMinutes = Math.max(1, Math.ceil(Math.max(0, Number(ms) || 0) / 60000));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const parts = [];
  if (days > 0) parts.push(`${days}д`);
  if (hours > 0) parts.push(`${hours}ч`);
  if (minutes > 0) parts.push(`${minutes}м`);
  return `через ${parts.join(' ')}`;
}

function formatElapsedSince(timestamp, now) {
  const value = Number(timestamp);
  if (!Number.isFinite(value) || value <= 0) return '—';

  const totalMinutes = Math.floor(Math.max(0, now - value) / 60000);
  if (totalMinutes < 1) return 'только что';

  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const parts = [];
  if (days > 0) parts.push(`${days}д`);
  if (hours > 0) parts.push(`${hours}ч`);
  if (minutes > 0) parts.push(`${minutes}м`);
  return parts.join(' ') || 'только что';
}

/**
 * Состояние КД для карточки в Навигации.
 * Приоритет тот же, что в Тиндере: выбранный горизонт → восстановление → интервал.
 */
function getCooldownPresentation(task, now) {
  if (!task || !task.isLeaf) return null;

  const recovery = getTaskRecoveryState(task, now);

  if (recovery && recovery.source === 'deferral') {
    if (recovery.multiplier >= 1) return null;
    if (recovery.deferralMode === 'tasks') {
      return {
        ratio: recovery.multiplier,
        remainingMs: 0,
        label: `после ${recovery.remainingTasks} ${navTaskWord(recovery.remainingTasks)}`
      };
    }
    const remainingMs = Math.max(0, Number(recovery.remainingMs) || 0);
    return {
      ratio: recovery.multiplier,
      remainingMs,
      label: formatNavRemaining(remainingMs)
    };
  }

  if (recovery && recovery.source === 'recovery' && recovery.multiplier < 1) {
    const remainingMs = Math.max(0, Number(recovery.remainingMs) || 0);
    return {
      ratio: recovery.multiplier,
      remainingMs,
      label: formatNavRemaining(remainingMs)
    };
  }

  if (task.type === 'cyclic') {
    const cooldown = getCooldownState(task, now);
    if (cooldown.isCooling) {
      const remainingMs = Math.max(0, cooldown.remainingMs);
      return {
        ratio: cooldown.ratio,
        remainingMs,
        label: formatNavRemaining(remainingMs)
      };
    }
  }

  return null;
}

function isTaskCompleted(task, now) {
  if (!task || !task.isLeaf) return false;
  if (getLastCompletionAt(task) === null) return false;

  const recovery = getTaskRecoveryState(task, now);
  if (recovery && recovery.source === 'deferral') {
    return recovery.multiplier < 1;
  }
  if (recovery && recovery.multiplier < 1) return true;

  if (task.type === 'cyclic') {
    const cooldown = getCooldownState(task, now);
    if (cooldown.isCooling) return true;
  }
  return false;
}

let navDragBar = null;
let navCooldownTimer = null;
let navTimerChangeHandler = null;
let navPointerCleanup = null;

function clearNavCooldownTimer() {
  if (!navCooldownTimer) return;
  clearInterval(navCooldownTimer);
  navCooldownTimer = null;
}

function clearNavViewCleanup() {
  clearNavCooldownTimer();
  if (navTimerChangeHandler) {
    window.removeEventListener('bonsai-timer-change', navTimerChangeHandler);
    navTimerChangeHandler = null;
  }
  if (navPointerCleanup) {
    navPointerCleanup();
    navPointerCleanup = null;
  }
}

function hideNavDragBar() {
  if (navDragBar) {
    navDragBar.remove();
    navDragBar = null;
  }
}

function updateNavDragBar(folderName) {
  const zone = navDragBar?.querySelector('.nav-drag-descend');
  if (!zone) return;
  zone.classList.toggle('nav-drag-descend-disabled', !folderName);
  zone.textContent = folderName ? `↓ Спуститься в «${folderName}»` : '↓ Наведите на папку';
}

function showNavDragBar() {
  if (navDragBar) return;
  navDragBar = document.createElement('div');
  navDragBar.className = 'nav-drag-bar';
  navDragBar.innerHTML = `
    <div class="nav-drag-descend nav-drag-descend-disabled" data-zone="descend">↓ Наведите на папку</div>
    <div class="nav-drag-trash" data-zone="trash">${ICONS.trash}<span>Удалить</span></div>
  `;
  document.body.appendChild(navDragBar);
}

function getTaskEmoji(name) {
  const n = (name || '').toLowerCase();
  if (n.includes('посуд') || n.includes('тарел') || n.includes('чашк')) return '🍽️';
  if (n.includes('стол') || n.includes('крошк')) return '🧹';
  if (n.includes('шкаф') || n.includes('разобра')) return '🗄️';
  if (n.includes('холодильник') || n.includes('просроч')) return '🧊';
  if (n.includes('срач') || n.includes('диван')) return '🛋️';
  if (n.includes('подоконник')) return '🪟';
  if (n.includes('постель') || n.includes('кроват')) return '🛏️';
  if (n.includes('гитар')) return '🎸';
  if (n.includes('провод')) return '🔌';
  if (n.includes('пол') || n.includes('пылесос')) return '🧹';
  if (n.includes('белок') || n.includes('протеин') || n.includes('коктейл')) return '🥤';
  if (n.includes('рыб')) return '🐟';
  if (n.includes('яйц')) return '🥚';
  if (n.includes('куроч') || n.includes('куриц')) return '🍗';
  if (n.includes('вод') || n.includes('пить')) return '💧';
  if (n.includes('фрукт') || n.includes('овощ')) return '🍎';
  if (n.includes('силов') || n.includes('трен')) return '🏋️';
  if (n.includes('растяж') || n.includes('шпагат')) return '🧘';
  if (n.includes('кардио') || n.includes('пробеж') || n.includes('велик')) return '🏃';
  if (n.includes('гул') || n.includes('прогул')) return '🚶';
  if (n.includes('режим') || n.includes('спать')) return '😴';
  if (n.includes('альбом') || n.includes('запис')) return '🎵';
  if (n.includes('программ') || n.includes('произведен')) return '🎹';
  if (n.includes('этюд') || n.includes('пассаж')) return '🎼';
  if (n.includes('видео') || n.includes('видос')) return '🎬';
  if (n.includes('чай')) return '🍵';
  if (n.includes('винил') || n.includes('музык')) return '🎧';
  if (n.includes('игр') || n.includes('плойк')) return '🎮';
  if (n.includes('сериал') || n.includes('сери')) return '📺';
  if (n.includes('книг') || n.includes('читать')) return '📖';
  if (n.includes('отклад') || n.includes('деньг')) return '💰';
  if (n.includes('кредит') || n.includes('платеж')) return '💳';
  if (n.includes('друз') || n.includes('встрет')) return '👥';
  if (n.includes('мам') || n.includes('бабушк') || n.includes('позвон')) return '📞';
  if (n.includes('серег') || n.includes('доебат')) return '😜';
  return '📝';
}

export function renderNavView() {
  const main = document.getElementById('main-content');
  if (!main) return;

  let tasksTree = getTasksTree();
  let nav = buildNavIndex(tasksTree);
  let highlightId = null;

  // Точный переход из Списка: открываем папку задачи или саму папку.
  const navTargetPath = localStorage.getItem('bonsai-nav-target-path');
  if (navTargetPath) {
    try {
      const path = JSON.parse(navTargetPath);
      const target = Array.from(nav.byId.values()).find(node => (
        JSON.stringify(node.path) === JSON.stringify(path)
      ));
      if (target) {
        nav.currentId = target.isLeaf ? target.parentId : target.id;
        highlightId = target.id;
      }
    } catch (e) {
      console.warn('Ошибка парсинга пути из Списка');
    }
    localStorage.removeItem('bonsai-nav-target-path');
  } else {
    // Если пришли из Тиндера — заходим в нужную папку
    const savedPath = localStorage.getItem('bonsai-tinder-last-path');
    if (savedPath) {
      try {
        const path = JSON.parse(savedPath);
        // path — массив имён от корня до задачи. Нам нужна папка (предпоследний элемент)
        if (path.length >= 2) {
          const folderName = path[path.length - 2];
          // Ищем узел с таким именем (рекурсивно)
          function findNodeByName(nodeId, name) {
            const node = nav.byId.get(nodeId);
            if (!node) return null;
            if (node.name === name) return nodeId;
            for (const childId of node.childIds) {
              const found = findNodeByName(childId, name);
              if (found) return found;
            }
            return null;
          }
          const folderId = findNodeByName(nav.rootId, folderName);
          if (folderId) {
            nav.currentId = folderId;
          }
        }
      } catch (e) {
        console.warn('Ошибка парсинга пути из Тиндера');
      }
      // НЕ очищаем — пусть Тиндер использует его при возврате
    }
  }

  // Перечитывает дерево и перерисовывает папку (по пути или текущую)
  function reloadNav(pathOverride = null) {
    const currentPath = pathOverride
      || (nav.current ? JSON.stringify(nav.current.path) : null);
    tasksTree = getTasksTree();
    nav = buildNavIndex(tasksTree);
    if (currentPath) {
      const found = Array.from(nav.byId.values()).find(n => JSON.stringify(n.path) === currentPath);
      if (found) nav.currentId = found.id;
    }
    render();
  }

  // Состояние "показывать скрытые" (запоминаем в localStorage)

  // Активное настроение
  const moods = getMoods();
  const activeMoodId = localStorage.getItem('bonsai-active-mood') || 'default';
  const activeMood = moods.find(m => m.id === activeMoodId) || moods[0];
  const themeFilter = activeMood ? getThemeFilter(activeMood.theme) : 'none';

  // Скрытие задач по настроению удалено: метки ничего не убирают.
  function isVisible() {
    return true;
  }

  function isFullyHidden() {
    return false;
  }

  // Получаем картинку для узла: своя, или от первого ребёнка (рекурсивно)
  function getNodeImage(nodeId, depth = 0) {
    if (depth > 10) return ''; // защита от рекурсии
    const node = nav.byId.get(nodeId);
    if (!node) return '';
    // Если есть своя картинка (в исходных данных) — берём её
    // В nav.byId картинки нет, поэтому ищем в исходном дереве по имени
    // Для простоты: будем хранить image в задаче, но пока его нет
    // Пока возвращаем пустоту (заглушка)
    return '';
  }

  function render() {
    hideNavDragBar();
    clearNavViewCleanup();

    const node = nav.current;
    if (!node) return;
    const children = nav.children.filter(child => isVisible(child.id));
    const orderedChildren = children.slice().sort((a, b) => {
      if (a.isLeaf !== b.isLeaf) return a.isLeaf ? 1 : -1;
      if (!a.isLeaf) return 0;

      const aAt = getLastCompletionAt(a) || 0;
      const bAt = getLastCompletionAt(b) || 0;
      return aAt - bAt;
    });
    const priorityResolver = createPriorityResolver(nav, activeMoodId);
    const now = Date.now();
    let suppressClickUntil = 0;
    let lastTapHandledAt = 0;
    const breadcrumbs = nav.breadcrumbs;

    function getFolderSummary(folder) {
      const summary = { total: 0, completed: 0, photos: [], items: [] };

      function walk(folderNode) {
        for (const childId of folderNode.childIds || []) {
          const child = nav.byId.get(childId);
          if (!child) continue;
          summary.items.push(child.name);
          if (!child.isLeaf) {
            walk(child);
            continue;
          }
          summary.total += 1;
          if (isTaskCompleted(child, now)) summary.completed += 1;
          if (child.image && summary.photos.length < 4) {
            summary.photos.push(child.image);
          }
        }
      }

      walk(folder);
      summary.percent = summary.total > 0
        ? Math.round((summary.completed / summary.total) * 100)
        : 0;
      return summary;
    }

    function renderFolderPreview(summary) {
      if (!summary.photos.length) {
        return `<span class="nav-folder-fallback">${ICONS.folder}</span>`;
      }

      const count = summary.photos.length;
      const columns = count === 1 ? '1fr' : '1fr 1fr';
      const rows = count <= 2 ? '1fr' : '1fr 1fr';

      return `
        <div class="nav-folder-photos" style="grid-template-columns:${columns}; grid-template-rows:${rows};">
          ${summary.photos.map(ref => `<img ${imageAttrs(ref)} alt="" draggable="false" style="filter:${themeFilter};" />`).join('')}
        </div>
      `;
    }

    // Для крошек собираем id
    const breadcrumbIds = [];
    let cur = node;
    while (cur) {
      breadcrumbIds.unshift(cur.id);
      cur = cur.parentId ? nav.byId.get(cur.parentId) : null;
    }

    main.innerHTML = `
      <div class="nav-view" style="padding: 16px; color: var(--text-main); display: flex; flex-direction: column; height: 100%; box-sizing: border-box;">
        
        <div class="nav-header" style="display: flex; align-items: center; gap: 8px; margin-bottom: 16px; flex-shrink: 0;">
          ${nav.currentId !== nav.rootId ? `<button id="nav-back" class="back-btn" aria-label="Назад">${ICONS.back}</button>` : ''}
          <div class="nav-breadcrumbs" style="font-size: 14px; color: var(--text-secondary); flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
            ${breadcrumbIds.map((id, i) => {
              const isLast = i === breadcrumbIds.length - 1;
              const name = nav.byId.get(id).name;
              // Корень одинаковый и длинный: в крошках сокращаем до «Мои».
              const crumbName = id === nav.rootId && !isLast ? 'Мои' : name;
              return isLast
                ? `<span style="color: var(--text-main); font-weight: 600;">${name}</span>`
                : `<span class="nav-crumb" data-id="${id}" style="cursor: pointer; text-decoration: underline; text-decoration-style: dotted;">${crumbName}</span> <span style="opacity:0.5;">/</span> `;
            }).join('')}
          </div>
        </div>

        <div class="nav-grid">
          ${orderedChildren.map(child => {
            const isFolder = !child.isLeaf;
            const childCount = isFolder ? child.childIds.length : 0;
            const priority = priorityResolver.resolve(child.id);
            const recovery = isFolder ? null : getTaskRecoveryState(child, now);
            const status = isFolder ? null : getTaskStatus(child, {
              hidden: false,
              resting: !!(recovery && recovery.inRest),
              recovering: !!(recovery && recovery.multiplier < 1),
              ignoreCooldown: !!(recovery && recovery.source === 'deferral')
            });
            const statusLabel = status ? TASK_STATUS_LABELS[status] : '';
            const priorityOpacity = metricOpacity(priority);
            const priorityGlow = metricTextShadow(priority, 'var(--accent)');
            const cooldownInfo = isFolder ? null : getCooldownPresentation(child, now);
            const folderSummary = isFolder ? getFolderSummary(child) : null;
            const taskTimer = isFolder ? null : getTimerForTask(child.id);
            const timerIsRunning = !!(taskTimer && !taskTimer.isPaused);
            const timerIsPaused = !!(taskTimer && taskTimer.isPaused);
            const canUseTimer = !isFolder && (child.type === 'cyclic' || !!taskTimer);
            const timerButtonClass = timerIsRunning
              ? 'is-running'
              : (timerIsPaused ? 'is-paused' : '');
            const timerButtonIcon = timerIsRunning
              ? ICONS.pause
              : (timerIsPaused ? ICONS.play : ICONS.timer);
            const timerButtonTitle = !canUseTimer
              ? 'Таймер доступен для циклических задач'
              : (taskTimer
                ? (timerIsPaused ? 'Таймер на паузе' : 'Таймер идёт')
                : 'Таймер');
            const completeButtonTitle = child.type === 'cyclic'
              ? 'Выполнить'
              : 'Выполнить и отправить в архив';
            const completionsCount = !isFolder && Array.isArray(child.completionHistory)
              ? child.completionHistory.length
              : 0;
            const lastCompletedAt = isFolder ? null : getLastCompletionAt(child);
            const createdAt = isFolder ? null : getTaskCreatedAt(child);
            const sinceAt = lastCompletedAt ?? createdAt;
            const sinceText = isFolder ? '' : formatElapsedSince(sinceAt, now);
            const sinceTitle = lastCompletedAt
              ? 'С последнего выполнения'
              : 'С создания';
            const folderItemsText = isFolder
              ? (folderSummary.items.length ? folderSummary.items.join(' · ') : 'пусто')
              : '';

            const mediaContent = isFolder
              ? renderFolderPreview(folderSummary)
              : (child.image
                ? `<img ${imageAttrs(child.image)} class="nav-item-photo" alt="" draggable="false" style="filter:${themeFilter};" />`
                : `<span class="nav-item-emoji">${getTaskEmoji(child.name)}</span>`);

            const cooldownOverlay = cooldownInfo ? `
              <div class="nav-cooldown-shade" style="background:${cooldownShadeBackground(cooldownInfo.ratio)};"></div>
              <div class="nav-cooldown-hand" style="transform:rotate(${cooldownSweepDegrees(cooldownInfo.ratio)}deg);"></div>
              <div class="nav-cooldown-percent">${cooldownPercent(cooldownInfo.ratio)}%</div>
            ` : '';

            return `
              <div class="nav-item ${isFolder ? 'is-folder' : 'is-task'}" data-id="${child.id}" data-is-folder="${isFolder}" data-has-cooldown="${cooldownInfo ? 'true' : 'false'}">
                ${!isFolder ? `<div class="nav-item-priority" style="position: absolute; top: 6px; left: 8px; z-index: 3; font-size: 11px; font-weight: 800; letter-spacing: 0.3px; color: var(--accent); opacity: ${priorityOpacity}; text-shadow: ${priorityGlow};">${priority.toFixed(1)}</div>` : ''}
                ${!isFolder ? `<div class="nav-item-completions" title="Выполнений: ${completionsCount}">${completionsCount}</div>` : ''}
                ${isFolder ? `<div class="nav-folder-count" title="Вложенных элементов: ${childCount}">${childCount}</div>` : ''}
                <div class="nav-item-media-frame">
                  ${mediaContent}
                  ${cooldownOverlay}
                </div>
                <div class="nav-item-meta-slot">
                  ${isFolder ? `
                    <div class="nav-item-percent" title="Выполнено ${folderSummary.completed} из ${folderSummary.total}">${folderSummary.percent}% выполнено</div>
                  ` : cooldownInfo ? `
                    <div class="nav-item-cooldown-label" data-nav-cooldown-label="${child.id}">${cooldownInfo.label}</div>
                  ` : (status ? `
                    <div class="nav-item-status"><span class="task-status is-${status}">${statusLabel}</span></div>
                  ` : '')}
                </div>
                <div class="nav-item-name"><span>${child.name}</span></div>
                ${!isFolder ? `<div class="nav-task-timer ${timerIsRunning ? 'is-running' : (timerIsPaused ? 'is-paused' : '')}"${taskTimer ? ` data-timer-task="${child.id}"` : ''}>${taskTimer ? `${ICONS.timer}<span>${formatDigitalTimer(getTimerElapsedMs(taskTimer))}${timerIsPaused ? ' · пауза' : ''}</span>` : ''}</div>` : ''}
                ${!isFolder ? `
                  <div class="nav-item-actions">
                    <button class="nav-action-btn nav-action-timer ${timerButtonClass}" type="button" data-nav-action="timer" data-id="${child.id}" title="${timerButtonTitle}" aria-label="${timerButtonTitle}" ${canUseTimer ? '' : 'disabled'}>${timerButtonIcon}</button>
                    <button class="nav-action-btn nav-action-complete" type="button" data-nav-action="complete" data-id="${child.id}" title="${completeButtonTitle}" aria-label="${completeButtonTitle}">${ICONS.check}</button>
                  </div>
                  <div class="nav-card-footer nav-task-since" title="${sinceTitle}: ${escapeHtml(sinceText)}">${escapeHtml(sinceText)}</div>
                ` : `
                  <div class="nav-card-footer nav-card-marquee" data-nav-marquee title="${escapeHtml(folderItemsText)}">
                    <span>${escapeHtml(folderItemsText)}</span>
                  </div>
                `}
              </div>
            `;
          }).join('')}
          
          <!-- Карточка "Добавить" (как в настроениях) -->
          <div id="nav-add-card" style="display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; height: 214px; cursor: pointer; padding: 12px; background: var(--bg-card); border: 2px dashed var(--border); border-radius: 16px; transition: transform 0.15s, border-color 0.15s; box-sizing: border-box;">
            <div style="font-size: 40px; line-height: 1; color: var(--text-muted);">+</div>
            <div style="font-size: 13px; font-weight: 600; text-align: center; color: var(--text-secondary);">Добавить</div>
          </div>
        </div>
        ${children.length === 0 ? `<div style="text-align: center; color: var(--text-secondary); padding: 40px 0;">Пусто. Нажми «Добавить» чтобы создать задачу.</div>` : ''}
      </div>
    `;

    hydrateImages(main);

    function setupNavMarquees() {
      main.querySelectorAll('[data-nav-marquee]').forEach(box => {
        const span = box.firstElementChild;
        if (!span) return;
        const overflow = span.scrollWidth > box.clientWidth + 2;
        box.classList.toggle('is-running', overflow);
        if (overflow) {
          const length = Math.max(1, span.textContent.length);
          box.style.setProperty('--nav-marquee-duration', `${Math.min(30, Math.max(7, length * 0.32))}s`);
        }
      });
    }
    setupNavMarquees();

    if (highlightId) {
      const targetItem = main.querySelector(`.nav-item[data-id="${highlightId}"]`);
      if (targetItem) {
        targetItem.classList.add('nav-item-target');
        if (typeof targetItem.scrollIntoView === 'function') {
          targetItem.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
      }
      highlightId = null;
    }

    const activateNavItem = (item) => {
      if (!item || !item.isConnected) return;
      const id = item.dataset.id;
      const isFolder = item.dataset.isFolder === 'true';
      if (isFolder) {
        nav.currentId = id;
        render();
      } else {
        const task = nav.byId.get(id);
        if (task) openTaskView(task, () => reloadNav());
      }
    };

    // Кнопки таймера и выполнения на карточках задач
    main.querySelectorAll('[data-nav-action]').forEach(button => {
      const stop = (event) => event.stopPropagation();
      button.addEventListener('touchstart', stop);
      button.addEventListener('mousedown', stop);
      button.addEventListener('click', async (event) => {
        event.stopPropagation();
        const task = nav.byId.get(button.dataset.id);
        if (!task) return;

        if (button.dataset.navAction === 'timer') {
          if (!(task.type === 'cyclic' || getTimerForTask(task.id))) return;
          import('./timer-modal.js').then(({ openTimerModal }) => {
            openTimerModal(task, activeMoodId);
          });
          return;
        }

        if (button.dataset.navAction === 'complete') {
          if (task.type === 'cyclic') {
            import('./completion-modal.js').then(({ openCompletionModal }) => {
              openCompletionModal(task, activeMoodId, () => {
                reloadNav();
                openHorizonForTask(task.id, {
                  reason: 'completed',
                  onSaved: () => reloadNav()
                });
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
            reloadNav();
          } catch (err) {
            console.error('Не удалось выполнить задачу из навигации', err);
            window.alert(isQuotaError(err)
              ? 'Не хватает места для сохранения. Уменьши или удали фото.'
              : 'Не удалось выполнить задачу. Попробуй ещё раз.');
          }
        }
      });
    });

    // Хлебные крошки: клик — переход
    main.querySelectorAll('.nav-crumb').forEach(crumb => {
      crumb.addEventListener('click', () => {
        if (Date.now() < suppressClickUntil) return;
        nav.currentId = crumb.dataset.id;
        render();
      });
    });

    // Назад
    main.querySelector('#nav-back')?.addEventListener('click', () => {
      if (node.parentId) {
        nav.currentId = node.parentId;
        render();
      }
    });

    // Карточка "Добавить"
    main.querySelector('#nav-add-card')?.addEventListener('click', () => {
      if (Date.now() < suppressClickUntil) return;
      openAddTaskModal(node.name, () => reloadNav());
    });

    // Драг-энд-дроп и тапы: собственные pointer-жесты без Sortable,
    // чтобы клик по карточке никогда не перехватывался библиотекой.
    const grid = main.querySelector('.nav-grid');
    if (grid) {
      const TAP_SLOP = 10;
      const DRAG_HOLD_MS = 90;
      let draggedId = null;
      let hoverFolderId = null;
      let dropFolderEl = null;
      let dropCrumbEl = null;
      let dropDescendEl = null;
      let dropTrashEl = null;
      let gesture = null;

      function pointFromEvent(e) {
        const t = e?.changedTouches?.[0] || e?.touches?.[0] || e;
        return typeof t?.clientX === 'number' ? { x: t.clientX, y: t.clientY } : null;
      }

      function resolveTargets(point) {
        const result = { folderEl: null, crumbEl: null, descendEl: null, trashEl: null };
        if (!point || typeof document.elementsFromPoint !== 'function') return result;

        const els = document.elementsFromPoint(point.x, point.y);
        const overBar = navDragBar
          && els.some(el => el === navDragBar || navDragBar.contains(el));

        if (overBar) {
          result.descendEl = els.find(el => el.classList?.contains('nav-drag-descend')) || null;
          result.trashEl = els.find(el => el.classList?.contains('nav-drag-trash')) || null;
        }

        // Папку ищем и под плашкой перетаскивания: иначе карточку в нижнем ряду
        // нельзя навести — плашка перекрывает её.
        for (const el of els) {
          if (navDragBar && (el === navDragBar || navDragBar.contains(el))) continue;
          if (!result.crumbEl && el.classList?.contains('nav-crumb')) {
            result.crumbEl = el;
          }
          if (!result.folderEl) {
            const item = el.closest?.('.nav-item');
            if (item && item.dataset.isFolder === 'true' && item.dataset.id !== draggedId) {
              result.folderEl = item;
            }
          }
        }
        return result;
      }

      function updateTargets(point) {
        const targets = resolveTargets(point);

        if (dropFolderEl !== targets.folderEl) {
          if (dropFolderEl) dropFolderEl.classList.remove('nav-item-drop-target');
          dropFolderEl = targets.folderEl;
          if (dropFolderEl) dropFolderEl.classList.add('nav-item-drop-target');
        }

        if (dropCrumbEl !== targets.crumbEl) {
          if (dropCrumbEl) dropCrumbEl.classList.remove('nav-crumb-drop-target');
          dropCrumbEl = targets.crumbEl;
          if (dropCrumbEl) dropCrumbEl.classList.add('nav-crumb-drop-target');
        }

        if (dropDescendEl !== targets.descendEl) {
          if (dropDescendEl) dropDescendEl.classList.remove('nav-drag-descend-active');
          dropDescendEl = targets.descendEl;
        }
        if (dropDescendEl) {
          dropDescendEl.classList.toggle('nav-drag-descend-active', !!hoverFolderId);
        }

        if (dropTrashEl !== targets.trashEl) {
          if (dropTrashEl) dropTrashEl.classList.remove('nav-drag-trash-active');
          dropTrashEl = targets.trashEl;
          if (dropTrashEl) dropTrashEl.classList.add('nav-drag-trash-active');
        }

        // Запоминаем последнюю наведённую папку — её имя показываем в зоне «Спуститься»
        if (targets.folderEl) {
          const folder = nav.byId.get(targets.folderEl.dataset.id);
          if (folder) {
            hoverFolderId = folder.id;
            updateNavDragBar(folder.name);
          }
        }
      }

      function clearTargets() {
        if (dropFolderEl) dropFolderEl.classList.remove('nav-item-drop-target');
        if (dropCrumbEl) dropCrumbEl.classList.remove('nav-crumb-drop-target');
        if (dropDescendEl) dropDescendEl.classList.remove('nav-drag-descend-active');
        if (dropTrashEl) dropTrashEl.classList.remove('nav-drag-trash-active');
        dropFolderEl = dropCrumbEl = dropDescendEl = dropTrashEl = null;
      }

      function clearDragVisuals(item) {
        if (item) {
          item.classList.remove('nav-item-drag');
          item.style.transform = '';
          item.style.transition = '';
        }
        clearTargets();
        hideNavDragBar();
        draggedId = null;
        hoverFolderId = null;
      }

      function startDrag() {
        if (!gesture || gesture.dragActive) return;
        gesture.dragActive = true;
        draggedId = gesture.item.dataset.id;
        gesture.item.classList.add('nav-item-drag');
        clearTargets();
        hoverFolderId = null;
        showNavDragBar();
        updateNavDragBar(null);
      }

      function moveIntoFolder(sourceId, targetId, openFolder = false) {
        if (!sourceId || !targetId || sourceId === targetId) return false;

        const dragged = nav.byId.get(sourceId);
        const target = nav.byId.get(targetId);
        if (!dragged || !target) return false;
        if (!target.ref || !Array.isArray(target.ref.children)) return false;
        if (dragged.parentId === targetId) return false; // уже в этой папке

        // Папку нельзя положить в саму себя или в своего потомка
        let ancestorId = target.parentId;
        while (ancestorId) {
          if (ancestorId === sourceId) return false;
          ancestorId = nav.byId.get(ancestorId)?.parentId;
        }

        const parentNode = node.ref;
        if (!parentNode || !Array.isArray(parentNode.children)) return false;
        const index = parentNode.children.indexOf(dragged.ref);
        if (index === -1) return false;

        const targetPath = JSON.stringify(target.path);
        parentNode.children.splice(index, 1);
        target.ref.children.push(dragged.ref);

        saveTasksTree(tasksTree);
        setTimeout(() => reloadNav(openFolder ? targetPath : null), 0);
        return true;
      }

      function handleDrop(sourceId, targets, descendTargetId) {
        if (!sourceId) return;

        // Корзина: удаление с подтверждением
        if (targets?.trashEl) {
          const task = nav.byId.get(sourceId);
          if (task) openDeleteTaskModal(task, () => reloadNav());
          return;
        }

        // «Спуститься»: перенос внутрь папки + открытие этой папки
        if (targets?.descendEl && descendTargetId) {
          moveIntoFolder(sourceId, descendTargetId, true);
          return;
        }

        // Хлебная крошка: перенос в папку-предка
        if (targets?.crumbEl?.dataset.id) {
          moveIntoFolder(sourceId, targets.crumbEl.dataset.id);
          return;
        }

        // Обычный перенос в папку без открытия
        if (targets?.folderEl?.dataset.id) {
          moveIntoFolder(sourceId, targets.folderEl.dataset.id);
        }
      }

      const cancelGestureTimer = (g) => {
        if (!g || !g.timer) return;
        clearTimeout(g.timer);
        g.timer = null;
      };

      const findNavItemAt = (event) => {
        const direct = event.target?.closest?.('.nav-item');
        if (direct && main.contains(direct)) return direct;

        const target = event.target;
        const passiveTarget = !target
          || target === document.body
          || target === document.documentElement
          || target === main
          || target.classList?.contains('nav-grid')
          || target.classList?.contains('nav-view');
        if (!passiveTarget) return null;

        for (const candidate of main.querySelectorAll('.nav-item')) {
          const rect = candidate.getBoundingClientRect();
          if (
            event.clientX >= rect.left
            && event.clientX <= rect.right
            && event.clientY >= rect.top
            && event.clientY <= rect.bottom
          ) {
            return candidate;
          }
        }
        return null;
      };

      const handleNavClickCapture = (event) => {
        if (Date.now() < suppressClickUntil) return;
        if (Date.now() - lastTapHandledAt < 500) return;
        if (event.target?.closest?.('[data-nav-action]')) return;
        const item = findNavItemAt(event);
        if (!item) return;
        lastTapHandledAt = Date.now();
        activateNavItem(item);
      };

      const handlePointerDown = (event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if (event.target?.closest?.('[data-nav-action]')) return;
        const item = findNavItemAt(event);
        if (!item || !main.contains(item)) return;

        if (gesture) {
          cancelGestureTimer(gesture);
          clearDragVisuals(gesture.item);
          gesture = null;
        }

        const g = {
          pointerId: event.pointerId,
          pointerType: event.pointerType || 'mouse',
          item,
          x0: event.clientX,
          y0: event.clientY,
          x: event.clientX,
          y: event.clientY,
          dragActive: false,
          cancelled: false,
          timer: null
        };
        gesture = g;

        try {
          item.setPointerCapture?.(event.pointerId);
        } catch (err) {}

        if (g.pointerType !== 'mouse') {
          g.timer = window.setTimeout(() => {
            if (gesture !== g || g.cancelled) return;
            g.timer = null;
            startDrag();
          }, DRAG_HOLD_MS);
        }
      };

      const handlePointerMove = (event) => {
        if (!gesture || event.pointerId !== gesture.pointerId) return;
        const point = { x: event.clientX, y: event.clientY };
        gesture.x = point.x;
        gesture.y = point.y;
        const distance = Math.hypot(point.x - gesture.x0, point.y - gesture.y0);

        if (!gesture.dragActive) {
          if (gesture.pointerType === 'mouse') {
            if (distance > 5) startDrag();
          } else if (distance > TAP_SLOP) {
            // До начала long-press движение — это скролл, а не drag.
            gesture.cancelled = true;
            cancelGestureTimer(gesture);
            return;
          }
        }

        if (gesture.dragActive) {
          if (event.cancelable) event.preventDefault();
          gesture.item.style.transform = `translate(${gesture.x - gesture.x0}px, ${gesture.y - gesture.y0}px)`;
          updateTargets(point);
        }
      };

      const handlePointerUp = (event) => {
        if (!gesture || event.pointerId !== gesture.pointerId) return;
        const g = gesture;
        cancelGestureTimer(g);
        gesture = null;

        const point = { x: event.clientX, y: event.clientY };
        const distance = Math.hypot(point.x - g.x0, point.y - g.y0);

        if (g.cancelled) {
          clearDragVisuals(g.item);
          return;
        }

        if (g.dragActive && distance > TAP_SLOP) {
          updateTargets(point);
          const targets = resolveTargets(point);
          const sourceId = draggedId;
          const descendTargetId = hoverFolderId;
          clearDragVisuals(g.item);
          suppressClickUntil = Date.now() + 350;
          lastTapHandledAt = Date.now();
          handleDrop(sourceId, targets, descendTargetId);
          return;
        }

        clearDragVisuals(g.item);
        if (distance <= TAP_SLOP) {
          lastTapHandledAt = Date.now();
          activateNavItem(g.item);
        }
      };

      const handlePointerCancel = (event) => {
        if (!gesture || event.pointerId !== gesture.pointerId) return;
        const g = gesture;
        cancelGestureTimer(g);
        gesture = null;
        clearDragVisuals(g.item);
      };

      const handleTouchMove = (event) => {
        if (gesture && gesture.dragActive && event.cancelable) {
          event.preventDefault();
        }
      };

      window.addEventListener('pointerdown', handlePointerDown, true);
      window.addEventListener('pointermove', handlePointerMove, { capture: true, passive: false });
      window.addEventListener('pointerup', handlePointerUp, true);
      window.addEventListener('pointercancel', handlePointerCancel, true);
      window.addEventListener('touchmove', handleTouchMove, { capture: true, passive: false });
      window.addEventListener('click', handleNavClickCapture, true);

      navPointerCleanup = () => {
        if (gesture) {
          cancelGestureTimer(gesture);
          clearDragVisuals(gesture.item);
          gesture = null;
        }
        window.removeEventListener('pointerdown', handlePointerDown, true);
        window.removeEventListener('pointermove', handlePointerMove, true);
        window.removeEventListener('pointerup', handlePointerUp, true);
        window.removeEventListener('pointercancel', handlePointerCancel, true);
        window.removeEventListener('touchmove', handleTouchMove, true);
        window.removeEventListener('click', handleNavClickCapture, true);
      };
    }

    window.__navCleanup = clearNavViewCleanup;

    const timerChangeHandler = () => {
      window.setTimeout(() => {
        if (navTimerChangeHandler !== timerChangeHandler) return;
        render();
      }, 0);
    };
    navTimerChangeHandler = timerChangeHandler;
    window.addEventListener('bonsai-timer-change', timerChangeHandler);

    if (children.length) {
      let tickCount = 0;

      const updateTimerLabels = () => {
        main.querySelectorAll('[data-timer-task]').forEach(label => {
          const timer = getTimerForTask(label.dataset.timerTask);
          if (!timer) return;
          label.classList.toggle('is-paused', !!timer.isPaused);
          label.innerHTML = `${ICONS.timer}<span>${formatDigitalTimer(getTimerElapsedMs(timer))}${timer.isPaused ? ' · пауза' : ''}</span>`;
        });
      };

      const updateCooldowns = () => {
        const currentNow = Date.now();
        let needsRender = false;

        main.querySelectorAll('.nav-item[data-is-folder="false"]').forEach(item => {
          const task = nav.byId.get(item.dataset.id);
          if (!task) return;

          const info = getCooldownPresentation(task, currentNow);
          const hadCooldown = item.dataset.hasCooldown === 'true';
          if (Boolean(info) !== hadCooldown) {
            needsRender = true;
            return;
          }
          if (!info) return;

          const shade = item.querySelector('.nav-cooldown-shade');
          if (shade) shade.style.background = cooldownShadeBackground(info.ratio);
          const hand = item.querySelector('.nav-cooldown-hand');
          if (hand) hand.style.transform = `rotate(${cooldownSweepDegrees(info.ratio)}deg)`;
          const percent = item.querySelector('.nav-cooldown-percent');
          if (percent) percent.textContent = `${cooldownPercent(info.ratio)}%`;
          const label = item.querySelector('[data-nav-cooldown-label]');
          if (label) label.textContent = info.label;
        });

        if (needsRender) render();
      };

      navCooldownTimer = setInterval(() => {
        tickCount += 1;
        updateTimerLabels();
        if (tickCount % 30 === 0) updateCooldowns();
      }, 1000);
      updateTimerLabels();
    }
  }

  render();
}
