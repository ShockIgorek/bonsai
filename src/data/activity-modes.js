const KEY = 'bonsai-activity-modes';

function read() {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || 'null');
    return value && typeof value === 'object' ? value : {};
  } catch (err) {
    return {};
  }
}

export function getActivityMode(activityId) {
  const map = read();
  return typeof map[activityId] === 'string' ? map[activityId] : null;
}

export function setActivityMode(activityId, mode) {
  const map = read();
  map[activityId] = mode;
  localStorage.setItem(KEY, JSON.stringify(map));
}

export function defaultMode(activity) {
  return activity && activity.type === 'training' ? 'workout' : 'tinder';
}

export function resolveActivityMode(activity) {
  return getActivityMode(activity && activity.id) || defaultMode(activity);
}
