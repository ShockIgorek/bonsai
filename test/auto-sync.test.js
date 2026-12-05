import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dataFingerprint,
  getAutoSyncSettings,
  markAutoSyncUploaded,
  saveAutoSyncSettings
} from '../src/logic/auto-sync.js';
import { installMemoryStorage } from './helpers/memory-storage.js';

test('авто-бэкап включён по умолчанию и не зависит от служебных ключей', () => {
  installMemoryStorage({
    'bonsai-tasks-tree': '{"name":"Мои задачи","children":[]}',
    'bonsai-last-active-at': '100'
  });

  assert.equal(getAutoSyncSettings().enabled, true);

  const first = dataFingerprint();
  localStorage.setItem('bonsai-last-active-at', '200');
  assert.equal(dataFingerprint(), first, 'активность не должна менять отпечаток');

  localStorage.setItem('bonsai-tasks-tree', '{"name":"Мои задачи","children":[{"id":"a"}]}');
  assert.notEqual(dataFingerprint(), first, 'изменение задач меняет отпечаток');
});

test('после выгрузки запоминается отпечаток и время', () => {
  installMemoryStorage({
    'bonsai-tasks-tree': '{"name":"Мои задачи","children":[]}'
  });

  markAutoSyncUploaded(123456);
  const settings = getAutoSyncSettings();

  assert.equal(settings.lastUploadAt, 123456);
  assert.equal(settings.lastFingerprint, dataFingerprint());
  assert.equal(settings.lastError, '');
});

test('отключение авто-бэкапа сохраняется', () => {
  installMemoryStorage();

  saveAutoSyncSettings({ enabled: false });
  assert.equal(getAutoSyncSettings().enabled, false);
});
