import { DEFAULT_SORTING, getSortingPreferences } from './tinder-ranking.js';

const CRITERIA = ['importance', 'time', 'difficulty'];

const RATING_LABELS = {
  importance: 'Важность',
  time: 'Время',
  difficulty: 'Сложность'
};

const SOURCE_LABELS = {
  fact: 'факт',
  calibration: 'калибровка',
  estimate: 'оценка',
  mood: 'настроение',
  inherited: 'другое настроение',
  base: 'оценка',
  children: 'среднее по детям'
};

function clamp(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 5;
  return Math.max(0, Math.min(10, number));
}

function round(value, decimals = 2) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function sourceLabel(source) {
  return SOURCE_LABELS[source] || 'оценка';
}

/**
 * Ровно то же время, что использует сортировка Тиндера:
 * калиброванная скорость важнее старой оценки.
 */
export function getRatingTimeScore(task) {
  const calibrated = task && task.sortTimeScore;
  if (calibrated !== null && calibrated !== undefined) {
    const value = Number(calibrated);
    if (Number.isFinite(value)) return value;
  }

  const raw = task && task.timeScore;
  if (raw === null || raw === undefined || raw === '') return 5;

  const value = Number(raw);
  return Number.isFinite(value) ? value : 5;
}

/**
 * Единый рейтинг карточки: те же веса, что и у сортировки Тиндера.
 * Кулдаун, бонус и таймер возвращаются отдельно, чтобы базовая цифра
 * не менялась от минутных пересчётов колоды.
 */
export function buildTaskRating(features, sorting = DEFAULT_SORTING, modifiers = {}) {
  const preferences = getSortingPreferences(sorting);
  const values = {
    importance: clamp(features && features.importance),
    time: clamp(features && features.timeScore),
    difficulty: clamp(features && features.difficulty)
  };

  const criteria = preferences
    .filter(preference => CRITERIA.includes(preference.key))
    .map(preference => {
      const raw = values[preference.key];
      const directed = preference.direction > 0 ? raw : 10 - raw;
      const contribution = directed * preference.share;

      return {
        key: preference.key,
        label: RATING_LABELS[preference.key] || preference.label,
        direction: preference.direction,
        directionLabel: preference.directionLabel,
        weight: round(preference.weight, 3),
        share: preference.share,
        sharePercent: Math.round(preference.share * 100),
        raw: round(raw, 1),
        directed: round(directed, 2),
        contribution: round(contribution, 2)
      };
    });

  const base = criteria.reduce((sum, criterion) => sum + criterion.contribution, 0);
  const cooldownMultiplier = Number.isFinite(Number(modifiers.cooldownMultiplier))
    ? Math.max(0, Number(modifiers.cooldownMultiplier))
    : 1;
  const bonusMultiplier = modifiers.bonusActive ? 1.25 : 1;
  const timerBoost = Number(modifiers.timerBoost) || 0;
  const connectionMultiplier = Number(modifiers.connectionMultiplier) || 1;
  const recoveryMultiplier = Number(modifiers.recoveryMultiplier) || 1;
  const multiplier = cooldownMultiplier * bonusMultiplier;
  const deckScore = modifiers.quotaDone
    ? -1
    : base * multiplier * recoveryMultiplier * connectionMultiplier + timerBoost;

  return {
    base: round(base, 1),
    baseExact: round(base, 2),
    criteria,
    cooldownMultiplier,
    bonusActive: !!modifiers.bonusActive,
    bonusMultiplier,
    timerBoost,
    connectionMultiplier: round(connectionMultiplier, 2),
    recoveryMultiplier: round(recoveryMultiplier, 2),
    multiplier: round(multiplier, 2),
    deckScore: round(deckScore, 2),
    quotaDone: !!modifiers.quotaDone
  };
}

function valueAtCurve(curve, minutes) {
  if (!Array.isArray(curve) || !curve.length) return 0;

  let closest = curve[0];
  let distance = Math.abs(closest.minutes - minutes);

  for (const sample of curve) {
    const nextDistance = Math.abs(sample.minutes - minutes);
    if (nextDistance < distance) {
      closest = sample;
      distance = nextDistance;
    }
  }

  return closest;
}

export function formatClock(minutes) {
  const value = ((Math.round(Number(minutes) || 0) % 1440) + 1440) % 1440;
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}

export function summarizeTimeProfile(profile) {
  const points = profile && Array.isArray(profile.points) ? profile.points : [];
  const curve = profile && Array.isArray(profile.curve) ? profile.curve : [];
  const actual = points.filter(point => point.type === 'actual');
  const subjective = points.filter(point => point.type === 'subjective');

  if (!points.length || !curve.length) {
    return {
      hasData: false,
      useMoodOnly: false,
      actualCount: actual.length,
      subjectiveCount: subjective.length,
      pointCount: points.length,
      currentMinutes: profile ? Number(profile.currentMinutes) || 0 : 0,
      currentFit: 0,
      peakMinutes: null,
      peakFit: 0,
      currentLabel: '',
      peakLabel: ''
    };
  }

  const currentMinutes = Number(profile.currentMinutes) || 0;
  const current = valueAtCurve(curve, currentMinutes);
  const peak = curve.reduce((best, sample) => (
    sample.value > best.value ? sample : best
  ), curve[0]);

  return {
    hasData: true,
    useMoodOnly: !!profile.useMoodOnly,
    actualCount: actual.length,
    subjectiveCount: subjective.length,
    pointCount: points.length,
    currentMinutes,
    currentFit: Math.round(Math.max(0, Math.min(1, current.value)) * 100),
    peakMinutes: peak.minutes,
    peakFit: Math.round(Math.max(0, Math.min(1, peak.value)) * 100),
    currentLabel: formatClock(currentMinutes),
    peakLabel: formatClock(peak.minutes)
  };
}
