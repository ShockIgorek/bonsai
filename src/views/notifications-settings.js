import {
  getNotificationSettings,
  saveNotificationSettings,
  isSystemNotificationSupported,
  getNotificationPermission,
  requestNotificationPermission
} from '../data/notification-settings.js';
import { showToast } from '../utils/toast.js';

const PERMISSION_TEXT = {
  unsupported: 'Браузер не поддерживает системные уведомления.',
  granted: 'Системные уведомления разрешены.',
  denied: 'Системные уведомления запрещены в настройках браузера.',
  default: 'Системные уведомления ещё не разрешены.'
};

export function openNotificationSettings() {
  const settings = getNotificationSettings();
  const supported = isSystemNotificationSupported();
  const permission = getNotificationPermission();

  const overlay = document.createElement('div');
  overlay.className = 'completion-modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card">
      <div class="modal-header">
        <h2 class="modal-title">Уведомления</h2>
        <button class="modal-close" type="button" data-action="close" aria-label="Закрыть">×</button>
      </div>

      <div class="modal-body">
        <label class="completion-check" style="align-items: flex-start;">
          <input id="notify-enabled" type="checkbox" ${settings.enabled ? 'checked' : ''} />
          <span>
            <strong>Показывать, когда задача снова доступна</strong>
            <span style="display:block; font-size:11px; color:var(--text-muted); line-height:1.35; margin-top:2px;">
              Кулдаун закончился или откладывание истекло.
            </span>
          </span>
        </label>

        <label class="completion-check" style="align-items: flex-start;">
          <input id="notify-summary" type="checkbox" ${settings.summary ? 'checked' : ''} />
          <span>
            <strong>Сводка при открытии</strong>
            <span style="display:block; font-size:11px; color:var(--text-muted); line-height:1.35; margin-top:2px;">
              Сколько задач восстановилось, пока приложение было закрыто, и список.
            </span>
          </span>
        </label>

        <div class="notification-permission">
          <div class="notification-permission-title">Системные уведомления</div>
          <div id="notify-permission-text" class="notification-permission-text">
            ${PERMISSION_TEXT[permission] || PERMISSION_TEXT.default}
          </div>
          ${supported && permission === 'default' ? `
            <button class="btn-save" type="button" data-action="permission" style="margin-top:8px; background: var(--bg-panel); color: var(--text-main);">
              Разрешить системные
            </button>
          ` : ''}
        </div>

        <div class="notification-note">
          Пока приложение открыто. На iPhone системные уведомления работают только в установленном приложении (iOS 16.4+).
          Когда приложение закрыто, без push-сервера разбудить его нельзя.
        </div>
      </div>

      <div class="modal-footer completion-footer">
        <button class="btn-save completion-submit" type="button" data-action="close">Готово</button>
      </div>
    </div>
  `;
  document.getElementById('app').appendChild(overlay);

  const close = () => overlay.remove();

  overlay.querySelectorAll('[data-action="close"]').forEach(button => {
    button.addEventListener('click', close);
  });
  overlay.addEventListener('click', event => {
    if (event.target === overlay) close();
  });

  overlay.querySelector('#notify-enabled').addEventListener('change', event => {
    saveNotificationSettings({ enabled: event.target.checked });
  });

  overlay.querySelector('#notify-summary').addEventListener('change', event => {
    saveNotificationSettings({ summary: event.target.checked });
  });

  overlay.querySelector('[data-action="permission"]')?.addEventListener('click', async () => {
    const result = await requestNotificationPermission();
    const text = overlay.querySelector('#notify-permission-text');
    if (text) text.textContent = PERMISSION_TEXT[result] || PERMISSION_TEXT.default;

    const button = overlay.querySelector('[data-action="permission"]');
    if (result !== 'default' && button) button.remove();

    if (result === 'granted') {
      showToast('Уведомления включены', 'Системные уведомления разрешены.');
    } else if (result === 'denied') {
      showToast('Уведомления запрещены', 'Разреши их в настройках браузера.');
    }
  });
}
