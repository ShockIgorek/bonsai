import { ICONS } from '../utils/icons.js';
import { formatTaskDuration } from '../utils/format-time.js';
import { imageAttrs } from '../utils/image-src.js';

function comparisonsLabel(value) {
  const count = Number(value) || 0;
  const mod10 = count % 10;
  const mod100 = count % 100;

  if (mod10 === 1 && mod100 !== 11) return `${count} сравнение`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} сравнения`;
  }
  return `${count} сравнений`;
}

export function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function renderMetric(task, dimension) {
  if (!dimension) return '';
  if (dimension === 'time' && task.timeEligible === false) return '';

  let label = '';
  let value = '';
  let source = '';
  let sourceClass = '';

  if (dimension === 'importance') {
    const importance = Number(task.values && task.values.importance);
    label = 'Важность';
    value = `${Number.isFinite(importance) ? importance.toFixed(1) : '5.0'} / 10`;
  }

  if (dimension === 'time') {
    label = 'Время';
    value = formatTaskDuration(task.timeIsActual
      ? { actual: task.timeMinutes, estimated: task.timeMinutes }
      : { estimated: task.timeMinutes });
    source = task.timeIsActual ? 'факт' : (task.timeCalibrated ? 'калибровка' : 'оценка');
    sourceClass = task.timeIsActual ? 'is-fact' : (task.timeCalibrated ? 'is-calibrated' : 'is-estimate');
  }

  if (dimension === 'difficulty') {
    label = 'Сложность';
    value = `${Number(task.difficulty || 0).toFixed(1)} / 10`;
    source = task.difficultyIsActual ? 'факт' : (task.difficultyCalibrated ? 'калибровка' : 'оценка');
    sourceClass = task.difficultyIsActual ? 'is-fact' : (task.difficultyCalibrated ? 'is-calibrated' : 'is-estimate');
  }

  if (dimension === 'clock') {
    const minutes = ((Math.round(Number(task.clockMinutes) || 720) % 1440) + 1440) % 1440;
    label = 'Обычно';
    value = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
    source = task.clockSource === 'fact'
      ? 'факт'
      : (task.clockSource === 'calibration' ? 'калибровка' : 'оценка');
    sourceClass = task.clockSource === 'fact'
      ? 'is-fact'
      : (task.clockSource === 'calibration' ? 'is-calibrated' : 'is-estimate');
  }

  if (!value) return '';

  return `
    <span class="priority-task-metric">
      <span class="priority-task-metric-label">${escapeHtml(label)}</span>
      <span class="priority-task-metric-value">${escapeHtml(value)}</span>
      ${source ? `<span class="priority-task-metric-source ${sourceClass}">${source}</span>` : ''}
    </span>
  `;
}

/**
 * Общая разметка карточки задачи для теста и диалога +/-:
 * картинка/заглушка + название, путь, описание и метрика текущего вопроса.
 */
export function renderPriorityTaskContent(task, { dimension = null } = {}) {
  return `
    <span class="priority-task-media">
      ${task.image
        ? `<img ${imageAttrs(task.image)} alt="" loading="lazy" draggable="false" />`
        : `<button class="priority-photo-add" type="button" data-photo-add="${escapeHtml(task.id)}" aria-label="Добавить фото">${ICONS.plus}</button>`}
    </span>
    <span class="priority-task-body">
      <span class="priority-task-name">${escapeHtml(task.name)}${task.parentName && !task.parentIsRoot
        ? ` <span class="priority-task-parent">(${escapeHtml(task.parentName)})</span>`
        : ''}</span>
      ${task.desc ? `<span class="priority-task-desc">${escapeHtml(task.desc)}</span>` : ''}
      <span class="priority-task-count">${comparisonsLabel(task.calibrationCount)}</span>
      ${renderMetric(task, dimension)}
    </span>
  `;
}
