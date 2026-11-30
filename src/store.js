import { getEffectiveDifficulty } from './logic/cyclic-schedule.js';
import { getAverageActualMinutes } from './logic/task-time.js';
import { timeToScore } from './logic/task-metrics.js';
import { isQuotaTask } from './logic/task-schedule.js';

export function buildNavIndex(root) {
  const byId = new Map();
  let counter = 0;

  function walk(node, parentId, path) {
    // Используем сохранённый id, если есть; иначе генерируем (для старых данных)
    const id = node.id || `n${++counter}`;
    const fullPath = [...path, node.name];
    const isLeaf = !node.children || node.children.length === 0;
    const quotaTask = isQuotaTask(node);
    // У задач с квотой время не спрашивается и не влияет на сортировку.
    const actualAverage = quotaTask ? null : getAverageActualMinutes(node);
    const duration = quotaTask
      ? { estimated: null, actual: null }
      : (actualAverage !== null
        ? { ...(node.duration || { estimated: null, actual: null }), actual: actualAverage }
        : (node.duration || { estimated: null, actual: null }));
    const sortTimeScore = !quotaTask && actualAverage === null && node.sortTimeScore !== undefined && node.sortTimeScore !== null
      ? Number(node.sortTimeScore)
      : null;
    
    byId.set(id, {
      id,
      name: node.name,
      desc: node.desc || '',
      image: node.image || '',
      type: node.type || (node.interval && Number(node.interval.totalMinutes) > 0 ? 'cyclic' : 'single'),
      priority: node.priority !== undefined ? node.priority : 5.0,
      difficulty: Number.isFinite(Number(node.difficulty)) ? Number(node.difficulty) : 5.0,
      effectiveDifficulty: getEffectiveDifficulty(node),
      timeScore: quotaTask
        ? 5.0
        : (actualAverage !== null
          ? timeToScore(actualAverage)
          : (node.timeScore !== undefined ? node.timeScore : 5.0)),
      sortTimeScore,
      duration,
      difficultyCalibrated: !!node.difficultyCalibrated,
      deadline: node.deadline || null,
      interval: node.interval || null,
      quota: node.quota || null,
      completionHistory: Array.isArray(node.completionHistory) ? node.completionHistory : [],
      series: node.series || 0,
      ref: node,
      parentId,
      path: fullPath,
      isLeaf,
      childIds: isLeaf ? [] : node.children.map(() => null)
    });
    
    if (!isLeaf) {
      node.children.forEach((child, i) => {
        const childId = walk(child, id, fullPath);
        byId.get(id).childIds[i] = childId;
      });
    }
    return id;
  }

  const rootId = walk(root, null, []);
  
  return {
    byId,
    rootId,
    currentId: rootId,
    get current() { return this.byId.get(this.currentId); },
    get children() {
      const node = this.byId.get(this.currentId);
      return node ? node.childIds.map(id => this.byId.get(id)) : [];
    },
    get breadcrumbs() { return this.current ? this.current.path : []; }
  };
}
