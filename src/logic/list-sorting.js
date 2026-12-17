import { getIntervalMinutes, getEffectiveDifficulty } from './cyclic-schedule.js';
import {
  formatTaskDuration,
  formatInterval,
  formatShortDateTime,
  getTaskDurationMinutes
} from '../utils/format-time.js';

export const SORT_OPTIONS = [
  { id: 'importance-desc', label: 'Важность: высокие → низкие', key: 'importance', dir: -1 },
  { id: 'importance-asc', label: 'Важность: низкие → высокие', key: 'importance', dir: 1 },
  { id: 'time-asc', label: 'Скорость: быстрые → медленные', key: 'time', dir: 1 },
  { id: 'time-desc', label: 'Скорость: медленные → быстрые', key: 'time', dir: -1 },
  { id: 'difficulty-asc', label: 'Сложность: лёгкие → сложные', key: 'difficulty', dir: 1 },
  { id: 'difficulty-desc', label: 'Сложность: сложные → лёгкие', key: 'difficulty', dir: -1 },
  { id: 'interval-asc', label: 'Интервал: короткий → длинный', key: 'interval', dir: 1 },
  { id: 'interval-desc', label: 'Интервал: длинный → короткий', key: 'interval', dir: -1 },
  { id: 'completions-desc', label: 'Выполнения: часто → редко', key: 'completions', dir: -1 },
  { id: 'completions-asc', label: 'Выполнения: редко → часто', key: 'completions', dir: 1 },
  { id: 'deadline-asc', label: 'Дедлайн: близкие → далёкие', key: 'deadline', dir: 1 },
  { id: 'deadline-desc', label: 'Дедлайн: далёкие → близкие', key: 'deadline', dir: -1 },
  { id: 'name-asc', label: 'Имя: А → Я', key: 'name', dir: 1 },
  { id: 'name-desc', label: 'Имя: Я → А', key: 'name', dir: -1 }
];

export const METRIC_LABELS = {
  importance: 'важность',
  time: 'время',
  difficulty: 'сложность',
  completions: 'выполнения',
  interval: 'интервал',
  deadline: 'дедлайн',
  name: ''
};

export function getDeadlineTimestamp(task) {
  if (!task.deadline) return null;
  const raw = String(task.deadline);
  const value = raw.length === 10
    ? new Date(`${raw}T23:59:59`).getTime()
    : new Date(raw).getTime();
  return Number.isFinite(value) ? value : null;
}

/**
 * Числовое значение метрики для сортировки.
 * null — задача не участвует в этой метрике и уходит в конец.
 */
export function getMetricValue(task, key, resolver) {
  if (key === 'importance') return resolver.resolve(task.id);
  if (key === 'time') {
    const minutes = getTaskDurationMinutes(task.duration);
    return Number.isFinite(minutes) ? minutes : null;
  }
  if (key === 'difficulty') {
    return getEffectiveDifficulty(task);
  }
  if (key === 'interval') {
    const minutes = getIntervalMinutes(task);
    return minutes > 0 ? minutes : null;
  }
  if (key === 'completions') {
    return Array.isArray(task.completionHistory) ? task.completionHistory.length : 0;
  }
  if (key === 'deadline') return getDeadlineTimestamp(task);
  if (key === 'name') return task.name;
  return null;
}

function compareValues(a, b, dir, key) {
  const aMissing = a === null || a === undefined || (key !== 'name' && !Number.isFinite(a));
  const bMissing = b === null || b === undefined || (key !== 'name' && !Number.isFinite(b));

  if (aMissing && bMissing) return 0;
  if (aMissing) return 1;
  if (bMissing) return -1;

  if (key === 'name') return String(a).localeCompare(String(b), 'ru') * dir;
  return (a - b) * dir;
}

export function sortTasks(tasks, sort, resolver) {
  return tasks.slice().sort((a, b) => {
    const cmp = compareValues(
      getMetricValue(a, sort.key, resolver),
      getMetricValue(b, sort.key, resolver),
      sort.dir,
      sort.key
    );
    if (cmp) return cmp;

    const byImportance = resolver.resolve(b.id) - resolver.resolve(a.id);
    if (byImportance) return byImportance;
    return a.name.localeCompare(b.name, 'ru');
  });
}

export function formatMetricValue(task, key) {
  if (key === 'importance') return Number(task.priority || 0).toFixed(1);
  if (key === 'time') return formatTaskDuration(task.duration);
  if (key === 'difficulty') return getEffectiveDifficulty(task).toFixed(1);
  if (key === 'interval') {
    const minutes = getIntervalMinutes(task);
    return minutes > 0 ? formatInterval(minutes) : '—';
  }
  if (key === 'completions') {
    return String(Array.isArray(task.completionHistory) ? task.completionHistory.length : 0);
  }
  if (key === 'deadline') {
    const value = getDeadlineTimestamp(task);
    return value ? formatShortDateTime(value) : '—';
  }
  return '';
}

export function formatAverage(value, key) {
  if (value === null || value === undefined) return '—';
  if (key === 'importance' || key === 'difficulty') return value.toFixed(1);
  if (key === 'time') return formatTaskDuration({ estimated: Math.round(value) });
  if (key === 'interval') return formatInterval(Math.round(value));
  if (key === 'completions') return String(Math.round(value));
  if (key === 'deadline') return formatShortDateTime(value);
  return '';
}

function getTopGroup(task, nav) {
  let node = nav.byId.get(task.id);
  if (!node) return { id: '__root-tasks', name: 'Без папки', path: [] };

  while (node.parentId && node.parentId !== nav.rootId) {
    node = nav.byId.get(node.parentId);
  }

  if (!node || node.isLeaf) {
    const root = nav.byId.get(nav.rootId);
    return {
      id: '__root-tasks',
      name: 'Без папки',
      path: root ? root.path : []
    };
  }

  return { id: node.id, name: node.name, path: node.path };
}

function averageMetric(tasks, sort, resolver) {
  if (sort.key === 'name') return null;

  const values = tasks
    .map(task => getMetricValue(task, sort.key, resolver))
    .filter(value => value !== null && value !== undefined && Number.isFinite(value));

  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}


/**
 * Полная вложенность папок для режима «Средние по папкам».
 * Папки сортируются по среднему всех задач внутри, задачи внутри папки —
 * по выбранному критерию. Пустые папки не показываются.
 */
export function buildFolderTree(tasks, sort, resolver, nav) {
  const byParent = new Map();
  for (const task of tasks) {
    const parentId = task.parentId;
    if (!byParent.has(parentId)) byParent.set(parentId, []);
    byParent.get(parentId).push(task);
  }

  function buildFolder(folder) {
    if (!folder || folder.isLeaf) return null;

    const directTasks = byParent.get(folder.id) || [];
    const children = (folder.childIds || [])
      .map(id => buildFolder(nav.byId.get(id)))
      .filter(Boolean);

    const allTasks = [
      ...directTasks,
      ...children.flatMap(child => child.allTasks)
    ];

    if (!allTasks.length) return null;

    children.sort((a, b) => {
      const cmp = compareValues(a.average, b.average, sort.dir, sort.key);
      if (cmp) return cmp;
      return a.name.localeCompare(b.name, 'ru');
    });

    return {
      id: folder.id,
      name: folder.name,
      path: folder.path,
      tasks: sortTasks(directTasks, sort, resolver),
      children,
      average: averageMetric(allTasks, sort, resolver),
      allTasks
    };
  }

  const root = nav.byId.get(nav.rootId);
  const folders = (root && root.childIds || [])
    .map(id => buildFolder(nav.byId.get(id)))
    .filter(Boolean);

  folders.sort((a, b) => {
    const cmp = compareValues(a.average, b.average, sort.dir, sort.key);
    if (cmp) return cmp;
    return a.name.localeCompare(b.name, 'ru');
  });

  const rootTasks = sortTasks(byParent.get(nav.rootId) || [], sort, resolver);

  return { rootTasks, folders };
}
export function buildGroups(tasks, sort, resolver, nav) {
  const map = new Map();

  for (const task of tasks) {
    const group = getTopGroup(task, nav);
    if (!map.has(group.id)) map.set(group.id, { ...group, tasks: [] });
    map.get(group.id).tasks.push(task);
  }

  return Array.from(map.values())
    .map(group => ({
      ...group,
      tasks: sortTasks(group.tasks, sort, resolver),
      average: averageMetric(group.tasks, sort, resolver)
    }))
    .sort((a, b) => {
      const cmp = compareValues(a.average, b.average, sort.dir, sort.key);
      if (cmp) return cmp;
      return a.name.localeCompare(b.name, 'ru');
    });
}
