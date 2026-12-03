export const MINUTES_PER_HOUR = 60;
export const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
export const MINUTES_PER_MONTH = 30 * MINUTES_PER_DAY;

function roundUnit(value) {
  return Math.round(value * 10) / 10;
}

/**
 * Подбирает удобную единицу: минуты, часы, дни или месяцы.
 * 90 минут → 1.5 часа, 36 часов → 1.5 дня, 45 дней → 1.5 месяца.
 */
export function splitDuration(minutes) {
  const value = Math.max(1, Math.round(Number(minutes) || 1));

  if (value >= MINUTES_PER_MONTH) {
    return { value: roundUnit(value / MINUTES_PER_MONTH), unit: 'months' };
  }
  if (value >= MINUTES_PER_DAY) {
    return { value: roundUnit(value / MINUTES_PER_DAY), unit: 'days' };
  }
  if (value >= MINUTES_PER_HOUR) {
    return { value: roundUnit(value / MINUTES_PER_HOUR), unit: 'hours' };
  }

  return { value, unit: 'minutes' };
}

export function durationToMinutes(value, unit) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 0;

  if (unit === 'months') return Math.round(number * MINUTES_PER_MONTH);
  if (unit === 'days') return Math.round(number * MINUTES_PER_DAY);
  if (unit === 'hours') return Math.round(number * MINUTES_PER_HOUR);
  return Math.round(number);
}
