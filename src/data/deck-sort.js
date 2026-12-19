import { getActivityById, updateActivity } from './activities-store.js';

const KEY = 'bonsai-deck-sort';

export const DECK_METRICS = ['importance', 'time', 'difficulty', 'frequency', 'completions', 'smart'];
export const DECK_ORDERS = ['desc', 'asc'];

export const DECK_SORT_GROUPS = [
  {
    metric: 'importance',
    title: 'Важность',
    options: [
      { order: 'desc', label: 'важные → неважные' },
      { order: 'asc', label: 'неважные → важные' }
    ]
  },
  {
    metric: 'time',
    title: 'Время',
    options: [
      { order: 'asc', label: 'короткие → длинные' },
      { order: 'desc', label: 'длинные → короткие' }
    ]
  },
  {
    metric: 'difficulty',
    title: 'Сложность',
    options: [
      { order: 'asc', label: 'простые → сложные' },
      { order: 'desc', label: 'сложные → простые' }
    ]
  },
  {
    metric: 'frequency',
    title: 'Частота',
    options: [
      { order: 'desc', label: 'частые → редкие' },
      { order: 'asc', label: 'редкие → частые' }
    ]
  },
  {
    metric: 'completions',
    title: 'Выполнения',
    options: [
      { order: 'desc', label: 'часто → редко' },
      { order: 'asc', label: 'редко → часто' }
    ]
  },
  {
    metric: 'smart',
    title: 'Ритм',
    options: [
      { order: 'desc', label: 'новые и забытые → недавние' },
      { order: 'asc', label: 'недавние → новые и забытые' }
    ]
  }
];

export const DECK_SORT_DEFAULT = Object.freeze({
  metric: 'importance',
  order: 'desc'
});

function normalize(value) {
  if (!value || typeof value !== 'object') return { ...DECK_SORT_DEFAULT };

  const metric = DECK_METRICS.includes(value.metric)
    ? value.metric
    : DECK_SORT_DEFAULT.metric;
  const order = DECK_ORDERS.includes(value.order)
    ? value.order
    : DECK_SORT_DEFAULT.order;

  return { metric, order };
}

/**
 * Чем сортируется колода. Одна настройка на устройство:
 * важность, время или сложность, в любую сторону.
 */
export function getDeckSort() {
  try {
    const raw = localStorage.getItem(KEY);
    return normalize(raw ? JSON.parse(raw) : null);
  } catch (err) {
    return { ...DECK_SORT_DEFAULT };
  }
}

export function setDeckSort(value) {
  const next = normalize(value);
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

/**
 * Приводит значение метрики к «чем больше, тем выше».
 * order = desc — большие значения вперёд, asc — маленькие.
 */
export function deckSortKey(value, order) {
  const number = Number(value);
  const safe = Number.isFinite(number) ? Math.max(0, Math.min(10, number)) : 5;
  return order === 'asc' ? 10 - safe : safe;
}

/**
 * Сортировка колоды для конкретного занятия (настроения).
 * Своя у каждого, общая настройка остаётся запасной для старых данных.
 */
export function getActivityDeckSort(activityId) {
  const activity = activityId ? getActivityById(activityId) : null;
  if (activity && activity.deckSort) return normalize(activity.deckSort);
  return getDeckSort();
}

export function setActivityDeckSort(activityId, value) {
  const next = normalize(value);
  if (!activityId) return setDeckSort(next);

  const updated = updateActivity(activityId, { deckSort: next });
  if (!updated) return setDeckSort(next);
  return next;
}

/**
 * Делит колоду на две части: задачи выбранного настроения, затем остальные.
 * Внутри каждой части порядок задаёт переданный счётчик.
 */
export function orderByMood(entries, score) {
  return entries.slice().sort((a, b) => {
    if (a.tagged !== b.tagged) return a.tagged ? -1 : 1;
    return score(b) - score(a);
  });
}
