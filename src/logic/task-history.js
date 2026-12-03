const TASK_EVENT_TYPES = new Set(['timer', 'defer', 'skip']);

function median(values) {
  if (!values.length) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2) return sorted[middle];
  return Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

export function buildTaskHistory(taskId, log, activity, options = {}) {
  const id = String(taskId);
  const limit = Math.max(1, Number(options.limit) || 80);
  const events = [];

  for (const entry of Array.isArray(log) ? log : []) {
    if (!entry || String(entry.taskId) !== id) continue;
    const at = Number(entry.completedAt);
    if (!Number.isFinite(at)) continue;
    events.push({
      at,
      type: 'complete',
      actualMinutes: Number.isFinite(Number(entry.actualMinutes))
        ? Number(entry.actualMinutes)
        : null,
      difficulty: Number.isFinite(Number(entry.difficulty))
        ? Number(entry.difficulty)
        : null
    });
  }

  for (const entry of Array.isArray(activity) ? activity : []) {
    if (!entry || String(entry.id) !== id) continue;
    if (!TASK_EVENT_TYPES.has(entry.type)) continue;
    const at = Number(entry.at);
    if (!Number.isFinite(at)) continue;
    events.push({
      at,
      type: entry.type,
      mode: entry.mode || '',
      reason: entry.reason || ''
    });
  }

  events.sort((a, b) => b.at - a.at);
  const completions = events.filter(event => event.type === 'complete');
  const actualMinutes = completions
    .map(event => event.actualMinutes)
    .filter(value => Number.isFinite(value) && value > 0)
    .slice(0, 10);

  return {
    events: events.slice(0, limit),
    stats: {
      completions: completions.length,
      lastCompletedAt: completions[0] ? completions[0].at : null,
      averageActualMinutes: median(actualMinutes),
      lastActualMinutes: actualMinutes.length ? actualMinutes[0] : null
    }
  };
}
