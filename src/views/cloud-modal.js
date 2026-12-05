import {
  getYandexToken,
  saveYandexToken,
  clearYandexToken,
  checkYandexConnection
} from '../data/yandex-disk.js';
import {
  getAutoSyncSettings,
  saveAutoSyncSettings,
  checkAndUpload
} from '../logic/auto-sync.js';
import { getRollbackInfo, restoreRollback } from '../data/rollback-store.js';

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function formatSpace(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return '—';
  const gb = value / (1024 ** 3);
  if (gb >= 1) return `${gb.toFixed(1)} ГБ`;
  const mb = value / (1024 ** 2);
  return `${Math.round(mb)} МБ`;
}

export function openCloudModal() {
  const hasToken = !!getYandexToken();
  const autoSync = getAutoSyncSettings();
  const rollback = getRollbackInfo();
  const rollbackDate = rollback && rollback.savedAt
    ? new Date(rollback.savedAt).toLocaleString('ru-RU')
    : '';

  const overlay = document.createElement('div');
  overlay.className = 'completion-modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card cloud-modal">
      <div class="modal-header">
        <h2 class="modal-title">Яндекс.Диск</h2>
        <button class="modal-close" type="button" data-action="close" aria-label="Закрыть">×</button>
      </div>

      <div class="modal-body">
        <div style="font-size: 13px; line-height: 1.45; color: var(--text-secondary);">
          Фото и бэкапы сохраняются в папку приложения на Диске:
          <strong style="color: var(--text-main);">Приложения → Bonsai</strong>.
        </div>

        <label class="input-label">OAuth-токен</label>
        <input class="input-field" id="cloud-token" type="password" autocomplete="off" placeholder="${hasToken ? 'Токен уже сохранён' : 'Вставь токен Яндекс.Диска'}" />
        <div id="cloud-status" style="font-size: 12px; line-height: 1.4; color: var(--text-muted);">
          ${hasToken ? 'Токен сохранён на этом устройстве.' : 'Токен ещё не сохранён.'}
        </div>

        <label class="completion-check" style="align-items: flex-start;">
          <input id="cloud-auto-sync" type="checkbox" ${autoSync.enabled ? 'checked' : ''} />
          <span>
            <strong>Автоматический бэкап без фото</strong>
            <span id="cloud-auto-status" style="display:block; font-size:11px; color:var(--text-muted); line-height:1.35; margin-top:2px;">
              ${autoSync.lastError
                ? `Ошибка: ${autoSync.lastError}`
                : (autoSync.lastUploadAt
                  ? `Последняя выгрузка: ${new Date(autoSync.lastUploadAt).toLocaleString('ru-RU')}`
                  : 'Ещё не выгружалось.')}
            </span>
          </span>
        </label>

        <div style="display: flex; flex-direction: column; gap: 8px; margin-top: 4px;">
          <button id="cloud-check" class="btn-save" type="button" style="background: var(--bg-panel); color: var(--text-main);">Проверить подключение</button>
          ${rollback ? `<button id="cloud-rollback" class="btn-save" type="button" style="background: var(--bg-panel); color: var(--text-main);">Вернуть базу до восстановления (${escapeHtml(rollbackDate)})</button>` : ''}
          ${hasToken ? '<button id="cloud-clear" class="btn-save" type="button" style="background: var(--bg-panel); color: var(--danger);">Удалить токен</button>' : ''}
        </div>
      </div>
    </div>
  `;
  document.getElementById('app').appendChild(overlay);

  const tokenInput = overlay.querySelector('#cloud-token');
  const statusEl = overlay.querySelector('#cloud-status');
  const checkBtn = overlay.querySelector('#cloud-check');
  const clearBtn = overlay.querySelector('#cloud-clear');
  const autoSyncInput = overlay.querySelector('#cloud-auto-sync');
  const rollbackBtn = overlay.querySelector('#cloud-rollback');

  const setStatus = (text, isError = false) => {
    statusEl.textContent = text;
    statusEl.style.color = isError ? 'var(--danger)' : 'var(--text-muted)';
  };

  const getToken = () => {
    const entered = tokenInput.value.trim();
    if (entered) {
      saveYandexToken(entered);
      tokenInput.value = '';
      tokenInput.placeholder = 'Токен уже сохранён';
      return entered;
    }
    return getYandexToken();
  };

  const close = () => overlay.remove();

  checkBtn.addEventListener('click', async () => {
    const token = getToken();
    if (!token) {
      setStatus('Сначала вставь токен.', true);
      return;
    }

    checkBtn.disabled = true;
    setStatus('Проверяю подключение...');
    try {
      const info = await checkYandexConnection(token);
      const user = info.user && (info.user.display_name || info.user.login);
      if (user) {
        const used = formatSpace(info.usedSpace);
        const total = formatSpace(info.totalSpace);
        setStatus(`Подключено: ${user}. Занято ${used} из ${total}.`);
      } else {
        setStatus('Подключено. Папка приложения на Диске доступна.');
      }
    } catch (err) {
      console.error('Яндекс.Диск: ошибка подключения', err);
      setStatus(`Не удалось подключиться: ${err.message}`, true);
    } finally {
      checkBtn.disabled = false;
    }
  });

  rollbackBtn?.addEventListener('click', () => {
    restoreRollback();
  });

  autoSyncInput?.addEventListener('change', () => {
    saveAutoSyncSettings({ enabled: autoSyncInput.checked });
    if (autoSyncInput.checked) checkAndUpload();
  });

  clearBtn?.addEventListener('click', () => {
    clearYandexToken();
    tokenInput.value = '';
    tokenInput.placeholder = 'Вставь токен Яндекс.Диска';
    clearBtn.remove();
    setStatus('Токен удалён.');
  });

  overlay.querySelector('[data-action="close"]').addEventListener('click', close);
  overlay.addEventListener('click', event => {
    if (event.target === overlay) close();
  });
}
