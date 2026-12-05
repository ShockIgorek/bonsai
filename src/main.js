import { initRouter } from './router.js';
import { initNetlifyCleanup } from './utils/netlify-cleanup.js';
import { markActivity, checkWakeGap, getLastActiveAt } from './data/wake-store.js';
import { appendActivity } from './data/activity-store.js';
import { registerSW } from 'virtual:pwa-register';

initNetlifyCleanup();

// Просим браузер не вычищать IndexedDB и localStorage при нехватке места.
if (navigator.storage && typeof navigator.storage.persist === 'function') {
  navigator.storage.persist().catch(() => {});
}

// В установленном PWA фиксируем портретную ориентацию,
// чтобы поворот не перезапускал экран и не сбрасывал колоду.
if (screen.orientation && typeof screen.orientation.lock === 'function') {
  screen.orientation.lock('portrait').catch(() => {});
}

// Пробуждение: проверяем перерыв до отметки активности,
// иначе первый же тап сбросит разницу.
const previousActiveAt = getLastActiveAt();
checkWakeGap();
markActivity();
appendActivity('open');

document.addEventListener('pointerdown', () => markActivity(), { passive: true });
document.addEventListener('keydown', () => markActivity());
document.addEventListener('touchstart', () => markActivity(), { passive: true });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    markActivity(Date.now(), true);
  } else {
    const lastActiveAt = getLastActiveAt();
    checkWakeGap();
    markActivity();
    appendActivity('open');
    import('./logic/notifications-runtime.js')
      .then(module => module.handleAppReturn(lastActiveAt));
    import('./views/wake-modal.js').then(module => module.maybePromptWake());
  }
});

// autoUpdate: при выходе новой версии Workbox сам перезагрузит страницу.
// Периодическая проверка нужна, чтобы установленное PWA не жило
// со старым service worker неделями.
registerSW({
  immediate: true,
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;

    const checkForUpdate = () => {
      registration.update().catch(() => {});
    };

    window.setInterval(checkForUpdate, 60 * 60 * 1000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkForUpdate();
    });
  },
  onRegisterError(error) {
    console.error('Не удалось зарегистрировать service worker', error);
  }
});


initRouter();

// Уведомления: сводка восстановленных задач и наблюдение за кулдаунами,
// пока приложение открыто.
import('./logic/notifications-runtime.js')
  .then(module => module.startNotificationRuntime({ lastActive: previousActiveAt }));

window.addEventListener('pageshow', () => {
  const lastActive = getLastActiveAt();
  import('./logic/notifications-runtime.js')
    .then(module => module.handleAppReturn(lastActive));
});

// Авто-бэкап: выгружает облегчённую копию на Яндекс.Диск после изменений
// и предупреждает, если на Диске появилась копия новее.
import('./logic/auto-sync.js').then(module => {
  module.startAutoSync();

  window.setTimeout(() => {
    module.checkCloudNewer(payload => {
      if (document.querySelector('.completion-modal-overlay')) return;
      import('./views/sync-prompt.js')
        .then(view => view.openCloudNewerPrompt(payload));
    });
  }, 3000);
});

// Галерея состояний для пошаговой правки интерфейса:
// ?ui=states или ?ui=states&state=screen-moods
const uiParams = new URLSearchParams(window.location.search);
if (uiParams.get('ui') === 'states') {
  import('./views/ui-gallery.js').then(module => {
    module.mountUiGalleryLauncher();
    const stateId = uiParams.get('state');
    if (stateId) {
      import('./dev/ui-states.js').then(states => states.openUiState(stateId));
    } else {
      module.renderUiGallery();
    }
  });
}
