import { getTasksTree } from '../data/tasks-store.js';
import { saveTasksTreeWithRecovery } from '../utils/media-compaction.js';
import {
  clearRecoveryMigrationDraft,
  getRecoveryMigrationDraft,
  markRecoveryMigrationDone,
  saveRecoveryMigrationDraft
} from '../data/recovery-store.js';
import { getLastCompletionAt } from '../logic/recovery.js';
import { getQuotaSummary } from '../logic/task-schedule.js';
import { formatInterval, formatShortDateTime } from '../utils/format-time.js';
import { imageAttrs, hydrateImages } from '../utils/image-src.js';

const DEFAULT_MIN_REST = 24 * 60;
const DEFAULT_RECOVERY = 48 * 60;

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

    if (isLeaf && (node.interval || node.quota) && !node.minRestMinutes) {
      result.push({
        id: String(node.id),
        name: node.name,
        desc: node.desc || '',
        image: node.image || '',
        path: nextPath.slice(0, -1).join(' / '),
        interval: node.interval || null,
        quota: node.quota || null,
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

function splitMinutes(minutes) {
  const value = Math.max(1, Math.round(Number(minutes) || DEFAULT_MIN_REST));
  if (value % 1440 === 0) return { value: value / 1440, unit: 'days' };
  if (value % 60 === 0) return { value: value / 60, unit: 'hours' };
  return { value, unit: 'minutes' };
}

function toMinutes(value, unit) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 0;
  if (unit === 'days') return Math.round(number * 1440);
  if (unit === 'hours') return Math.round(number * 60);
  return Math.round(number);
}

function oldScheduleText(task) {
  if (task.quota) {
    return `Квота: ${getQuotaSummary(task.quota)}`;
  }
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
      node.minRestMinutes = Math.max(1, Math.round(Number(value.minRestMinutes) || DEFAULT_MIN_REST));
      node.recoveryMinutes = Math.max(
        node.minRestMinutes,
        Math.round(Number(value.recoveryMinutes) || DEFAULT_RECOVERY)
      );
      node.refreshOnNextDay = value.refreshOnNextDay !== false;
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
      <div class="priority-header">
        <button class="back-btn" data-action="close" aria-label="Назад">←</button>
        <h1 class="priority-title">Переезд на минимальный отдых</h1>
      </div>
      <div class="priority-empty">
        Нет задач со старым интервалом или квотой.<br>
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
      minRestMinutes: DEFAULT_MIN_REST,
      recoveryMinutes: DEFAULT_RECOVERY,
      refreshOnNextDay: true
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
    const minParts = splitMinutes(current.minRestMinutes);
    const recoveryParts = splitMinutes(current.recoveryMinutes);
    const lastText = task.lastCompletedAt
      ? formatShortDateTime(task.lastCompletedAt)
      : 'ещё не выполнялась';

    screen.innerHTML = `
      <div class="priority-header">
        <button class="back-btn" data-action="close" aria-label="Выйти">←</button>
        <h1 class="priority-title">Переезд · ${index + 1}/${tasks.length}</h1>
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

        <label class="input-label">Минимальный отдых</label>
        <div style="display:flex; gap:8px;">
          <input class="input-field" id="recovery-min-value" type="number" min="1" step="1" value="${minParts.value}" style="flex:1;" />
          <select class="input-field" id="recovery-min-unit" style="width:130px;">
            <option value="minutes" ${minParts.unit === 'minutes' ? 'selected' : ''}>минут</option>
            <option value="hours" ${minParts.unit === 'hours' ? 'selected' : ''}>часов</option>
            <option value="days" ${minParts.unit === 'days' ? 'selected' : ''}>дней</option>
          </select>
        </div>

        <label class="input-label">Примерное восстановление</label>
        <div style="display:flex; gap:8px;">
          <input class="input-field" id="recovery-soft-value" type="number" min="1" step="1" value="${recoveryParts.value}" style="flex:1;" />
          <select class="input-field" id="recovery-soft-unit" style="width:130px;">
            <option value="minutes" ${recoveryParts.unit === 'minutes' ? 'selected' : ''}>минут</option>
            <option value="hours" ${recoveryParts.unit === 'hours' ? 'selected' : ''}>часов</option>
            <option value="days" ${recoveryParts.unit === 'days' ? 'selected' : ''}>дней</option>
          </select>
        </div>
        <div style="font-size:11px; line-height:1.4; color:var(--text-muted);">
          После минимального отдыха задача вернётся с низким приоритетом и будет плавно подниматься до обычного.
        </div>

        <label style="display:flex; gap:9px; align-items:flex-start; font-size:13px; color:var(--text-main);">
          <input id="recovery-next-day" type="checkbox" ${current.refreshOnNextDay ? 'checked' : ''} style="margin-top:3px;" />
          <span>Обновлять на следующий день</span>
        </label>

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
    const minValue = screen.querySelector('#recovery-min-value').value;
    const minUnit = screen.querySelector('#recovery-min-unit').value;
    const softValue = screen.querySelector('#recovery-soft-value').value;
    const softUnit = screen.querySelector('#recovery-soft-unit').value;
    const refreshOnNextDay = screen.querySelector('#recovery-next-day').checked;
    const minRestMinutes = toMinutes(minValue, minUnit);
    const recoveryMinutes = toMinutes(softValue, softUnit);

    if (minRestMinutes < 1) {
      alert('Минимальный отдых должен быть хотя бы 1 минута.');
      return false;
    }
    if (recoveryMinutes < minRestMinutes) {
      alert('Примерное восстановление не может быть меньше минимального отдыха.');
      return false;
    }

    values[task.id] = { minRestMinutes, recoveryMinutes, refreshOnNextDay };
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
