import { getMoods } from './moods-store.js';

const ACTIVITIES_KEY = 'bonsai-activities';
const ACTIVE_ACTIVITY_KEY = 'bonsai-active-activity';
const MIGRATION_KEY = 'bonsai-activities-migrated';
const ACTIVITY_VERSION_KEY = 'bonsai-activities-version';
const ACTIVITY_VERSION = 3;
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
    }
  ];
}

function upgradeActivities(activities) {
  const version = Number(localStorage.getItem(ACTIVITY_VERSION_KEY)) || 1;
  if (version >= ACTIVITY_VERSION) return activities;

  writeActivities(activities);
  localStorage.setItem(ACTIVITY_VERSION_KEY, String(ACTIVITY_VERSION));
  return activities;
}

function migrate() {
  const existing = readActivities();
  if (existing && existing.length) return upgradeActivities(existing);

  const mood = defaultMood();
  const activities = createDefaultActivities(mood);
  writeActivities(activities);
  localStorage.setItem(ACTIVITY_VERSION_KEY, String(ACTIVITY_VERSION));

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

function normalizeActivity(activity) {
  return activity;
}

/**
 * Полная замена списка занятий. Используется при восстановлении бэкапа.
 */
export function saveActivities(list) {
  if (!Array.isArray(list)) return false;
  writeActivities(list.filter(item => item && typeof item === 'object' && item.id));
  return true;
}

export function getActivities() {
  return migrate().map(normalizeActivity);
}

/**
 * Записи тренировки из старых версий остаются в хранилище,
 * но в интерфейс не попадают.
 */
export function isActivityHidden(activity) {
  return !!(activity && (activity.hidden || activity.type === 'training'));
}

export function getVisibleActivities() {
  const all = getActivities();
  const visible = all.filter(activity => !isActivityHidden(activity));
  return visible.length ? visible : all.slice(0, 1);
}

export function getActiveActivity() {
  const activities = getActivities();
  const visible = getVisibleActivities();
  const id = localStorage.getItem(ACTIVE_ACTIVITY_KEY) || DEFAULT_ACTIVITY_ID;
  const activity = visible.find(item => item.id === id) || visible[0] || activities[0];

  if (activity && activity.id !== id) {
    localStorage.setItem(ACTIVE_ACTIVITY_KEY, activity.id);
  }

  if (activity && activity.type === 'routine' && activity.moodId) {
    localStorage.setItem('bonsai-active-mood', activity.moodId);
  }

  if (activity && typeof document !== 'undefined') {
    const theme = activity.theme || 'bonsai';
    if (document.documentElement.getAttribute('data-theme') !== theme) {
      document.documentElement.setAttribute('data-theme', theme);
      localStorage.setItem('bonsai-theme', theme);
    }
  }

  return activity;
}

export function getActivityById(id) {
  return getActivities().find(activity => activity.id === id) || null;
}

export function addActivity({ name, description = '', image = '', theme = 'bonsai' } = {}) {
  const activities = getActivities();
  const activity = {
    id: `activity_${Date.now()}`,
    name: (name || 'Новое занятие').trim() || 'Новое занятие',
    type: 'routine',
    description,
    image,
    theme,
    moodId: 'default',
    createdAt: Date.now()
  };
  activities.push(activity);
  writeActivities(activities);
  return activity;
}

export function removeActivity(id) {
  const activities = getActivities();
  const next = activities.filter(activity => activity.id !== id);
  if (!next.length || next.length === activities.length) return false;
  writeActivities(next);

  if (localStorage.getItem(ACTIVE_ACTIVITY_KEY) === id) {
    localStorage.removeItem(ACTIVE_ACTIVITY_KEY);
  }
  return true;
}

export function updateActivity(id, patch) {
  const activities = getActivities();
  const index = activities.findIndex(activity => activity.id === id);
  if (index === -1) return null;
  activities[index] = { ...activities[index], ...patch };
  writeActivities(activities);
  if (localStorage.getItem(ACTIVE_ACTIVITY_KEY) === id && patch.theme) {
    localStorage.setItem('bonsai-theme', patch.theme);
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', patch.theme);
    }
  }
  return activities[index];
}

export function setActiveActivity(id) {
  const activity = getActivityById(id);
  if (!activity || isActivityHidden(activity)) return null;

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
