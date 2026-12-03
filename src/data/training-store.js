const CHECKIN_KEY = 'bonsai-training-checkin';

function todayKey(now = Date.now()) {
  const date = new Date(now);
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

export function getTrainingCheckin(now = Date.now()) {
  try {
    const value = JSON.parse(localStorage.getItem(CHECKIN_KEY) || 'null');
    if (!value || typeof value !== 'object') return null;
    return value.date === todayKey(now) ? value : null;
  } catch (err) {
    return null;
  }
}

export function saveTrainingCheckin(value, now = Date.now()) {
  const checkin = {
    date: todayKey(now),
    sleep: Math.max(1, Math.min(5, Math.round(Number(value.sleep) || 3))),
    readiness: Math.max(1, Math.min(5, Math.round(Number(value.readiness) || 3))),
    soreness: value.soreness && typeof value.soreness === 'object'
      ? { ...value.soreness }
      : {},
    updatedAt: now
  };
  localStorage.setItem(CHECKIN_KEY, JSON.stringify(checkin));
  return checkin;
}

export function clearTrainingCheckin() {
  localStorage.removeItem(CHECKIN_KEY);
}
