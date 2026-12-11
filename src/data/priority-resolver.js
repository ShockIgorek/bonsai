/**
 * Приоритет (важность) задачи: число 0..10, заданное вручную.
 * У папки — среднее по детям.
 *
 * Настроения больше не задают своих приоритетов: калибровка удалена.
 */
export function createPriorityResolver(nav) {
  const cache = new Map();

  function resolve(taskId) {
    if (cache.has(taskId)) return cache.get(taskId);

    const task = nav.byId.get(taskId);
    if (!task) return 5;

    let value;
    if (task.isLeaf) {
      value = Number(task.priority);
      if (!Number.isFinite(value)) value = 5;
    } else {
      const children = task.childIds.map(id => resolve(id));
      value = children.length
        ? children.reduce((sum, childValue) => sum + childValue, 0) / children.length
        : 5;
    }

    const rounded = Math.round(value * 10) / 10;
    cache.set(taskId, rounded);
    return rounded;
  }

  function source() {
    return 'base';
  }

  return { resolve, source };
}
