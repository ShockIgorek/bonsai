const CHECKIN_KEY = 'bonsai-training-checkin';

const READINESS = ['sleepy', 'normal', 'fresh'];
const MOOD = ['tired', 'normal', 'strong'];

function todayKey(now = Date.now()) {
  const date = new Date(now);
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function optionalNumber(value, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return null;
  return Math.round(clamp(number, min, max) * 10) / 10;
}

function cleanZones(zones) {
  if (!zones || typeof zones !== 'object') return {};
  const result = {};
  for (const [muscle, value] of Object.entries(zones)) {
    if (!muscle || !Number(value)) continue;
    result[muscle] = 1;
  }
  return result;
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
    sleepHours: Math.round(clamp(Number(value.sleepHours) || 7.5, 0, 14) * 2) / 2,
    readiness: READINESS.includes(value.readiness) ? value.readiness : 'normal',
    mood: MOOD.includes(value.mood) ? value.mood : 'normal',
    weight: optionalNumber(value.weight, 30, 300),
    height: optionalNumber(value.height, 80, 250),
    pulse: optionalNumber(value.pulse, 30, 220),
    soreness: cleanZones(value.soreness),
    injuries: cleanZones(value.injuries),
    updatedAt: now
  };
  localStorage.setItem(CHECKIN_KEY, JSON.stringify(checkin));
  return checkin;
}

export function clearTrainingCheckin() {
  localStorage.removeItem(CHECKIN_KEY);
}

export const TRAINING_READINESS = READINESS;
export const TRAINING_MOOD = MOOD;
