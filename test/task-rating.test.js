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

test('рейтинг карточки равен важности', () => {
  const rating = buildTaskRating({
    importance: 8,
    timeScore: 6,
    difficulty: 4
  });

  assert.equal(rating.base, 8);
  assert.equal(rating.baseExact, 8);
  assert.equal(rating.criteria.length, 1);
  assert.equal(rating.criteria[0].key, 'importance');
  assert.equal(rating.criteria[0].contribution, 8);
});

test('время и сложность больше не двигают очередь', () => {
  const first = buildTaskRating({ importance: 5, timeScore: 0, difficulty: 0 });
  const second = buildTaskRating({ importance: 5, timeScore: 10, difficulty: 10 });

  assert.equal(first.base, second.base);
  assert.equal(first.deckScore, second.deckScore);
});

test('модификаторы колоды не входят в базовую цифру', () => {
  const rating = buildTaskRating({ importance: 8 }, {
    cooldownMultiplier: 0.5,
    timerBoost: 1000
  });

  assert.equal(rating.base, 8);
  assert.equal(rating.multiplier, 0.5);
  assert.equal(rating.deckScore, 1004);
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

test('rating breakdown shows importance, time and modifiers', () => {
  const rating = buildTaskRating({ importance: 8 }, {
    cooldownMultiplier: 0.5,
    timerBoost: 0
  });

  const html = renderRatingBreakdown({
    taskName: 'Задача',
    taskPath: 'Дом / Дела',
    moodName: 'Норма',
    rating,
    profile: baseProfile(),
    summary: summarizeTimeProfile(baseProfile()),
    criteriaMeta: {
      importance: { source: 'mood' }
    },
    connections: {
      targets: [{ toTaskName: 'Почистить зубы', multiplier: 1.4, count: 3 }],
      sources: []
    },
    modifiers: { cooldownNote: 'задача ещё восстанавливается' },
    facts: [{ label: 'Тип', value: 'циклическая' }]
  });

  assert.ok(html.includes('Почему такой рейтинг?'));
  assert.ok(html.includes('8.000'));
  assert.ok(html.includes('Что повлияло на цифру'));
  assert.ok(html.includes('Когда лучше делать'));
  assert.ok(html.includes('Связи'));
  assert.ok(html.includes('Почистить зубы'));
  assert.ok(html.includes('× 1.40'));
  assert.ok(html.includes('Что меняет порядок карточек'));
  assert.ok(html.includes('Положение в очереди'));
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


test('connection multiplier multiplies the deck score only', () => {
  const rating = buildTaskRating({ importance: 4 }, {
    cooldownMultiplier: 1,
    timerBoost: 0,
    connectionMultiplier: 1.5
  });

  assert.equal(rating.base, 4);
  assert.equal(rating.connectionMultiplier, 1.5);
  assert.equal(rating.deckScore, 6);
});


test('rating modal shows current weight and base weight during recovery', () => {
  const rating = buildTaskRating({ importance: 8 }, {
    recoveryMultiplier: 0.5
  });

  const html = renderRatingBreakdown({
    taskName: 'Задача',
    taskPath: 'Дом',
    moodName: 'Норма',
    displayRating: 4,
    rating,
    profile: baseProfile(),
    summary: summarizeTimeProfile(baseProfile()),
    criteriaMeta: {},
    modifiers: { recovery: { recoveryMinutes: 120 } },
    facts: []
  });

  assert.ok(html.includes('4.000'));
  assert.ok(html.includes('Базовый 8.000'));
  assert.ok(html.includes('×0.50'));
});
