import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TEMPO_THRESHOLD,
  normalizeTempo,
  directionsFromTempo,
  applyTempoEvidence,
  buildTempoEvidence,
  getTempoSummary
} from '../src/logic/tempo-profile.js';

function sorting() {
  return {
    weights: { importance: 0.6, time: 0.25, difficulty: 0.15 },
    directions: { importance: 1, time: -1, difficulty: -1 },
    tempo: { time: 0, difficulty: 0, evidence: 0 }
  };
}

test('default tempo keeps simple and short first', () => {
  const directions = directionsFromTempo(normalizeTempo(null));

  assert.equal(directions.importance, 1);
  assert.equal(directions.time, -1);
  assert.equal(directions.difficulty, -1);
  assert.equal(getTempoSummary(directions), 'Сейчас выше: важное, короткое, простое.');
});

test('consistent choices flip time and difficulty directions', () => {
  let current = sorting();

  for (let index = 0; index < 6; index += 1) {
    current = applyTempoEvidence(current, {
      timeDelta: 1,
      difficultyDelta: 1,
      weight: 1,
      at: 1000 + index
    });
  }

  assert.ok(current.tempo.time >= TEMPO_THRESHOLD);
  assert.ok(current.tempo.difficulty >= TEMPO_THRESHOLD);
  assert.equal(current.directions.time, 1);
  assert.equal(current.directions.difficulty, 1);
  assert.equal(current.tempo.evidence, 6);
});

test('opposite choices return to short and simple', () => {
  let current = sorting();

  for (let index = 0; index < 6; index += 1) {
    current = applyTempoEvidence(current, {
      timeDelta: 1,
      difficultyDelta: 1,
      weight: 1,
      at: 1000 + index
    });
  }
  for (let index = 0; index < 6; index += 1) {
    current = applyTempoEvidence(current, {
      timeDelta: -1,
      difficultyDelta: -1,
      weight: 1,
      at: 2000 + index
    });
  }

  assert.equal(current.directions.time, -1);
  assert.equal(current.directions.difficulty, -1);
});

test('one weak signal does not flip the deck', () => {
  const current = applyTempoEvidence(sorting(), {
    timeDelta: 0.2,
    difficultyDelta: 0.2,
    weight: 0.25,
    at: 1000
  });

  assert.equal(current.directions.time, -1);
  assert.equal(current.directions.difficulty, -1);
});

test('completion evidence compares the chosen task with the rest', () => {
  const evidence = buildTempoEvidence(
    { timeScore: 9, difficulty: 9 },
    [
      { timeScore: 3, difficulty: 3 },
      { timeScore: 4, difficulty: 4 }
    ],
    { depth: 1, at: 1000 }
  );

  assert.ok(evidence.timeDelta > 0);
  assert.ok(evidence.difficultyDelta > 0);
  assert.equal(evidence.weight, 1);
});

test('completion evidence ignores similar tasks', () => {
  const evidence = buildTempoEvidence(
    { timeScore: 5, difficulty: 5 },
    [
      { timeScore: 5.2, difficulty: 4.9 },
      { timeScore: 4.8, difficulty: 5.1 }
    ],
    { depth: 1 }
  );

  assert.equal(evidence, null);
});

test('deep deck choices weigh more than the top card', () => {
  const top = buildTempoEvidence(
    { timeScore: 9, difficulty: 9 },
    [{ timeScore: 3, difficulty: 3 }],
    { depth: 0 }
  );
  const deep = buildTempoEvidence(
    { timeScore: 9, difficulty: 9 },
    [{ timeScore: 3, difficulty: 3 }],
    { depth: 1 }
  );

  assert.ok(deep.weight > top.weight);
});
