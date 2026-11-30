/**
 * Активный таймер поднимает задачу в начало колоды,
 * таймеры на паузе идут сразу после него.
 */
export function buildTimerPriority(timers) {
  const running = new Set();
  const paused = new Set();

  for (const timer of timers || []) {
    if (!timer || !timer.taskId) continue;
    const id = String(timer.taskId);
    if (timer.isPaused) paused.add(id);
    else running.add(id);
  }

  return { running, paused };
}

export function timerPriorityBoost(taskId, priority) {
  const id = String(taskId);
  if (priority && priority.running && priority.running.has(id)) return 2000;
  if (priority && priority.paused && priority.paused.has(id)) return 1000;
  return 0;
}
