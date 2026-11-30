import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TASK_NAME_MAX_LENGTH,
  TASK_DESCRIPTION_MAX_LENGTH,
  validateTaskName,
  validateTaskDescription
} from '../src/logic/task-validation.js';

test('task name is required', () => {
  assert.equal(validateTaskName('   '), 'Название обязательно');
});

test('task name has a character limit', () => {
  assert.equal(validateTaskName('а'.repeat(TASK_NAME_MAX_LENGTH)), null);
  assert.equal(
    validateTaskName('а'.repeat(TASK_NAME_MAX_LENGTH + 1)),
    `Не больше ${TASK_NAME_MAX_LENGTH} символов`
  );
});

test('description has a soft character limit', () => {
  assert.equal(validateTaskDescription('а'.repeat(TASK_DESCRIPTION_MAX_LENGTH)), null);
  assert.equal(
    validateTaskDescription('а'.repeat(TASK_DESCRIPTION_MAX_LENGTH + 1)),
    `Описание не длиннее ${TASK_DESCRIPTION_MAX_LENGTH} символов`
  );
});
