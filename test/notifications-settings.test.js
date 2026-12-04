import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getNotificationSettings,
  saveNotificationSettings
} from '../src/data/notification-settings.js';
import { installMemoryStorage } from './helpers/memory-storage.js';

test('настройки уведомлений включены по умолчанию', () => {
  installMemoryStorage();

  assert.deepEqual(getNotificationSettings(), {
    enabled: true,
    summary: true
  });
});

test('настройки уведомлений сохраняются по отдельности', () => {
  installMemoryStorage();

  saveNotificationSettings({ enabled: false });
  assert.deepEqual(getNotificationSettings(), {
    enabled: false,
    summary: true
  });

  saveNotificationSettings({ summary: false });
  assert.deepEqual(getNotificationSettings(), {
    enabled: false,
    summary: false
  });
});
