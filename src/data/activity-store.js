const ACTIVITY_KEY = 'bonsai-activity-log';
const MAX_EVENTS = 5000;
const MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;
const DEDUPE_MS = 45 * 1000;

function readRaw() {
  try {
    const value = JSON.parse(localStorage.getItem(ACTIVITY_KEY) || '[]');
    return Array.isArray(value) ? value : [];
  } catch (err) {
    return [];
  }
}

function writeRaw(events) {
  localStorage.setItem(ACTIVITY_KEY, JSON.stringify(events));
}

function trim(events, now = Date.now()) {
  const cutoff = now - MAX_AGE_MS;
  const fresh = events.filter(event => (
    event
    && Number.isFinite(Number(event.at))
    && Number(event.at) >= cutoff
  ));

  return fresh.slice(-MAX_EVENTS);
}

function sameRecentEvent(last, next) {
  if (!last || !next) return false;
  if (last.type !== next.type) return false;
  if ((last.id || '') !== (next.id || '')) return false;
  return Number(next.at) - Number(last.at) < DEDUPE_MS;
}

/**
 * Лёгкий локальный лог активности.
 * Пишем только редкие события и схлопываем одинаковые в пределах 45 секунд.
 */
export function appendActivity(type, payload = {}, now = Date.now()) {
  if (!type) return null;

  const events = trim(readRaw(), now);
  const entry = {
    at: now,
    type,
    id: payload.id ? String(payload.id) : '',
    mode: payload.mode ? String(payload.mode) : '',
    reason: payload.reason ? String(payload.reason) : '',
    moodId: payload.moodId ? String(payload.moodId) : ''
  };

  if (sameRecentEvent(events[events.length - 1], entry)) return null;

  events.push(entry);
  writeRaw(events.slice(-MAX_EVENTS));
  return entry;
}

export function getActivityLog(options = {}) {
  const now = Number(options.now) || Date.now();
  const events = trim(readRaw(), now);
  writeRaw(events);
  return events;
}

export function getActivityHistogram(options = {}) {
  const now = Number(options.now) || Date.now();
  const days = Math.max(1, Number(options.days) || 30);
  const bucketMinutes = Math.max(1, Number(options.bucketMinutes) || 5);
  const buckets = Math.floor(1440 / bucketMinutes);
  const histogram = new Array(buckets).fill(0);
  const cutoff = now - days * 24 * 60 * 60 * 1000;

  for (const event of getActivityLog({ now })) {
    if (event.at < cutoff) continue;
    const date = new Date(event.at);
    const minutes = date.getHours() * 60 + date.getMinutes();
    const index = Math.min(buckets - 1, Math.floor(minutes / bucketMinutes));
    histogram[index] += 1;
  }

  return histogram;
}

export function getActivityCount(options = {}) {
  const now = Number(options.now) || Date.now();
  const days = Math.max(1, Number(options.days) || 30);
  const cutoff = now - days * 24 * 60 * 60 * 1000;
  return getActivityLog({ now }).filter(event => event.at >= cutoff).length;
}

export function clearActivityLog() {
  localStorage.removeItem(ACTIVITY_KEY);
}
