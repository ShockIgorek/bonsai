import { getTasksTree } from '../data/tasks-store.js';
import { insertTaskIntoFolder } from '../data/task-tree-utils.js';
import { buildNavIndex } from '../store.js';
import { createPriorityResolver } from '../data/priority-resolver.js';
import { saveTasksTreeWithRecovery, isQuotaError } from '../utils/media-compaction.js';
import { timeToScore } from '../logic/task-metrics.js';
import { applyMetricStyle } from '../utils/metric-style.js';
import { getTaskEstimateMinutes } from '../utils/format-time.js';
import { normalizeRecoveryDraft, recoverySummary } from './recovery-settings-modal.js';
import { getTimers, stopTimer } from '../data/timer-store.js';
import { getScheduleSummary } from '../logic/task-schedule.js';
import { DIFFICULTY_LEVELS } from '../logic/difficulty.js';
import { getDifficultyBreakdown } from '../logic/cyclic-schedule.js';
import {
  TASK_NAME_MAX_LENGTH,
  TASK_DESCRIPTION_MAX_LENGTH,
  validateTaskName
} from '../logic/task-validation.js';
import { resolveImageSrc } from '../utils/image-src.js';
import { ICONS } from '../utils/icons.js';
import { getMoods } from '../data/moods-store.js';
import { getTaskMoodIds } from '../data/task-moods.js';
import { openMoodPicker } from './mood-picker.js';

function formatFormTime(minutes) {
  if (minutes < 60) return `${minutes} мин`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} ч ${rest} мин` : `${hours} ч`;
}

function getTimeStep(value) {
  if (value < 10) return 1;
  if (value <= 60) return 5;
  return 10;
}

/**
 * Кнопка выбора настроений в форме задачи.
 * Возвращает функцию, которая отдаёт текущий список меток.
 */
function bindMoodsButton(screen, initial = []) {
  let ids = [...initial];
  const button = screen.querySelector('#task-moods-btn');

  const refresh = () => {
    if (!button) return;
    const moods = getMoods();
    const names = ids
      .map(id => (moods.find(mood => mood.id === id) || {}).name)
      .filter(Boolean);
    button.textContent = names.length ? names.join(', ') : 'Не выбраны';
  };

  button?.addEventListener('click', () => {
    openMoodPicker({
      selected: ids,
      onSave: (next) => {
        ids = next;
        refresh();
      }
    });
  });

  refresh();
  return () => ids;
}

function saveErrorMessage(err, subject) {
  if (err && (err.name === 'QuotaExceededError' || err.code === 22)) {
    return 'Не хватает места для сохранения. Уменьши или удали фото.';
  }
  return `Не удалось сохранить ${subject}. Попробуй ещё раз.`;
}

function scheduleDraftFromTask(task) {
  return {
    intervalMinutes: Math.max(1, Number(task && task.interval && task.interval.totalMinutes) || 1440)
  };
}

function scheduleSummaryForDraft(draft) {
  if (!draft) return '';
  return getScheduleSummary({ interval: { totalMinutes: draft.intervalMinutes } });
}

function scheduleFieldsForDraft(draft) {
  return { interval: { totalMinutes: Math.max(1, Number(draft.intervalMinutes) || 1) } };
}

function attachScheduleEditor(button, summaryEl, getDraft, setDraft) {
  const refresh = () => {
    if (summaryEl) summaryEl.textContent = scheduleSummaryForDraft(getDraft());
  };

  button.addEventListener('click', () => {
    import('./schedule-modal.js').then(({ openScheduleModal }) => {
      openScheduleModal(getDraft(), (next) => {
        setDraft(next);
        refresh();
      });
    });
  });

  refresh();
}

/**
 * Открывает модалку добавления задачи в папку.
 * @param {string|{id?: string, name: string, isRoot?: boolean}} folder — папка:
 *   имя (старый способ) или объект с id, чтобы не путать одноимённые папки
 * @param {function} onSaved — колбэк после сохранения
 */
export function openAddTaskModal(folder, onSaved) {
  const target = typeof folder === 'string' ? { name: folder } : (folder || {});
  const targetName = String(target.name || 'Задачи');
  const screen = document.createElement('div');
  screen.className = 'task-editor-screen';
  screen.style.cssText = `
    position: absolute;
    inset: 0;
    background: var(--bg-main);
    color: var(--text-main);
    z-index: 2000;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
  `;
  screen.innerHTML = `
    <div class="screen-header screen-header--padded">
      <button class="back-btn" id="task-cancel" type="button" aria-label="Назад">${ICONS.back}</button>
      <h1 class="screen-header-title">Добавить в «${targetName}»</h1>
      <button class="btn-save" id="task-save" type="button" style="padding: 8px 16px; font-size: 14px;">Добавить</button>
    </div>

    <div class="task-editor-body" style="flex: 1; overflow-y: auto; padding: 20px 16px; display: flex; flex-direction: column; gap: 12px; box-sizing: border-box;">
      
      <!-- 1. Название (обязательное) -->
      <label class="input-label">Название <span style="color: var(--danger);">*</span></label>
      <input class="input-field" id="task-name" type="text" required maxlength="${TASK_NAME_MAX_LENGTH}" placeholder="Например: помыть посуду" />
      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-top: -6px;">
        <div id="name-error" style="display: none; color: var(--danger); font-size: 12px;"></div>
        <div id="name-counter" style="font-size: 11px; color: var(--text-muted); margin-left: auto; white-space: nowrap;">0 / ${TASK_NAME_MAX_LENGTH}</div>
      </div>

      <!-- 2. Описание отдельной модалкой -->
      <label class="input-label">Описание</label>
      <button class="input-field" id="task-desc-btn" type="button" style="text-align: left;">Добавить описание</button>
      <div id="task-desc-preview" style="display: none; font-size: 13px; color: var(--text-secondary); line-height: 1.35; white-space: pre-wrap; overflow-wrap: anywhere;"></div>

      <!-- 2б. Настроения -->
      <label class="input-label">Настроения</label>
      <button class="input-field" id="task-moods-btn" type="button" style="text-align: left;">Не выбраны</button>

      <!-- 3. Тип задачи -->
      <label class="input-label">Тип задачи <span style="color: var(--danger);">*</span></label>
      <div class="type-options">
        <label class="type-option">
          <span class="type-option-label">Одноразовая</span>
          <input type="checkbox" id="type-single" class="type-checkbox" />
          <span class="type-box" aria-hidden="true"></span>
        </label>
        <label class="type-option">
          <span class="type-option-label">Циклическая</span>
          <input type="checkbox" id="type-cyclic" class="type-checkbox" />
          <span class="type-box" aria-hidden="true"></span>
        </label>
      </div>
      <div id="type-error" style="display: none; color: var(--danger); font-size: 12px; text-align: center;">Выберите один тип задачи</div>

      <!-- Поля для циклической -->
      <div id="task-cyclic-fields" style="display: none; flex-direction: column; gap: 8px;">
        <label class="input-label">Расписание</label>
        <button class="input-field" id="task-schedule-btn" type="button" style="text-align: left; display: flex; justify-content: space-between; align-items: center; gap: 8px;">
          <span id="task-schedule-summary">Каждые 1 д</span>
          <span aria-hidden="true">›</span>
        </button>
        <div style="font-size: 12px; color: var(--text-muted); line-height: 1.35;">
          Интервал повтора — внутри.
        </div>
        <button class="input-field" id="task-recovery-btn" type="button" style="text-align: left; display: flex; justify-content: space-between; align-items: center; gap: 8px;">
          <span id="task-recovery-summary">Примерное восстановление</span>
          <span aria-hidden="true">›</span>
        </button>
      </div>

      <!-- Поля для одноразовой -->
      <div id="task-single-fields" style="display: none; flex-direction: column; gap: 8px;">
        <label class="input-label">Дедлайн (опционально)</label>
        <input class="input-field" id="task-deadline" type="date" />
      </div>

      <!-- 4. Фото -->
      <label class="input-label">Фото</label>
      <button class="input-field" id="task-image-btn" type="button" style="text-align: left;">Добавить фото</button>
      <div id="task-image-preview" style="margin-top: 8px;"></div>

      <!-- 5. Метрики: время — важность — сложность -->
      <div class="task-metrics-editor">
        <div id="task-time-editor" class="task-metric-editor" style="color: color-mix(in srgb, var(--accent) 40%, var(--text-main));">
          <div class="task-metric-label">Время</div>
          <div class="task-metric-row">
            <button type="button" id="time-minus" class="task-metric-btn">−</button>
            <span id="time-value" class="task-metric-value">20 мин</span>
            <button type="button" id="time-plus" class="task-metric-btn">+</button>
          </div>
        </div>

        <div class="task-metric-editor" style="color: var(--accent);">
          <div class="task-metric-label">Важность</div>
          <div class="task-metric-row">
            <button type="button" id="priority-minus" class="task-metric-btn">−</button>
            <span id="priority-value" class="task-metric-value">5.0</span>
            <button type="button" id="priority-plus" class="task-metric-btn">+</button>
          </div>
        </div>

        <div class="task-metric-editor" style="color: color-mix(in srgb, var(--accent) 40%, var(--text-secondary));">
          <div class="task-metric-label">Сложность <span style="color: var(--danger);">*</span></div>
          <div class="difficulty-levels" id="task-difficulty-levels">
            ${DIFFICULTY_LEVELS.map(level => `
              <button type="button" class="difficulty-level" data-difficulty-value="${level.value}">
                ${level.label}
              </button>
            `).join('')}
          </div>
          <div id="difficulty-error" style="display: none; color: var(--danger); font-size: 12px; text-align: center;">
            Выбери сложность
          </div>
        </div>
      </div>
    </div>
  `;
  document.getElementById('app').appendChild(screen);

  const close = () => screen.remove();

  // Элементы
  const nameInput = screen.querySelector('#task-name');
  const nameError = screen.querySelector('#name-error');
  const nameCounter = screen.querySelector('#name-counter');
  const refreshNameCounter = () => {
    const length = nameInput.value.length;
    nameCounter.textContent = `${length} / ${TASK_NAME_MAX_LENGTH}`;
    nameCounter.style.color = length >= TASK_NAME_MAX_LENGTH
      ? 'var(--danger)'
      : 'var(--text-muted)';
    if (!validateTaskName(nameInput.value)) {
      nameInput.style.borderColor = '';
      nameError.style.display = 'none';
    }
  };
  nameInput.addEventListener('input', refreshNameCounter);
  refreshNameCounter();
  const typeSingle = screen.querySelector('#type-single');
  const typeCyclic = screen.querySelector('#type-cyclic');
  const typeError = screen.querySelector('#type-error');
  const cyclicFields = screen.querySelector('#task-cyclic-fields');
  const singleFields = screen.querySelector('#task-single-fields');
  let scheduleDraft = {
    intervalMinutes: 1440
  };
  let recoveryDraft = normalizeRecoveryDraft(null);
  const timeEditor = screen.querySelector('#task-time-editor');
  const recoverySummaryEl = screen.querySelector('#task-recovery-summary');
  const refreshRecoverySummary = () => {
    if (recoverySummaryEl) recoverySummaryEl.textContent = recoverySummary(recoveryDraft);
  };
  refreshRecoverySummary();
  screen.querySelector('#task-recovery-btn')?.addEventListener('click', () => {
    import('./recovery-settings-modal.js').then(module => {
      module.openRecoverySettingsModal(recoveryDraft, next => {
        recoveryDraft = next;
        refreshRecoverySummary();
      });
    });
  });

  function refreshTimeVisibility() {
    if (!timeEditor) return;
    timeEditor.style.display = 'flex';
  }

  attachScheduleEditor(
    screen.querySelector('#task-schedule-btn'),
    screen.querySelector('#task-schedule-summary'),
    () => scheduleDraft,
    (next) => {
      scheduleDraft = next;
      refreshTimeVisibility();
    }
  );
  const priorityDisplay = screen.querySelector('#priority-value');
  const timeDisplay = screen.querySelector('#time-value');
  const difficultyButtons = screen.querySelectorAll('#task-difficulty-levels [data-difficulty-value]');
  const difficultyError = screen.querySelector('#difficulty-error');
  let priorityValue = 5.0;
  let difficultyValue = null;
  let timeMinutes = 20;

  // Описание — отдельной модалкой, без textarea в форме
  let descriptionValue = '';
  const descBtn = screen.querySelector('#task-desc-btn');
  const descPreview = screen.querySelector('#task-desc-preview');
  const getMoodIds = bindMoodsButton(screen, []);

  function refreshDescriptionUI() {
    descBtn.textContent = descriptionValue ? 'Редактировать описание' : 'Добавить описание';
    descPreview.textContent = descriptionValue;
    descPreview.style.display = descriptionValue ? 'block' : 'none';
  }

  descBtn.addEventListener('click', () => {
    import('./description-modal.js').then(({ openDescriptionModal }) => {
      openDescriptionModal(descriptionValue, (value) => {
        descriptionValue = value;
        refreshDescriptionUI();
      });
    });
  });
  refreshDescriptionUI();

  // Фото: камера / галерея / ссылка через общий пикер
  let currentImageData = '';
  const imgBtn = screen.querySelector('#task-image-btn');
  const imgPreview = screen.querySelector('#task-image-preview');

  let previewToken = 0;
  async function updateImgPreview(src) {
    const token = ++previewToken;
    if (!src) {
      imgPreview.innerHTML = '';
      return;
    }

    imgPreview.innerHTML = '<div class="image-preview-loading">Загрузка фото...</div>';
    const resolved = await resolveImageSrc(src);
    if (token !== previewToken) return;

    imgPreview.innerHTML = resolved
      ? `<img src="${resolved}" style="width: 100%; max-height: 160px; object-fit: cover; border-radius: 12px; border: 1px solid var(--border);" onerror="this.style.display='none'" />`
      : '';
  }

  function refreshImageButton() {
    imgBtn.textContent = currentImageData ? 'Заменить фото' : 'Добавить фото';
  }

  updateImgPreview(currentImageData);
  refreshImageButton();

  imgBtn.addEventListener('click', () => {
    import('./image-picker.js').then(({ openImagePicker }) => {
      openImagePicker(currentImageData, (src) => {
        currentImageData = src || '';
        updateImgPreview(currentImageData);
        refreshImageButton();
      }, { useImageStore: true });
    });
  });

  function refreshTime() {
    timeDisplay.textContent = formatFormTime(timeMinutes);
    applyMetricStyle(timeDisplay, timeToScore(timeMinutes));
  }

  timeDisplay.textContent = formatFormTime(timeMinutes);
  applyMetricStyle(timeDisplay, timeToScore(timeMinutes));

  screen.querySelector('#time-minus').addEventListener('click', () => {
    timeMinutes = Math.max(1, timeMinutes - getTimeStep(timeMinutes));
    refreshTime();
  });
  screen.querySelector('#time-plus').addEventListener('click', () => {
    timeMinutes = Math.min(7 * 24 * 60, timeMinutes + getTimeStep(timeMinutes));
    refreshTime();
  });

  function refreshPriority() {
    priorityDisplay.textContent = priorityValue.toFixed(1);
    applyMetricStyle(priorityDisplay, priorityValue);
  }

  screen.querySelector('#priority-minus').addEventListener('click', () => {
    priorityValue = Math.max(0, priorityValue - 0.5);
    refreshPriority();
  });
  screen.querySelector('#priority-plus').addEventListener('click', () => {
    priorityValue = Math.min(10, priorityValue + 0.5);
    refreshPriority();
  });

  difficultyButtons.forEach(button => {
    button.addEventListener('click', () => {
      difficultyValue = Number(button.dataset.difficultyValue);
      difficultyButtons.forEach(item => {
        item.classList.toggle('is-active', item === button);
      });
      difficultyError.style.display = 'none';
    });
  });

  refreshPriority();

  // Чекбоксы (взаимоисключающие)
  typeSingle.addEventListener('change', () => {
    if (typeSingle.checked) {
      typeCyclic.checked = false;
      cyclicFields.style.display = 'none';
      singleFields.style.display = 'flex';
    } else {
      singleFields.style.display = 'none';
    }
    typeError.style.display = 'none';
    refreshTimeVisibility();
  });

  typeCyclic.addEventListener('change', () => {
    if (typeCyclic.checked) {
      typeSingle.checked = false;
      cyclicFields.style.display = 'flex';
      singleFields.style.display = 'none';
    } else {
      cyclicFields.style.display = 'none';
    }
    typeError.style.display = 'none';
    refreshTimeVisibility();
  });

  refreshTimeVisibility();

  // Отмена
  screen.querySelector('#task-cancel').addEventListener('click', close);

  // Сохранение: click + touchend, чтобы на телефоне нажатие не терялось
  const saveBtn = screen.querySelector('#task-save');
  let saving = false;

  async function handleSave(e) {
    if (e) e.preventDefault();
    if (saving) return;
    document.activeElement?.blur?.();

    const name = nameInput.value.trim();
    const desc = descriptionValue;

    // Валидация
    let hasError = false;
    const nameErrorText = validateTaskName(name);
    if (nameErrorText) {
      nameInput.style.borderColor = 'var(--danger)';
      nameError.textContent = nameErrorText;
      nameError.style.display = 'block';
      hasError = true;
    } else {
      nameInput.style.borderColor = '';
      nameError.style.display = 'none';
    }

    const isSingle = typeSingle.checked;
    const isCyclic = typeCyclic.checked;
    const type = isSingle && !isCyclic ? 'single' : (isCyclic && !isSingle ? 'cyclic' : null);
    if (!type) {
      typeError.style.display = 'block';
      hasError = true;
    } else {
      typeError.style.display = 'none';
    }

    if (difficultyValue === null) {
      difficultyError.style.display = 'block';
      difficultyError.scrollIntoView({ block: 'nearest' });
      hasError = true;
    } else {
      difficultyError.style.display = 'none';
    }

    if (hasError) return;

    saving = true;

    try {
      const priority = priorityValue;

      const taskData = {
        id: 'task_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
        name, desc, type, priority,
        difficulty: difficultyValue,
        image: currentImageData,
        moods: getMoodIds(),
        timeScore: timeToScore(timeMinutes),
        duration: { estimated: timeMinutes, actual: null },
        ...(type === 'cyclic'
          ? {
            ...scheduleFieldsForDraft(scheduleDraft),
            minRestMinutes: recoveryDraft.minRestMinutes,
            recoveryMinutes: recoveryDraft.recoveryMinutes,
            refreshOnNextDay: recoveryDraft.refreshOnNextDay
          }
          : { deadline: screen.querySelector('#task-deadline').value || null })
      };

      const tree = getTasksTree();
      if (!insertTaskIntoFolder(tree, target, taskData)) {
        throw new Error(`Папка «${targetName}» не найдена`);
      }

      await saveTasksTreeWithRecovery(tree);
      close();
      if (typeof onSaved === 'function') onSaved();
    } catch (err) {
      saving = false;
      console.error('Не удалось сохранить задачу', err);
      alert(saveErrorMessage(err, 'задачу'));
    }
  }

  saveBtn.addEventListener('click', handleSave);
  saveBtn.addEventListener('touchend', handleSave, { passive: false });
}

export function openEditTaskModal(task, onSaved) {
  const activeMoodId = localStorage.getItem('bonsai-active-mood') || 'default';
  const nav = buildNavIndex(getTasksTree());
  const effectivePriority = createPriorityResolver(nav, activeMoodId).resolve(task.id);
  const difficultyInfo = getDifficultyBreakdown(task);
  const isLeafTask = typeof task.isLeaf === 'boolean'
    ? task.isLeaf
    : !(Array.isArray(task.children) && task.children.length > 0);
  const canEditPriority = isLeafTask && task.type !== 'cyclic';
  const priorityHint = isLeafTask
    ? (task.type === 'cyclic'
      ? 'Важность циклической задачи меняется в турнире важности.'
      : 'Можно менять вручную.')
    : 'Приоритет папки считается как среднее по её подзадачам.';

  const screen = document.createElement('div');
  screen.className = 'task-editor-screen';
  screen.style.cssText = `
    position: absolute;
    inset: 0;
    background: var(--bg-main);
    color: var(--text-main);
    z-index: 2000;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
  `;
  screen.innerHTML = `
    <div class="screen-header screen-header--padded">
      <button class="back-btn" id="task-cancel" type="button" aria-label="Назад">${ICONS.back}</button>
      <h1 class="screen-header-title">Редактировать</h1>
      <button class="btn-save" id="task-save" type="button" style="padding: 8px 16px; font-size: 14px;">Сохранить</button>
    </div>

    <div class="task-editor-body" style="flex: 1; overflow-y: auto; padding: 20px 16px; display: flex; flex-direction: column; gap: 12px; box-sizing: border-box;">
      
      <label class="input-label">Название <span style="color: var(--danger);">*</span></label>
      <input class="input-field" id="task-name" type="text" required maxlength="${TASK_NAME_MAX_LENGTH}" value="${task.name}" />
      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-top: -6px;">
        <div id="name-error" style="display: none; color: var(--danger); font-size: 12px;"></div>
        <div id="name-counter" style="font-size: 11px; color: var(--text-muted); margin-left: auto; white-space: nowrap;">0 / ${TASK_NAME_MAX_LENGTH}</div>
      </div>

      <label class="input-label">Описание</label>
      <button class="input-field" id="task-desc-btn" type="button" style="text-align: left;">
        ${task.desc ? 'Редактировать описание' : 'Добавить описание'}
      </button>
      <div id="task-desc-preview" style="font-size: 13px; color: var(--text-secondary); line-height: 1.35; white-space: pre-wrap; overflow-wrap: anywhere;">${task.desc || ''}</div>

      <label class="input-label">Настроения</label>
      <button class="input-field" id="task-moods-btn" type="button" style="text-align: left;">Не выбраны</button>

      <!-- Тип задачи -->
      <label class="input-label">Тип задачи <span style="color: var(--danger);">*</span></label>
      <div class="type-options">
        <label class="type-option">
          <span class="type-option-label">Одноразовая</span>
          <input type="checkbox" id="type-single" class="type-checkbox" ${task.type === 'single' ? 'checked' : ''} />
          <span class="type-box" aria-hidden="true"></span>
        </label>
        <label class="type-option">
          <span class="type-option-label">Циклическая</span>
          <input type="checkbox" id="type-cyclic" class="type-checkbox" ${task.type === 'cyclic' ? 'checked' : ''} />
          <span class="type-box" aria-hidden="true"></span>
        </label>
      </div>
      <div id="type-error" style="display: none; color: var(--danger); font-size: 12px; text-align: center;">Выберите один тип задачи</div>

      <!-- Поля для циклической -->
      <div id="task-cyclic-fields" style="display: ${task.type === 'cyclic' ? 'flex' : 'none'}; flex-direction: column; gap: 8px;">
        <label class="input-label">Расписание</label>
        <button class="input-field" id="task-schedule-btn" type="button" style="text-align: left; display: flex; justify-content: space-between; align-items: center; gap: 8px;">
          <span id="task-schedule-summary">Расписание</span>
          <span aria-hidden="true">›</span>
        </button>
        <div style="font-size: 12px; color: var(--text-muted); line-height: 1.35;">
          Интервал повтора — внутри.
        </div>
        <button class="input-field" id="task-recovery-btn" type="button" style="text-align: left; display: flex; justify-content: space-between; align-items: center; gap: 8px;">
          <span id="task-recovery-summary">Примерное восстановление</span>
          <span aria-hidden="true">›</span>
        </button>
      </div>

      <!-- Поля для одноразовой -->
      <div id="task-single-fields" style="display: ${task.type === 'single' ? 'flex' : 'none'}; flex-direction: column; gap: 8px;">
        <label class="input-label">Дедлайн (опционально)</label>
        <input class="input-field" id="task-deadline" type="date" value="${task.deadline || ''}" />
      </div>

      <!-- Фото -->
      <label class="input-label">Фото</label>
      <button class="input-field" id="task-image-btn" type="button" style="text-align: left;">
        ${task.image ? 'Заменить фото' : 'Добавить фото'}
      </button>
      <div id="task-image-preview" style="margin-top: 8px;"></div>

      <!-- Метрики: время — важность — сложность (только просмотр) -->
      <div class="task-metrics-editor">
        <div id="task-time-editor" class="task-metric-editor" style="color: color-mix(in srgb, var(--accent) 40%, var(--text-main));">
          <div class="task-metric-label">Время</div>
          <div class="task-metric-row">
            <button type="button" id="edit-time-minus" class="task-metric-btn">−</button>
            <span id="edit-time-value" class="task-metric-value">${formatFormTime(Math.max(1, Number(task.duration && task.duration.estimated) || getTaskEstimateMinutes(task.duration)))}</span>
            <button type="button" id="edit-time-plus" class="task-metric-btn">+</button>
          </div>
          <div style="font-size: 12px; color: var(--text-secondary); line-height: 1.4;">Оценка. Фактические замеры важнее.</div>
        </div>

        <div class="task-metric-editor" style="color: var(--accent);">
          <div class="task-metric-label">Важность</div>
          ${canEditPriority ? `
            <div class="task-metric-row">
              <button type="button" id="edit-priority-minus" class="task-metric-btn">−</button>
              <span id="edit-priority-value" class="task-metric-value">${effectivePriority.toFixed(1)}</span>
              <button type="button" id="edit-priority-plus" class="task-metric-btn">+</button>
            </div>
          ` : `
            <div class="task-metric-row task-metric-readonly">
              <span id="edit-priority-value" class="task-metric-value">${effectivePriority.toFixed(1)}</span>
            </div>
          `}
          <div style="font-size: 12px; color: var(--text-secondary); line-height: 1.4;">${priorityHint}</div>
        </div>

        <div class="task-metric-editor" style="color: color-mix(in srgb, var(--accent) 40%, var(--text-secondary));">
          <div class="task-metric-label">Сложность</div>
          <div class="task-metric-row task-metric-readonly">
            <span id="edit-difficulty-value" class="task-metric-value">${difficultyInfo.effective.toFixed(1)}</span>
          </div>
          <div style="font-size: 12px; color: var(--text-secondary); line-height: 1.4;">
            ${difficultyInfo.objective !== null
              ? `Оценка ${difficultyInfo.subjective.toFixed(1)} · среднее ${difficultyInfo.objective.toFixed(1)}`
              : 'Среднее появится после оценок при выполнении.'}
          </div>
        </div>
      </div>
    </div>
  `;
  document.getElementById('app').appendChild(screen);

  const close = () => screen.remove();

  const nameInput = screen.querySelector('#task-name');
  const nameError = screen.querySelector('#name-error');
  const nameCounter = screen.querySelector('#name-counter');
  const refreshNameCounter = () => {
    const length = nameInput.value.length;
    nameCounter.textContent = `${length} / ${TASK_NAME_MAX_LENGTH}`;
    nameCounter.style.color = length >= TASK_NAME_MAX_LENGTH
      ? 'var(--danger)'
      : 'var(--text-muted)';
    if (!validateTaskName(nameInput.value)) {
      nameInput.style.borderColor = '';
      nameError.style.display = 'none';
    }
  };
  nameInput.addEventListener('input', refreshNameCounter);
  refreshNameCounter();

  // Описание
  let descriptionValue = task.desc || '';
  const descBtn = screen.querySelector('#task-desc-btn');
  const descPreview = screen.querySelector('#task-desc-preview');
  const getMoodIds = bindMoodsButton(screen, getTaskMoodIds(task));

  function refreshDescriptionUI() {
    descBtn.textContent = descriptionValue ? 'Редактировать описание' : 'Добавить описание';
    descPreview.textContent = descriptionValue;
    descPreview.style.display = descriptionValue ? 'block' : 'none';
  }

  descBtn.addEventListener('click', () => {
    import('./description-modal.js').then(({ openDescriptionModal }) => {
      openDescriptionModal(descriptionValue, (value) => {
        descriptionValue = value;
        refreshDescriptionUI();
      });
    });
  });
  refreshDescriptionUI();

  // Важность одноразовой задачи можно менять вручную; у циклической её ведёт турнир.
  let editPriorityValue = effectivePriority;
  const editPriorityEl = screen.querySelector('#edit-priority-value');
  const refreshEditPriority = () => {
    if (!editPriorityEl) return;
    editPriorityEl.textContent = editPriorityValue.toFixed(1);
    applyMetricStyle(editPriorityEl, editPriorityValue);
  };
  refreshEditPriority();
  screen.querySelector('#edit-priority-minus')?.addEventListener('click', () => {
    editPriorityValue = Math.max(0, Math.round((editPriorityValue - 0.5) * 10) / 10);
    refreshEditPriority();
  });
  screen.querySelector('#edit-priority-plus')?.addEventListener('click', () => {
    editPriorityValue = Math.min(10, Math.round((editPriorityValue + 0.5) * 10) / 10);
    refreshEditPriority();
  });

  // Метрики: время редактируется, сложность только для просмотра
  applyMetricStyle(screen.querySelector('#edit-priority-value'), effectivePriority);
  applyMetricStyle(screen.querySelector('#edit-difficulty-value'), difficultyInfo.effective);

  // Фото: камера / галерея / ссылка через общий пикер
  let currentImageData = task.image || '';
  const imgBtn = screen.querySelector('#task-image-btn');
  const imgPreview = screen.querySelector('#task-image-preview');

  let previewToken = 0;
  async function updateImgPreview(src) {
    const token = ++previewToken;
    if (!src) {
      imgPreview.innerHTML = '';
      return;
    }

    imgPreview.innerHTML = '<div class="image-preview-loading">Загрузка фото...</div>';
    const resolved = await resolveImageSrc(src);
    if (token !== previewToken) return;

    imgPreview.innerHTML = resolved
      ? `<img src="${resolved}" style="width: 100%; max-height: 160px; object-fit: cover; border-radius: 12px; border: 1px solid var(--border);" onerror="this.style.display='none'" />`
      : '';
  }

  function refreshImageButton() {
    imgBtn.textContent = currentImageData ? 'Заменить фото' : 'Добавить фото';
  }

  updateImgPreview(currentImageData);
  refreshImageButton();

  imgBtn.addEventListener('click', () => {
    import('./image-picker.js').then(({ openImagePicker }) => {
      openImagePicker(currentImageData, (src) => {
        currentImageData = src || '';
        updateImgPreview(currentImageData);
        refreshImageButton();
      }, { useImageStore: true });
    });
  });

  // Тип
  const typeSingle = screen.querySelector('#type-single');
  const typeCyclic = screen.querySelector('#type-cyclic');
  const typeError = screen.querySelector('#type-error');
  const cyclicFields = screen.querySelector('#task-cyclic-fields');
  const singleFields = screen.querySelector('#task-single-fields');

  let scheduleDraft = scheduleDraftFromTask(task);
  let recoveryDraft = normalizeRecoveryDraft(task);
  const timeEditor = screen.querySelector('#task-time-editor');
  let editTimeMinutes = Math.max(
    1,
    Number(task.duration && task.duration.estimated) || getTaskEstimateMinutes(task.duration)
  );
  const editTimeValue = screen.querySelector('#edit-time-value');
  const refreshEditTime = () => {
    if (!editTimeValue) return;
    editTimeValue.textContent = formatFormTime(editTimeMinutes);
    applyMetricStyle(editTimeValue, timeToScore(editTimeMinutes));
  };
  refreshEditTime();
  screen.querySelector('#edit-time-minus')?.addEventListener('click', () => {
    editTimeMinutes = Math.max(1, editTimeMinutes - getTimeStep(editTimeMinutes));
    refreshEditTime();
  });
  screen.querySelector('#edit-time-plus')?.addEventListener('click', () => {
    editTimeMinutes = Math.min(7 * 24 * 60, editTimeMinutes + getTimeStep(editTimeMinutes));
    refreshEditTime();
  });

  const recoverySummaryEl = screen.querySelector('#task-recovery-summary');
  const refreshRecoverySummary = () => {
    if (recoverySummaryEl) recoverySummaryEl.textContent = recoverySummary(recoveryDraft);
  };
  refreshRecoverySummary();
  screen.querySelector('#task-recovery-btn')?.addEventListener('click', () => {
    import('./recovery-settings-modal.js').then(module => {
      module.openRecoverySettingsModal(recoveryDraft, next => {
        recoveryDraft = next;
        refreshRecoverySummary();
      });
    });
  });

  function refreshTimeVisibility() {
    if (!timeEditor) return;
    timeEditor.style.display = 'flex';
  }

  attachScheduleEditor(
    screen.querySelector('#task-schedule-btn'),
    screen.querySelector('#task-schedule-summary'),
    () => scheduleDraft,
    (next) => {
      scheduleDraft = next;
      refreshTimeVisibility();
    }
  );

  typeSingle.addEventListener('change', () => {
    if (typeSingle.checked) {
      typeCyclic.checked = false;
      cyclicFields.style.display = 'none';
      singleFields.style.display = 'flex';
    } else {
      singleFields.style.display = 'none';
    }
    typeError.style.display = 'none';
    refreshTimeVisibility();
  });

  typeCyclic.addEventListener('change', () => {
    if (typeCyclic.checked) {
      typeSingle.checked = false;
      cyclicFields.style.display = 'flex';
      singleFields.style.display = 'none';
    } else {
      cyclicFields.style.display = 'none';
    }
    typeError.style.display = 'none';
    refreshTimeVisibility();
  });

  refreshTimeVisibility();

  // Сохранение
  screen.querySelector('#task-cancel').addEventListener('click', close);
  const saveBtn = screen.querySelector('#task-save');
  let saving = false;

  async function handleSave(e) {
    if (e) e.preventDefault();
    if (saving) return;
    document.activeElement?.blur?.();

    const name = nameInput.value.trim();
    const desc = descriptionValue;
    const nameErrorText = validateTaskName(name);

    if (nameErrorText) {
      nameInput.style.borderColor = 'var(--danger)';
      nameError.textContent = nameErrorText;
      nameError.style.display = 'block';
      return;
    }
    nameInput.style.borderColor = '';
    nameError.style.display = 'none';

    const isSingle = typeSingle.checked;
    const isCyclic = typeCyclic.checked;
    const type = isSingle && !isCyclic ? 'single' : (isCyclic && !isSingle ? 'cyclic' : null);
    if (!type) {
      typeError.style.display = 'block';
      return;
    }
    typeError.style.display = 'none';

    saving = true;

    try {
      const scheduleFields = type === 'cyclic'
        ? scheduleFieldsForDraft(scheduleDraft)
        : null;

      const tree = getTasksTree();
      function findAndUpdate(node, oldName) {
        if (node.name === oldName) {
          node.name = name;
          node.desc = desc;
          node.image = currentImageData;
          node.moods = getMoodIds();
          node.type = type;
          node.duration = { ...(node.duration || {}), estimated: editTimeMinutes };
          node.timeScore = timeToScore(editTimeMinutes);
          if (type === 'cyclic') {
            node.interval = scheduleFields.interval;
            delete node.quota;
            delete node.deadline;
            node.minRestMinutes = recoveryDraft.minRestMinutes;
            node.recoveryMinutes = recoveryDraft.recoveryMinutes;
            node.refreshOnNextDay = recoveryDraft.refreshOnNextDay;
          } else {
            node.deadline = screen.querySelector('#task-deadline').value || null;
            node.priority = editPriorityValue;
            delete node.interval;
            delete node.quota;
            delete node.minRestMinutes;
            delete node.recoveryMinutes;
            delete node.refreshOnNextDay;
          }
          return true;
        }
        if (node.children) {
          for (const child of node.children) {
            if (findAndUpdate(child, oldName)) return true;
          }
        }
        return false;
      }

      findAndUpdate(tree, task.name);
      await saveTasksTreeWithRecovery(tree);
      close();
      if (typeof onSaved === 'function') onSaved();
    } catch (err) {
      saving = false;
      console.error('Не удалось сохранить задачу', err);
      alert(saveErrorMessage(err, 'задачу'));
    }
  }

  saveBtn.addEventListener('click', handleSave);
  saveBtn.addEventListener('touchend', handleSave, { passive: false });
}

export function openDeleteTaskModal(task, onSaved) {
  const screen = document.createElement('div');
  screen.className = 'task-editor-screen';
  screen.style.cssText = `
    position: absolute;
    inset: 0;
    background: var(--bg-main);
    color: var(--text-main);
    z-index: 2000;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    justify-content: center;
    align-items: center;
  `;
  screen.innerHTML = `
    <div class="modal-card" role="dialog" aria-modal="true" style="max-width: 90vw; width: 400px; box-sizing: border-box; margin: 16px;">
      <div class="modal-header">
        <h2 class="modal-title">Удалить задачу?</h2>
        <button class="modal-close" aria-label="Закрыть">×</button>
      </div>
      <div class="modal-body">
        <p style="color: var(--text-main); font-size: 15px;">
          Ты уверен, что хочешь удалить <strong>«${task.name}»</strong>?
          ${task.isLeaf ? '' : '<br/><span style="color: #e5484d; font-size: 13px;">Вместе с ней удалятся все вложенные задачи!</span>'}
        </p>
      </div>
      <div class="modal-footer" style="display: flex; gap: 8px; justify-content: space-between;">
        <button class="btn-save" id="task-cancel" type="button" style="background: var(--bg-panel); color: var(--text-main); flex: 1;">Отмена</button>
        <button class="btn-save" id="task-delete" type="button" style="background: #e5484d; color: white; flex: 1;">Удалить</button>
      </div>
    </div>
  `;
  document.getElementById('app').appendChild(screen);

  const close = () => screen.remove();

  screen.querySelector('.modal-close').addEventListener('click', close);
  screen.querySelector('#task-cancel').addEventListener('click', close);
  screen.addEventListener('click', (e) => { if (e.target === screen) close(); });

  screen.querySelector('#task-delete').addEventListener('click', async () => {
    const tree = getTasksTree();
    const targetId = task.id;
    const targetName = task.name;

    function removeFromNode(node) {
      if (node.children) {
        const idx = node.children.findIndex(c =>
          targetId ? c.id === targetId : c.name === targetName
        );
        if (idx !== -1) {
          node.children.splice(idx, 1);
          return true;
        }
        for (const child of node.children) {
          if (removeFromNode(child)) return true;
        }
      }
      return false;
    }

    removeFromNode(tree);

    try {
      await saveTasksTreeWithRecovery(tree);

      // Не оставляем «призрачные» таймеры у удалённой задачи или папки.
      for (const timer of getTimers()) {
        const stillExists = (function find(node) {
          if (node.id === timer.taskId) return true;
          return (node.children || []).some(child => find(child));
        })(tree);

        if (!stillExists) stopTimer(timer.taskId);
      }

      close();
      if (typeof onSaved === 'function') onSaved();
    } catch (err) {
      console.error('Не удалось удалить задачу', err);
      alert(isQuotaError(err)
        ? 'Не хватает места для сохранения. Уменьши или удали фото.'
        : 'Не удалось удалить задачу. Попробуй ещё раз.');
    }
  });
}

export function openAddSubtaskModal(task, onSaved) {
  const screen = document.createElement('div');
  screen.className = 'task-editor-screen';
  screen.style.cssText = `
    position: absolute;
    inset: 0;
    background: var(--bg-main);
    color: var(--text-main);
    z-index: 2000;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
  `;
  screen.innerHTML = `
    <div class="screen-header screen-header--padded">
      <button class="back-btn" id="subtask-cancel" type="button" aria-label="Назад">${ICONS.back}</button>
      <h1 class="screen-header-title">Подзадача для «${task.name}»</h1>
      <button class="btn-save" id="subtask-save" type="button" style="padding: 8px 16px; font-size: 14px;">Добавить</button>
    </div>

    <div class="task-editor-body" style="flex: 1; overflow-y: auto; padding: 20px 16px; display: flex; flex-direction: column; gap: 12px; box-sizing: border-box;">
      <label class="input-label">Название</label>
      <input class="input-field" id="subtask-name" type="text" maxlength="${TASK_NAME_MAX_LENGTH}" placeholder="Например: помыть пол" />
      <label class="input-label">Описание</label>
      <textarea class="input-field" id="subtask-desc" rows="2" maxlength="${TASK_DESCRIPTION_MAX_LENGTH}" placeholder="Коротко о задаче"></textarea>
      <label class="input-label">Сложность <span style="color: var(--danger);">*</span></label>
      <div class="difficulty-levels" id="subtask-difficulty-levels">
        ${DIFFICULTY_LEVELS.map(level => `
          <button type="button" class="difficulty-level" data-difficulty-value="${level.value}">
            ${level.label}
          </button>
        `).join('')}
      </div>
      <div id="subtask-difficulty-error" style="display: none; color: var(--danger); font-size: 12px;">
        Выбери сложность
      </div>
    </div>
  `;
  document.getElementById('app').appendChild(screen);

  const close = () => screen.remove();

  let subtaskDifficulty = null;
  const subtaskDifficultyButtons = screen.querySelectorAll('#subtask-difficulty-levels [data-difficulty-value]');
  const subtaskDifficultyError = screen.querySelector('#subtask-difficulty-error');

  subtaskDifficultyButtons.forEach(button => {
    button.addEventListener('click', () => {
      subtaskDifficulty = Number(button.dataset.difficultyValue);
      subtaskDifficultyButtons.forEach(item => {
        item.classList.toggle('is-active', item === button);
      });
      subtaskDifficultyError.style.display = 'none';
    });
  });

  screen.querySelector('#subtask-cancel').addEventListener('click', close);

  const saveBtn = screen.querySelector('#subtask-save');
  let saving = false;

  async function handleSave(e) {
    if (e) e.preventDefault();
    if (saving) return;
    document.activeElement?.blur?.();

    const name = screen.querySelector('#subtask-name').value.trim();
    const desc = screen.querySelector('#subtask-desc').value.trim();
    if (validateTaskName(name)) return;

    if (subtaskDifficulty === null) {
      subtaskDifficultyError.style.display = 'block';
      subtaskDifficultyError.scrollIntoView({ block: 'nearest' });
      return;
    }

    saving = true;

    try {
      const tree = getTasksTree();

      function findAndConvert(node, targetName) {
        if (node.name === targetName) {
          if (!node.children) node.children = [];
          node.children.push({
            id: 'task_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
            name,
            desc,
            type: 'single',
            priority: 5,
            difficulty: subtaskDifficulty,
            timeScore: timeToScore(30),
            image: '',
            duration: { estimated: 30, actual: null },
            deadline: null
          });
          return true;
        }
        if (node.children) {
          for (const child of node.children) {
            if (findAndConvert(child, targetName)) return true;
          }
        }
        return false;
      }

      findAndConvert(tree, task.name);
      await saveTasksTreeWithRecovery(tree);
      close();
      if (typeof onSaved === 'function') onSaved();
    } catch (err) {
      saving = false;
      console.error('Не удалось сохранить подзадачу', err);
      alert(saveErrorMessage(err, 'подзадачу'));
    }
  }

  saveBtn.addEventListener('click', handleSave);
  saveBtn.addEventListener('touchend', handleSave, { passive: false });
}
