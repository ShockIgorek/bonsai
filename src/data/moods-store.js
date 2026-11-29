export const defaultMoods = [
  {
    id: 'default',
    name: 'Норма',
    description: '',
    theme: 'bonsai',
    image: '',
    hiddenTasks: []
  }
];

export function getMoods() {
  const saved = localStorage.getItem('bonsai-moods');
  if (saved) {
    try {
      return JSON.parse(saved);
    } catch (e) {
      return defaultMoods;
    }
  }
  return defaultMoods;
}

export function saveMoods(moods) {
  localStorage.setItem('bonsai-moods', JSON.stringify(moods));
}

export function updateMoodTheme(moodId, themeId) {
  const moods = getMoods();
  const mood = moods.find(m => m.id === moodId);
  if (mood) {
    mood.theme = themeId;
    saveMoods(moods);
  }
}

export function updateMood(moodId, patch) {
  const moods = getMoods();
  const idx = moods.findIndex(m => m.id === moodId);
  if (idx === -1) return null;
  moods[idx] = { ...moods[idx], ...patch };
  saveMoods(moods);
  return moods[idx];
}

export function addMood(mood) {
  const moods = getMoods();
  const newMood = {
    id: `mood_${Date.now()}`,
    name: mood.name || 'Новое',
    description: mood.description || '',
    theme: mood.theme || 'bonsai',
    image: mood.image || '',
    hiddenTasks: []
  };
  moods.push(newMood);
  saveMoods(moods);
  return newMood;
}

// ========== СКРЫТИЕ ЗАДАЧ ДЛЯ НАСТРОЕНИЯ ==========

/**
 * Скрыть задачу для конкретного настроения.
 * @param {string} moodId — id настроения
 * @param {string} taskId — id задачи (из nav.byId)
 */
export function hideTaskForMood(moodId, taskId) {
  // «Норма» — всегда полный список задач, скрывать в ней нельзя.
  if (moodId === 'default') return;
  const moods = getMoods();
  const mood = moods.find(m => m.id === moodId);
  if (!mood) return;
  if (!mood.hiddenTasks) mood.hiddenTasks = [];
  if (!mood.hiddenTasks.includes(taskId)) {
    mood.hiddenTasks.push(taskId);
    saveMoods(moods);
  }
}

/**
 * Показать (восстановить) задачу для конкретного настроения.
 * @param {string} moodId — id настроения
 * @param {string} taskId — id задачи
 */
export function showTaskForMood(moodId, taskId) {
  const moods = getMoods();
  const mood = moods.find(m => m.id === moodId);
  if (!mood || !mood.hiddenTasks) return;
  mood.hiddenTasks = mood.hiddenTasks.filter(id => id !== taskId);
  saveMoods(moods);
}

/**
 * Проверить, скрыта ли задача для настроения.
 * @param {string} moodId — id настроения
 * @param {string} taskId — id задачи
 * @returns {boolean}
 */
export function isTaskHiddenForMood(moodId, taskId) {
  // «Норма» — всегда полный список задач.
  if (moodId === 'default') return false;
  const moods = getMoods();
  const mood = moods.find(m => m.id === moodId);
  if (!mood || !mood.hiddenTasks) return false;
  return mood.hiddenTasks.includes(taskId);
}
