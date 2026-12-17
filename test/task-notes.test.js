import test from 'node:test';
import assert from 'node:assert/strict';
import { getTaskNotes } from '../src/logic/task-notes.js';

test('возвращает последние три заметки, новые сверху', () => {
  const task = {
    completionHistory: [
      { at: 1, note: 'первая' },
      { at: 2, difficulty: 2 },
      { at: 3, note: 'вторая' },
      { at: 4, note: 'третья' },
      { at: 5, note: 'четвёртая' }
    ]
  };

  const notes = getTaskNotes(task);
  assert.deepEqual(notes.map(note => note.text), ['четвёртая', 'третья', 'вторая']);
  assert.equal(notes[0].at, 5);
});

test('пустые заметки пропускаются', () => {
  const task = {
    completionHistory: [
      { at: 1, note: '  ' },
      { at: 2, note: 'норм' },
      { at: 3 },
      { at: 4, note: '' }
    ]
  };

  assert.deepEqual(getTaskNotes(task).map(note => note.text), ['норм']);
});

test('без истории возвращает пустой список', () => {
  assert.deepEqual(getTaskNotes(null), []);
  assert.deepEqual(getTaskNotes({}), []);
});
