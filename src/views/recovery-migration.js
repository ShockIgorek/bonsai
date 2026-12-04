import { getTasksTree } from '../data/tasks-store.js';
import { saveTasksTreeWithRecovery } from '../utils/media-compaction.js';
import {
  clearRecoveryMigrationDraft,
  getRecoveryMigrationDraft,
  markRecoveryMigrationDone,
  saveRecoveryMigrationDraft
} from '../data/recovery-store.js';
import { getLastCompletionAt } from '../logic/recovery.js';
import { formatInterval, formatShortDateTime } from '../utils/format-time.js';
import { durationToMinutes, splitDuration } from '../logic/time-units.js';
import { imageAttrs, hydrateImages } from '../utils/image-src.js';
import { ICONS } from '../utils/icons.js';

const DEFAULT_RECOVERY = 24 * 60;

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function collectScheduleTasks(tree) {
  const result = [];

  function walk(node, path = []) {
    if (!node || typeof node !== 'object') return;
    const nextPath = [...path, node.name];
    const isLeaf = !node.children || node.children.length === 0;

    if (isLeaf && node.interval && !node.recoveryMinutes) {
      result.push({
        id: String(node.id),
        name: node.name,
        desc: node.desc || '',
        image: node.image || '',
        path: nextPath.slice(0, -1).join(' / '),
        interval: node.interval || null,
        lastCompletedAt: getLastCompletionAt(node)
      });
    }

    if (Array.isArray(node.children)) {
      for (const child of node.children) walk(child, nextPath);
    }
  }

  walk(tree);
  return result;
}

const splitMinutes = splitDuration;
const toMinutes = durationToMinutes;

function oldScheduleText(task) {
  if (task.interval) {
    return `Интервал: ${formatInterval(task.interval.totalMinutes)}`;
  }
  return 'Расписание не задано';
}

function applyValues(tree, values) {
  let changed = 0;

  function walk(node) {
    if (!node || typeof node !== 'object') return;
    const value = values[String(node.id)];
    if (value) {
      node.minRestMinutes = 1;
      node.recoveryMinutes = Math.max(1, Math.round(Number(value.recoveryMinutes) || DEFAULT_RECOVERY));
      node.refreshOnNextDay = false;
      node.recoveryMigratedAt = Date.now();
      changed += 1;
    }
    if (Array.isArray(node.children)) node.children.forEach(walk);
  }

  walk(tree);
  return changed;
}

export function openRecoveryMigration(onDone) {
  const tasks = collectScheduleTasks(getTasksTree());
  const screen = document.createElement('div');
  screen.className = 'priority-screen';
  document.getElementById('app').appendChild(screen);

  if (!tasks.length) {
    markRecoveryMigrationDone({ tasks: 0 });
    screen.innerHTML = `
      <div class="screen-header">
        <button class="back-btn" type="button" data-action="close" aria-label="Назад">${ICONS.back}</button>
        <h1 class="screen-header-title">Переезд на минимальный отдых</h1>
        <span class="screen-header-side"></span>
      </div>
      <div class="priority-empty">
        Нет задач со старым интервалом.<br>
        Переезд уже не нужен.
      </div>
    `;
    screen.querySelector('[data-action="close"]').addEventListener('click', () => screen.remove());
    return;
  }

  const draft = getRecoveryMigrationDraft();
  const values = draft && draft.values && typeof draft.values === 'object'
    ? { ...draft.values }
    : {};
  let index = Math.min(
    tasks.length - 1,
    Math.max(0, Number(draft && draft.index) || 0)
  );

  for (const task of tasks) {
    if (values[task.id]) continue;
    values[task.id] = {
      minRestMinutes: 1,
      recoveryMinutes: DEFAULT_RECOVERY,
      refreshOnNextDay: false
    };
  }

  function persistDraft() {
    saveRecoveryMigrationDraft({ index, values });
  }

  function currentValues() {
    const task = tasks[index];
    return values[task.id];
  }

  function render() {
    const task = tasks[index];
    const current = currentValues();
    const recoveryParts = splitMinutes(current.recoveryMinutes);
    const lastText = task.lastCompletedAt
      ? formatShortDateTime(task.lastCompletedAt)
      : 'ещё не выполнялась';

    screen.innerHTML = `
      <div class="screen-header">
        <button class="back-btn" type="button" data-action="close" aria-label="Выйти">${ICONS.back}</button>
        <h1 class="screen-header-title">Переезд · ${index + 1}/${tasks.length}</h1>
        <span class="screen-header-side"></span>
      </div>

      <div class="priority-progress">
        <div class="priority-progress-track">
          <div class="priority-progress-fill" style="width:${Math.round(((index + 1) / tasks.length) * 100)}%;"></div>
        </div>
        <div class="priority-progress-text">
          Ничего не применяется, пока не дойдёшь до конца. Можно выйти и продолжить позже.
        </div>
      </div>

      <div style="flex:1; overflow-y:auto; padding:16px; display:flex; flex-direction:column; gap:12px; box-sizing:border-box;">
        <div style="display:flex; gap:12px; align-items:flex-start; padding:12px; border:1px solid var(--border); border-radius:14px; background:var(--bg-panel);">
          <div style="flex:0 0 84px; width:84px; height:84px; border-radius:12px; overflow:hidden; background:var(--bg-main); display:flex; align-items:center; justify-content:center;">
            ${task.image
              ? `<img ${imageAttrs(task.image)} alt="" style="width:100%;height:100%;object-fit:cover;" />`
              : '<span style="font-size:11px;color:var(--text-muted);">без фото</span>'}
          </div>
          <div style="min-width:0; flex:1;">
            <div style="font-size:18px; font-weight:800; line-height:1.2; color:var(--text-main); overflow-wrap:anywhere;">${escapeHtml(task.name)}</div>
            ${task.path ? `<div style="margin-top:2px; font-size:11px; color:var(--text-muted);">${escapeHtml(task.path)}</div>` : ''}
            ${task.desc ? `<div style="margin-top:5px; font-size:12px; line-height:1.35; color:var(--text-secondary);">${escapeHtml(task.desc)}</div>` : ''}
            <div style="margin-top:6px; font-size:11px; color:var(--text-muted);">Последнее выполнение: ${escapeHtml(lastText)}</div>
         </div>
        </div>

        <div style="padding:10px 12px; border:1px dashed var(--border); border-radius:12px; font-size:12px; line-height:1.4; color:var(--text-secondary);">
          Было: ${escapeHtml(oldScheduleText(task))}
        </div>

        <label class="input-label">Примерное восстановление</label>
        <div style="display:flex; gap:8px;">
          <input class="input-field" id="recovery-soft-value" type="number" min="1" step="0.1" value="${recoveryParts.value}" style="flex:1;" />
          <select class="input-field" id="recovery-soft-unit" style="width:130px;">
            <option value="minutes" ${recoveryParts.unit === 'minutes' ? 'selected' : ''}>минут</option>
            <option value="hours" ${recoveryParts.unit === 'hours' ? 'selected' : ''}>часов</option>
            <option value="days" ${recoveryParts.unit === 'days' ? 'selected' : ''}>дней</option>
            <option value="months" ${recoveryParts.unit === 'months' ? 'selected' : ''}>месяцев</option>
          </select>
        </div>
        <div style="font-size:11px; line-height:1.4; color:var(--text-muted);">
          Задача останется в колоде, уйдёт в конец и плавно поднимется до обычного веса.
        </div>

        <div style="display:flex; gap:10px; margin-top:auto;">
          <button class="btn-save" type="button" data-action="prev" style="flex:1; background:var(--bg-panel); color:var(--text-main); border:1px solid var(--border);" ${index === 0 ? 'disabled' : ''}>Назад</button>
          <button class="btn-save" type="button" data-action="next" style="flex:1;">
            ${index === tasks.length - 1 ? 'Завершить переезд' : 'Дальше'}
          </button>
        </div>
      </div>
    `;

    hydrateImages(screen);
    bind();
  }

  function readCurrent() {
    const task = tasks[index];
    const softValue = screen.querySelector('#recovery-soft-value').value;
    const softUnit = screen.querySelector('#recovery-soft-unit').value;
    const recoveryMinutes = toMinutes(softValue, softUnit);

    if (recoveryMinutes < 1) {
      alert('Восстановление должно быть хотя бы 1 минута.');
      return false;
    }

    values[task.id] = {
      minRestMinutes: 1,
      recoveryMinutes,
      refreshOnNextDay: false
    };
    return true;
  }

  function bind() {
    screen.querySelector('[data-action="close"]')?.addEventListener('click', () => {
      persistDraft();
      screen.remove();
    });

    screen.querySelector('[data-action="prev"]')?.addEventListener('click', () => {
      if (!readCurrent()) return;
      index = Math.max(0, index - 1);
      persistDraft();
      render();
    });

    screen.querySelector('[data-action="next"]')?.addEventListener('click', async () => {
      if (!readCurrent()) return;
      persistDraft();

      if (index < tasks.length - 1) {
        index += 1;
        persistDraft();
        render();
        return;
      }

      if (!confirm('Применить новые значения ко всем задачам? Старые поля останутся для отката.')) {
        return;
      }

      try {
        const tree = getTasksTree();
        applyValues(tree, values);
        await saveTasksTreeWithRecovery(tree);
        markRecoveryMigrationDone({ tasks: tasks.length });
        clearRecoveryMigrationDraft();
        screen.remove();
        if (typeof onDone === 'function') onDone();
      } catch (err) {
        console.error('Не удалось применить переезд', err);
        alert('Не удалось сохранить переезд. Попробуй ещё раз.');
      }
    });
  }

  render();
}
