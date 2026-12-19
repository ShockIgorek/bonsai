import {
  getNaturalGapMinutes,
  getRecoveryMinutes,
  getLastCompletionAt
} from './recovery.js';
import { getTaskCreatedAt } from './task-frequency.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

export const SMART_ORDER_WEIGHTS = Object.freeze({
  importance: 0.45,
  due: 0.35,
  discovery: 0.2
});

const NEW_TASK_DAYS = 14;
const FORGOTTEN_MIN_DAYS = 7;

function clamp(value, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return min;
  return Math.max(min, Math.min(max, number));
}

function round(value, decimals = 1) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function completionTimes(task) {
  const history = Array.isArray(task && task.completionHistory) ? task.completionHistory : [];
  return history
    .map(entry => Number(entry && entry.at))
    .filter(value => Number.isFinite(value) && value > 0);
}

/**
 * Обычный ритм задачи. Если истории мало — берём интервал,
 * а затем примерное восстановление.
 */
function getRhythmMinutes(task) {
  const natural = getNaturalGapMinutes(task);
  if (Number.isFinite(natural) && natural > 0) return natural;

  const interval = Number(task && task.interval && task.interval.totalMinutes);
  if (Number.isFinite(interval) && interval > 0) return interval;

  return getRecoveryMinutes(task);
}

/**
 * «Умный порядок» (Ритм):
 * важность + назревание + новые/забытые задачи.
 *
 * Задача, которую только что выполнили, получает 0 за назревание и
 * 0 за новизну — она не застревает наверху и не крутит один и тот же цикл.
 * Новые и давно не выполненные задачи получают бонус discovery.
 */
export function getSmartOrder(task, options = {}) {
  const now = Number.isFinite(Number(options.now)) ? Number(options.now) : Date.now();
  const importance = clamp(
    options.importance !== undefined ? options.importance : (task && task.priority),
    0,
    10
  );

  const times = completionTimes(task);
  const completions = times.length;
  const lastCompletedAt = getLastCompletionAt(task);
  const createdAt = getTaskCreatedAt(task);
  const rhythmMinutes = getRhythmMinutes(task);
  const rhythmMs = Math.max(MINUTE_MS, rhythmMinutes * MINUTE_MS);

  let due;
  if (!completions || lastCompletedAt === null) {
    // Новая задача без истории считается готовой к предложению.
    due = 8;
  } else {
    const ageMs = Math.max(0, now - lastCompletedAt);
    const rawDue = clamp((ageMs / rhythmMs) * 10, 0, 10);
    // Мало истории — не доверяем ритму полностью, но недавно
    // выполненная задача всё равно остаётся с нулём.
    const confidence = Math.min(1, completions / 5);
    due = rawDue * (0.6 + 0.4 * confidence);
  }

  let discovery = 0;
  let isNew = false;
  let isForgotten = false;

  if (!completions) {
    discovery = 10;
    if (createdAt) {
      const ageDays = Math.max(0, (now - createdAt) / DAY_MS);
      isNew = ageDays <= NEW_TASK_DAYS;
      isForgotten = !isNew;
    }
  } else if (lastCompletedAt !== null) {
    const ageMs = Math.max(0, now - lastCompletedAt);
    const ageDays = ageMs / DAY_MS;
    const forgotten = ageDays >= FORGOTTEN_MIN_DAYS && ageMs >= rhythmMs * 2;
    if (forgotten) {
      isForgotten = true;
      discovery = 8;
    }
  }

  const score = round(
    importance * SMART_ORDER_WEIGHTS.importance
    + due * SMART_ORDER_WEIGHTS.due
    + discovery * SMART_ORDER_WEIGHTS.discovery,
    1
  );

  return {
    score,
    importance: round(importance),
    due: round(due),
    discovery: round(discovery),
    rhythmMinutes: Math.round(rhythmMinutes),
    completions,
    lastCompletedAt,
    createdAt,
    isNew,
    isForgotten
  };
}
