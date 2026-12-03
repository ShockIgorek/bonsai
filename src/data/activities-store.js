import { getMoods } from './moods-store.js';

const ACTIVITIES_KEY = 'bonsai-activities';
const ACTIVE_ACTIVITY_KEY = 'bonsai-active-activity';
const MIGRATION_KEY = 'bonsai-activities-migrated';
const MOODS_ARCHIVE_KEY = 'bonsai-moods-archive';

export const DEFAULT_ACTIVITY_ID = 'dela';

function readActivities() {
  try {
    const value = JSON.parse(localStorage.getItem(ACTIVITIES_KEY) || 'null');
    return Array.isArray(value) ? value : null;
  } catch (err) {
    return null;
  }
}

function writeActivities(activities) {
  localStorage.setItem(ACTIVITIES_KEY, JSON.stringify(activities));
}

function defaultMood() {
  const moods = getMoods();
  return moods.find(mood => mood.id === 'default') || moods[0] || null;
}

function createDefaultActivities(mood) {
  const theme = mood && mood.theme ? mood.theme : 'bonsai';
  const now = Date.now();

  return [
    {
      id: DEFAULT_ACTIVITY_ID,
      name: 'Дела',
      type: 'routine',
      description: 'Бытовые и повседневные задачи',
      theme,
      moodId: 'default',
      createdAt: now
    },
    {
      id: 'training',
      name: 'Тренировка',
      type: 'training',
      description: 'Разминка, упражнения, подходы и восстановление',
      theme: 'bonsai',
      moodId: null,
      soon: true,
      createdAt: now
    }
  ];
}

function migrate() {
  const existing = readActivities();
  if (existing && existing.length) return existing;

  const mood = defaultMood();
  const activities = createDefaultActivities(mood);
  writeActivities(activities);

  if (!localStorage.getItem(MIGRATION_KEY)) {
    const moods = getMoods();
    try {
      localStorage.setItem(MOODS_ARCHIVE_KEY, JSON.stringify(
        moods.map(({ image, ...rest }) => rest)
      ));
    } catch (err) {
      // Архив не должен мешать запуску.
    }
    localStorage.setItem(MIGRATION_KEY, String(Date.now()));
  }

  localStorage.setItem('bonsai-active-mood', 'default');
  if (!localStorage.getItem(ACTIVE_ACTIVITY_KEY)) {
    localStorage.setItem(ACTIVE_ACTIVITY_KEY, DEFAULT_ACTIVITY_ID);
  }
  const theme = mood && mood.theme ? mood.theme : 'bonsai';
  localStorage.setItem('bonsai-theme', theme);
  return activities;
}

export function getActivities() {
  return migrate();
}

export function getActiveActivity() {
  const activities = getActivities();
  const id = localStorage.getItem(ACTIVE_ACTIVITY_KEY) || DEFAULT_ACTIVITY_ID;
  const activity = activities.find(item => item.id === id) || activities[0];

  if (activity && activity.type === 'routine' && activity.moodId) {
    localStorage.setItem('bonsai-active-mood', activity.moodId);
  }

  return activity;
}

export function getActivityById(id) {
  return getActivities().find(activity => activity.id === id) || null;
}

export function setActiveActivity(id) {
  const activity = getActivityById(id);
  if (!activity) return null;

  localStorage.setItem(ACTIVE_ACTIVITY_KEY, activity.id);
  if (activity.type === 'routine') {
    localStorage.setItem('bonsai-active-mood', activity.moodId || 'default');
  }
  const theme = activity.theme || 'bonsai';
  localStorage.setItem('bonsai-theme', theme);
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', theme);
  }
  return activity;
}

/**
 * Для калибровки и старых механик «Дела» используют данные «Нормы».
 * Это сохраняет приоритеты, сортировку и калибровку без миграции дерева.
 */
export function getActivityMood(activity) {
  if (!activity) return null;
  if (activity.type !== 'routine') return null;
  const mood = defaultMood();
  if (!mood) return null;
  return { ...mood, id: 'default', name: activity.name || 'Дела' };
}

export function getActivityTheme(activity) {
  return (activity && activity.theme) || 'bonsai';
}
