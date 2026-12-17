export const TASK_NOTES_LIMIT = 3;

/**
 * Последние заметки из истории выполнений: новые сверху.
 * Пустые и пробельные записи пропускаются.
 */
export function getTaskNotes(task, limit = TASK_NOTES_LIMIT) {
  const history = Array.isArray(task && task.completionHistory) ? task.completionHistory : [];
  const notes = [];

  for (let index = history.length - 1; index >= 0 && notes.length < limit; index -= 1) {
    const entry = history[index];
    const text = entry && typeof entry.note === 'string' ? entry.note.trim() : '';
    if (!text) continue;
    notes.push({
      at: Number(entry.at) || null,
      text
    });
  }

  return notes;
}
