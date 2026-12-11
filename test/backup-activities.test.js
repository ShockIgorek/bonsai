import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createFullBackup,
  validateFullBackup,
  restoreFullBackup,
  getBackupSummary
} from '../src/data/backup-store.js';
import { getActivities } from '../src/data/activities-store.js';
import { installMemoryStorage } from './helpers/memory-storage.js';

function seed() {
  return installMemoryStorage({
    'bonsai-tasks-tree': { id: 'root', name: 'Мои задачи', children: [] },
    'bonsai-moods': [{ id: 'default', name: 'Норма', theme: 'bonsai', hiddenTasks: [] }],
    'bonsai-activities': [
      {
        id: 'dela',
        name: 'Дела',
        type: 'routine',
        theme: 'bonsai',
        image: 'data:image/png;base64,AAAA',
        moodId: 'default'
      },
      {
        id: 'sport',
        name: 'Спорт',
        type: 'routine',
        theme: 'forest',
        image: 'idb:cover-1',
        moodId: 'default'
      }
    ]
  });
}

test('бэкап включает занятия и вырезает их фото без картинок', () => {
  seed();
  const backup = createFullBackup();

  assert.equal(backup.data.activities.length, 2);
  assert.equal(backup.data.activities[0].name, 'Дела');
  assert.equal(backup.data.activities[0].image, '');
  assert.equal(backup.data.activities[1].image, '');
  assert.equal('bonsai-activities' in backup.data.extra, false);
});

test('бэкап без фото сохраняет ссылки на картинки занятий', () => {
  seed();
  const backup = createFullBackup({ keepImageRefs: true });

  assert.equal(backup.data.activities[1].image, 'idb:cover-1');
});

test('сводка считает занятия', () => {
  seed();
  const backup = createFullBackup();
  assert.equal(getBackupSummary(backup).activities, 2);
});

test('восстановление возвращает занятия', () => {
  seed();
  const backup = createFullBackup();
  installMemoryStorage();

  restoreFullBackup(backup);

  const activities = getActivities();
  assert.equal(activities.length, 2);
  assert.equal(activities[1].name, 'Спорт');
  assert.equal(activities[1].theme, 'forest');
});

test('старый бэкап без поля activities берёт их из extra', () => {
  seed();
  const backup = createFullBackup();
  delete backup.data.activities;
  backup.data.extra = {
    ...backup.data.extra,
    'bonsai-activities': JSON.stringify([
      { id: 'old', name: 'Старое', type: 'routine', theme: 'bonsai', moodId: 'default' }
    ])
  };

  installMemoryStorage();
  restoreFullBackup(backup);

  const activities = getActivities();
  assert.equal(activities.length, 1);
  assert.equal(activities[0].name, 'Старое');
});

test('валидация ловит повреждённый список занятий', () => {
  seed();
  const backup = createFullBackup();
  backup.data.activities = 'не массив';
  assert.equal(validateFullBackup(backup), 'Повреждён список занятий.');
});
