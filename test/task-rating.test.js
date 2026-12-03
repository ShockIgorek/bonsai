import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTaskRating,
  summarizeTimeProfile,
  sourceLabel,
  getRatingTimeScore
} from '../src/logic/task-rating.js';
import { renderRatingBreakdown } from '../src/views/task-rating-view.js';

function baseProfile() {
  return {
    currentMinutes: 9 * 60,
    useMoodOnly: false,
    points: [
      { minutes: 8 * 60, type: 'actual' },
      { minutes: 10 * 60, type: 'actual' },
      { minutes: 19 * 60, type: 'subjective' }
    ],
    curve: Array.from({ length: 145 }, (_, index) => {
      const minutes = index * 10;
      const value = minutes === 9 * 60 ? 0.5 : (minutes === 19 * 60 ? 1 : 0.2);
      return { minutes, value };
    })
  };
}

test('rating equals the weighted Tinder score', () => {
  const rating = buildTaskRating({
    importance: 8,
    timeScore: 6,
    difficulty: 4
  });

  // 8*0.6 + (10-6)*0.25 + (10-4)*0.15 = 6.7
  assert.equal(rating.base, 6.7);
  assert.equal(rating.baseExact, 6.7);
  assert.equal(rating.criteria.length, 3);

  const byKey = Object.fromEntries(rating.criteria.map(item => [item.key, item]));
  assert.equal(byKey.importance.contribution, 4.8);
  assert.equal(byKey.time.contribution, 1);
  assert.equal(byKey.difficulty.contribution, 0.9);
  assert.equal(byKey.time.direction, -1);
  assert.equal(byKey.time.directed, 4);
});

test('rating follows mood sorting weights', () => {
  const rating = buildTaskRating({
    importance: 8,
    timeScore: 6,
    difficulty: 4
  }, {
    weights: { importance: 0.2, time: 0.3, difficulty: 0.5 },
    directions: { importance: 1, time: -1, difficulty: -1 }
  });

  // 8*0.2 + 4*0.3 + 6*0.5 = 5.8
  assert.equal(rating.base, 5.8);
  assert.deepEqual(
    rating.criteria.map(item => item.sharePercent).sort((a, b) => a - b),
    [20, 30, 50]
  );
});

test('rating keeps deck modifiers outside the base value', () => {
  const rating = buildTaskRating({
    importance: 8,
    timeScore: 6,
    difficulty: 4
  }, undefined, {
    cooldownMultiplier: 0.5,
    bonusActive: true,
    timerBoost: 1000
  });

  assert.equal(rating.base, 6.7);
  assert.equal(rating.multiplier, 0.63);
  assert.equal(rating.deckScore, 1004.19);
});

test('closed quota sends the deck score to the end', () => {
  const rating = buildTaskRating({
    importance: 5,
    timeScore: 5,
    difficulty: 5
  }, undefined, { quotaDone: true });

  assert.equal(rating.deckScore, -1);
  assert.equal(rating.quotaDone, true);
});

test('time profile summary finds current match and peak', () => {
  const summary = summarizeTimeProfile(baseProfile());

  assert.equal(summary.hasData, true);
  assert.equal(summary.currentLabel, '09:00');
  assert.equal(summary.currentFit, 50);
  assert.equal(summary.peakLabel, '19:00');
  assert.equal(summary.peakFit, 100);
  assert.equal(summary.actualCount, 2);
  assert.equal(summary.subjectiveCount, 1);
});

test('empty time profile returns an empty summary', () => {
  const summary = summarizeTimeProfile({ points: [], curve: [], currentMinutes: 0 });

  assert.equal(summary.hasData, false);
  assert.equal(summary.currentFit, 0);
  assert.equal(summary.peakMinutes, null);
});

test('source labels are human readable', () => {
  assert.equal(sourceLabel('fact'), 'факт');
  assert.equal(sourceLabel('mood'), 'настроение');
  assert.equal(sourceLabel('unknown'), 'оценка');
});

test('rating breakdown shows formula, time and modifiers', () => {
  const rating = buildTaskRating({
    importance: 8,
    timeScore: 6,
    difficulty: 4
  }, undefined, { cooldownMultiplier: 0.5, bonusActive: false, timerBoost: 0 });

  const html = renderRatingBreakdown({
    taskName: 'Задача',
    taskPath: 'Дом / Дела',
    moodName: 'Норма',
    tempoSummary: 'Сейчас выше: важное, короткое, простое.',
    rating,
    profile: baseProfile(),
    summary: summarizeTimeProfile(baseProfile()),
    criteriaMeta: {
      importance: { source: 'mood' },
      time: { source: 'fact', durationLabel: '30 мин' },
      difficulty: { source: 'estimate' }
    },
    connections: {
      targets: [{ toTaskName: 'Почистить зубы', multiplier: 1.4, count: 3 }],
      sources: []
    },
    modifiers: { cooldownNote: 'задача ещё восстанавливается' },
    facts: [{ label: 'Тип', value: 'циклическая' }]
  });

  assert.ok(html.includes('Почему такой рейтинг?'));
  assert.ok(html.includes('6.700'));
  assert.ok(html.includes('Что повлияло на цифру'));
  assert.ok(html.includes('Сейчас выше: важное, короткое, простое.'));
  assert.ok(html.includes('Это не универсальное правило'));
  assert.ok(html.includes('Простое поднимает место'));
  assert.equal(html.includes('Чем проще'), false);
  assert.ok(html.includes('Когда лучше делать'));
  assert.ok(html.includes('Связи'));
  assert.ok(html.includes('Почистить зубы'));
  assert.ok(html.includes('× 1.40'));
  assert.ok(html.includes('Что меняет порядок карточек'));
  assert.ok(html.includes('Положение в очереди'));
  assert.ok(html.includes('30 мин'));
  assert.ok(html.includes('× 0.5'));
  assert.equal(html.includes('эквалайзер'), false);
  assert.equal(html.includes('Кулдаун'), false);
  assert.equal(html.includes('rating-modal-overlay'), false);
});


test('rating time score matches Tinder sorting after calibration', () => {
  assert.equal(getRatingTimeScore({ timeScore: 3, sortTimeScore: 8 }), 8);
  assert.equal(getRatingTimeScore({ timeScore: 3, sortTimeScore: null }), 3);
  assert.equal(getRatingTimeScore({ timeScore: 3 }), 3);
  assert.equal(getRatingTimeScore({ sortTimeScore: 'bad', timeScore: 4 }), 4);
  assert.equal(getRatingTimeScore(null), 5);
});


test('difficulty hint changes when hard-first tempo is learned', () => {
  const base = buildTaskRating({
    importance: 8,
    timeScore: 6,
    difficulty: 4
  }, {
    weights: { importance: 0.6, time: 0.25, difficulty: 0.15 },
    directions: { importance: 1, time: -1, difficulty: 1 }
  });

  const html = renderRatingBreakdown({
    taskName: 'Задача',
    taskPath: 'Дом',
    moodName: 'Норма',
    tempoSummary: 'Сейчас выше: важное, короткое, сложное.',
    rating: base,
    profile: baseProfile(),
    summary: summarizeTimeProfile(baseProfile()),
    criteriaMeta: {
      importance: { source: 'mood' },
      time: { source: 'fact', durationLabel: '30 мин' },
      difficulty: { source: 'estimate' }
    },
    modifiers: {},
    facts: []
  });

  assert.ok(html.includes('Сложное поднимает место'));
  assert.equal(html.includes('Простое поднимает место'), false);
});


test('connection multiplier multiplies the deck score only', () => {
  const rating = buildTaskRating({
    importance: 3,
    timeScore: 2,
    difficulty: 2
  }, undefined, {
    cooldownMultiplier: 1,
    bonusActive: false,
    timerBoost: 0,
    connectionMultiplier: 1.5
  });

  assert.equal(rating.base, 5);
  assert.equal(rating.connectionMultiplier, 1.5);
  assert.equal(rating.deckScore, 7.5);
});


test('rating modal shows current weight and base weight during recovery', () => {
  const rating = buildTaskRating({
    importance: 8,
    timeScore: 6,
    difficulty: 4
  }, undefined, {
    recoveryMultiplier: 0.5
  });

  const html = renderRatingBreakdown({
    taskName: 'Задача',
    taskPath: 'Дом',
    moodName: 'Норма',
    displayRating: 3.35,
    rating,
    profile: baseProfile(),
    summary: summarizeTimeProfile(baseProfile()),
    criteriaMeta: {},
    modifiers: { recovery: { recoveryMinutes: 120 } },
    facts: []
  });

  assert.ok(html.includes('3.350'));
  assert.ok(html.includes('Базовый 6.700'));
  assert.ok(html.includes('восстановление ×0.50'));
});
