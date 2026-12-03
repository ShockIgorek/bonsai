const SAMPLE_SIZE = 10;

function median(values) {
  if (!values.length) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2) return sorted[middle];
  return Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

export function getNaturalCompletionGap(log, taskId) {
  if (!taskId) return null;
  const id = String(taskId);
  const entries = (Array.isArray(log) ? log : [])
    .filter(entry => entry && entry.taskId && Number.isFinite(Number(entry.completedAt)))
    .map(entry => ({
      taskId: String(entry.taskId),
      completedAt: Number(entry.completedAt)
    }))
    .sort((a, b) => a.completedAt - b.completedAt);

  const gaps = [];
  let previousIndex = -1;

  for (let index = 0; index < entries.length; index += 1) {
    if (entries[index].taskId !== id) continue;
    if (previousIndex >= 0) {
      gaps.push(Math.max(1, index - previousIndex - 1));
    }
    previousIndex = index;
  }

  const recent = gaps.slice(-SAMPLE_SIZE);
  if (recent.length < 2) return null;

  const center = median(recent);
  const withoutOutlier = recent.filter(gap => gap <= center * 3);
  return median(withoutOutlier.length >= 2 ? withoutOutlier : recent);
}
