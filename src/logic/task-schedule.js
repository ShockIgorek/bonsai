// Расписание циклических задач: интервал или квота за период.
// Квота живёт сессиями: первая отметка открывает сессию,
// дедлайн считается от неё, после закрытия квоты задача ждёт дедлайн.

import { formatInterval } from '../utils/format-time.js';

export const WAKE_INACTIVITY_MS = 4 * 60 * 60 * 1000;
export const WAKE_GRACE_MS = 6 * 60 * 60 * 1000;
export const QUOTA_PERIODS = ['day', 'week', 'month', 'custom'];
export const QUOTA_MIN_GAP_MODES = ['time', 'percent'];

const MINUTE_MS = 60 * 1000;
const DAY_MINUTES = 24 * 60;
const WEEK_MINUTES = 7 * DAY_MINUTES;
const MONTH_APPROX_MINUTES = 30 * DAY_MINUTES;

function plural(count, one, few, many) {
  const value = Math.abs(Math.trunc(Number(count) || 0)) % 100;
  const last = value % 10;

  if (value > 10 && value < 20) return many;
  if (last === 1) return one;
  if (last >= 2 && last <= 4) return few;
  return many;
}

function normalizeMinGap(raw) {
  if (!raw || typeof raw !== 'object') {
    return { mode: 'time', value: 0 };
  }

  const mode = QUOTA_MIN_GAP_MODES.includes(raw.mode) ? raw.mode : 'time';
  const value = Math.max(0, Number(raw.value) || 0);

  return {
    mode,
    value: mode === 'percent'
      ? Math.min(100, Math.round(value * 10) / 10)
      : Math.round(value)
  };
}

/**
 * Нормализованная конфигурация квоты или null.
 */
export function getQuota(task) {
  const raw = task && task.quota;
  if (!raw || typeof raw !== 'object') return null;

  const count = Math.max(1, Math.min(99, Math.floor(Number(raw.count) || 1)));
  const period = QUOTA_PERIODS.includes(raw.period) ? raw.period : 'day';
  const periodMinutes = period === 'custom'
    ? Math.max(1, Math.min(525600, Math.floor(Number(raw.periodMinutes) || 1)))
    : null;
  const sessionStartedAt = Number(raw.sessionStartedAt) > 0
    ? Number(raw.sessionStartedAt)
    : null;
  const sessionDeadline = Number(raw.sessionDeadline) > 0
    ? Number(raw.sessionDeadline)
    : null;

  return {
    count,
    period,
    periodMinutes,
    minGap: normalizeMinGap(raw.minGap),
    sessionStartedAt,
    sessionDeadline
  };
}

export function isQuotaTask(task) {
  return !!getQuota(task);
}

export function getQuotaPeriodMinutes(quota) {
  const config = quota || {};
  if (config.period === 'week') return WEEK_MINUTES;
  if (config.period === 'month') return MONTH_APPROX_MINUTES;
  if (config.period === 'custom') return Math.max(1, config.periodMinutes || 1);
  return DAY_MINUTES;
}

export function getQuotaPeriodLabel(quota) {
  const config = quota || {};
  if (config.period === 'week') return 'неделю';
  if (config.period === 'month') return 'месяц';
  if (config.period === 'custom') return formatInterval(Math.max(1, config.periodMinutes || 1));
  return 'день';
}

export function getQuotaSummary(quota) {
  const config = quota || {};
  const count = Math.max(1, config.count || 1);

  if (config.period === 'week') return `${count} ${plural(count, 'раз', 'раза', 'раз')} в неделю`;
  if (config.period === 'month') return `${count} ${plural(count, 'раз', 'раза', 'раз')} в месяц`;
  if (config.period === 'custom') {
    return `${count} ${plural(count, 'раз', 'раза', 'раз')} за ${formatInterval(Math.max(1, config.periodMinutes || 1))}`;
  }
  return `${count} ${plural(count, 'раз', 'раза', 'раз')} в день`;
}

function addMonths(timestamp, months) {
  const date = new Date(timestamp);
  const day = date.getDate();
  const target = new Date(
    date.getFullYear(),
    date.getMonth() + months,
    1,
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
    date.getMilliseconds()
  );
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, lastDay));
  return target.getTime();
}

/**
 * Дедлайн сессии квоты, если она начнётся в startAt.
 * Месяц — календарный: 29 января → 28 февраля.
 */
export function getQuotaDeadline(startAt, quota) {
  const config = quota || {};
  const start = Number(startAt);
  if (!Number.isFinite(start)) return null;

  if (config.period === 'month') {
    return addMonths(start, 1);
  }

  return start + getQuotaPeriodMinutes(config) * MINUTE_MS;
}

export function getQuotaPeriodMs(quota, startAt = Date.now()) {
  const deadline = getQuotaDeadline(startAt, quota);
  return deadline ? Math.max(1, deadline - startAt) : 1;
}

export function getQuotaMinGapMs(quota, sessionStartAt) {
  const config = quota || {};
  const minGap = config.minGap || { mode: 'time', value: 0 };

  if (minGap.mode === 'percent') {
    return getQuotaPeriodMs(config, sessionStartAt) * (minGap.value / 100);
  }

  return Math.max(0, minGap.value) * MINUTE_MS;
}

export function getMaxMinGapMinutes(quota) {
  const config = quota || {};
  const count = Math.max(1, config.count || 1);
  return getQuotaPeriodMinutes(config) / count;
}

/**
 * Проверка минимального интервала: он не может быть больше
 * среднего шага периода (период / количество).
 */
export function validateQuotaMinGap(quota, minGap) {
  const config = quota || {};
  const count = Math.max(1, config.count || 1);
  const maxMinutes = getMaxMinGapMinutes(config);
  const maxPercent = 100 / count;
  const value = Math.max(0, Number(minGap && minGap.value) || 0);
  const mode = minGap && minGap.mode === 'percent' ? 'percent' : 'time';

  if (value <= 0) {
    return { ok: true, maxMinutes, maxPercent, message: '' };
  }

  if (mode === 'percent' && value > maxPercent + 1e-9) {
    return {
      ok: false,
      maxMinutes,
      maxPercent,
      message: `Не больше ${maxPercent.toFixed(1)} % от периода`
    };
  }

  if (mode === 'time' && value > maxMinutes + 1e-9) {
    return {
      ok: false,
      maxMinutes,
      maxPercent,
      message: `Не больше ${formatInterval(Math.floor(maxMinutes))} (${maxPercent.toFixed(1)} %)`
    };
  }

  return { ok: true, maxMinutes, maxPercent, message: '' };
}

function countHistoryEntries(task, startedAt, deadline) {
  const history = Array.isArray(task && task.completionHistory) ? task.completionHistory : [];
  return history.filter(item => {
    const at = Number(item && item.at);
    return Number.isFinite(at) && at >= startedAt && at < deadline;
  });
}

function getLastCompletionAt(task, now) {
  const history = Array.isArray(task && task.completionHistory) ? task.completionHistory : [];
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const at = Number(history[index] && history[index].at);
    if (Number.isFinite(at) && at <= now) return at;
  }
  return null;
}

/**
 * Состояние текущей сессии квоты.
 * Нет активной сессии — completed = 0, deadline = null.
 */
export function getQuotaSessionState(task, now = Date.now()) {
  const quota = getQuota(task);
  if (!quota) return null;

  // Минимальный интервал действует и на стыке сессий: если прошлая
  // отметка была недавно, новая сессия не открывается раньше срока.
  const anyLastCompletedAt = getLastCompletionAt(task, now);
  const baseMinGapMs = anyLastCompletedAt
    ? getQuotaMinGapMs(quota, anyLastCompletedAt)
    : 0;
  const baseMinGapRemainingMs = anyLastCompletedAt
    ? Math.max(0, anyLastCompletedAt + baseMinGapMs - now)
    : 0;

  const base = {
    quota,
    count: quota.count,
    completed: 0,
    remaining: quota.count,
    active: false,
    expired: false,
    isDone: false,
    canComplete: baseMinGapRemainingMs <= 0,
    deadline: null,
    startedAt: null,
    minGapMs: baseMinGapMs,
    minGapRemainingMs: baseMinGapRemainingMs,
    lastCompletedAt: anyLastCompletedAt
  };

  const startedAt = quota.sessionStartedAt;
  const deadline = quota.sessionDeadline;

  if (!startedAt || !deadline) {
    return base;
  }

  if (now >= deadline) {
    return {
      ...base,
      expired: true,
      deadline,
      startedAt
    };
  }

  const entries = countHistoryEntries(task, startedAt, deadline);
  const completed = Math.min(quota.count, entries.length);
  const isDone = completed >= quota.count;
  const minGapMs = getQuotaMinGapMs(quota, startedAt);
  const minGapRemainingMs = isDone || !anyLastCompletedAt
    ? 0
    : Math.max(0, anyLastCompletedAt + minGapMs - now);

  return {
    ...base,
    active: true,
    completed,
    remaining: Math.max(0, quota.count - completed),
    isDone,
    canComplete: !isDone && minGapRemainingMs <= 0,
    deadline,
    startedAt,
    minGapMs,
    minGapRemainingMs,
    lastCompletedAt: anyLastCompletedAt
  };
}

/**
 * Открывает новую сессию квоты, если текущая ещё не начата или уже истекла.
 * Мутирует task.quota.
 */
export function ensureQuotaSession(task, now = Date.now()) {
  const quota = getQuota(task);
  if (!quota) return null;

  const state = getQuotaSessionState(task, now);
  if (state.active) return quota;

  const next = {
    ...(task.quota || {}),
    sessionStartedAt: now,
    sessionDeadline: getQuotaDeadline(now, quota)
  };
  task.quota = next;
  return next;
}

export function clearQuotaSession(task) {
  if (!task || !task.quota) return;
  task.quota.sessionStartedAt = null;
  task.quota.sessionDeadline = null;
}

/**
 * Прогресс-бар квоты. Для count <= max — ровно count сегментов,
 * иначе max сегментов и дробное заполнение.
 */
export function getQuotaBarSegments(state, max = 10) {
  if (!state) return [];

  const count = Math.max(1, state.count || 1);
  const completed = Math.max(0, Math.min(count, state.completed || 0));
  const segments = Math.min(max, count);
  const result = [];

  if (count <= max) {
    for (let index = 0; index < count; index += 1) {
      result.push(index < completed ? 'full' : 'empty');
    }
    return result;
  }

  const ratio = completed / count;
  for (let index = 0; index < segments; index += 1) {
    const start = index / segments;
    const end = (index + 1) / segments;
    if (ratio >= end - 1e-9) result.push('full');
    else if (ratio > start) result.push('partial');
    else result.push('empty');
  }
  return result;
}

/**
 * Выполнения внутри активной сессии квоты, по порядку.
 */
export function getQuotaSessionEntries(task, now = Date.now()) {
  const state = getQuotaSessionState(task, now);
  if (!state || !state.active || !state.startedAt || !state.deadline) return [];

  return countHistoryEntries(task, state.startedAt, state.deadline)
    .slice()
    .sort((a, b) => Number(a.at) - Number(b.at));
}

/**
 * Сегменты квоты вместе с датами выполнений.
 * Для сегмента-корзины берём последнее выполнение внутри неё.
 */
export function getQuotaProgressSegmentEntries(task, now = Date.now()) {
  const state = getQuotaSessionState(task, now);
  if (!state) return [];

  const statuses = getQuotaBarSegments(state);
  if (!statuses.length) return [];

  const entries = getQuotaSessionEntries(task, now);
  const count = state.count;
  const completed = Math.min(state.completed || 0, count);

  return statuses.map((status, index) => {
    if (status === 'empty') return { status, at: null };

    let at = null;

    if (count <= statuses.length) {
      const entry = entries[index];
      if (entry) at = Number(entry.at) || null;
    } else {
      const bucketStart = Math.floor((index * count) / statuses.length);
      const bucketEnd = Math.floor(((index + 1) * count) / statuses.length);
      const lastIndex = Math.min(completed, bucketEnd) - 1;

      if (lastIndex >= bucketStart && entries[lastIndex]) {
        at = Number(entries[lastIndex].at) || null;
      }
    }

    return { status, at };
  });
}

/**
 * Человекочитаемое описание расписания задачи.
 */
export function getScheduleSummary(task) {
  const quota = getQuota(task);
  if (quota) {
    const parts = [getQuotaSummary(quota)];
    const minGap = quota.minGap || { mode: 'time', value: 0 };

    if (minGap.value > 0) {
      parts.push(minGap.mode === 'percent'
        ? `не чаще ${minGap.value} % периода`
        : `не чаще ${formatInterval(minGap.value)}`);
    }

    return parts.join(' · ');
  }

  const minutes = Number(task && task.interval && task.interval.totalMinutes);
  if (!Number.isFinite(minutes) || minutes <= 0) return 'Расписание не задано';
  return `каждые ${formatInterval(minutes)}`;
}
