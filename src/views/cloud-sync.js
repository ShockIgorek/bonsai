import {
  getYandexToken,
  uploadLatestBackup,
  downloadLatestBackup
} from '../data/yandex-disk.js';
import {
  createFullBackupWithImages,
  validateFullBackup,
  getBackupSummary,
  restoreFullBackup
} from '../data/backup-store.js';
import { migrateBackupImages } from '../data/backup-images.js';
import { openCloudModal } from './cloud-modal.js';
import { markAutoSyncUploaded } from '../logic/auto-sync.js';
import { saveRollbackSnapshot } from '../data/rollback-store.js';

function showProgress(title) {
  const overlay = document.createElement('div');
  overlay.className = 'completion-modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card">
      <div class="modal-header">
        <h2 class="modal-title">${title}</h2>
        <button class="modal-close" type="button" data-action="close" aria-label="Закрыть">×</button>
      </div>
      <div class="modal-body">
        <div style="display: flex; align-items: baseline; justify-content: space-between; gap: 12px;">
          <div id="cloud-sync-status" style="min-width: 0; font-size: 13px; line-height: 1.5; color: var(--text-secondary); overflow-wrap: anywhere;">
            Подготовка...
          </div>
          <div id="cloud-sync-percent" style="font-size: 12px; font-weight: 800; color: var(--accent); white-space: nowrap;">…</div>
        </div>
        <div id="cloud-sync-progress" class="cloud-sync-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100">
          <div id="cloud-sync-progress-fill" class="cloud-sync-progress-fill"></div>
        </div>
        <div id="cloud-sync-action" style="display: none; margin-top: 12px;"></div>
      </div>
    </div>
  `;
  document.getElementById('app').appendChild(overlay);

  const statusEl = overlay.querySelector('#cloud-sync-status');
  const progressEl = overlay.querySelector('#cloud-sync-progress');
  const fillEl = overlay.querySelector('#cloud-sync-progress-fill');
  const percentEl = overlay.querySelector('#cloud-sync-percent');
  const actionEl = overlay.querySelector('#cloud-sync-action');
  const close = () => overlay.remove();

  function setProgress(value) {
    if (value === null || value === undefined) {
      progressEl.classList.add('is-indeterminate');
      progressEl.removeAttribute('aria-valuenow');
      fillEl.style.width = '';
      percentEl.textContent = '…';
      return;
    }

    const percent = Math.max(0, Math.min(100, Math.round(value)));
    progressEl.classList.remove('is-indeterminate');
    progressEl.setAttribute('aria-valuenow', String(percent));
    fillEl.style.width = `${percent}%`;
    percentEl.textContent = `${percent}%`;
  }

  setProgress(null);
  overlay.querySelector('[data-action="close"]').addEventListener('click', close);
  overlay.addEventListener('click', event => {
    if (event.target === overlay) close();
  });

  return {
    setText(text) {
      statusEl.textContent = text;
    },
    setProgress,
    setAction(label, handler) {
      actionEl.innerHTML = '';
      actionEl.style.display = label ? 'block' : 'none';
      if (!label) return;
      const button = document.createElement('button');
      button.className = 'btn-save';
      button.type = 'button';
      button.textContent = label;
      button.style.background = 'var(--accent)';
      button.style.color = 'var(--bg-main)';
      button.addEventListener('click', handler);
      actionEl.appendChild(button);
    },
    close
  };
}

function requireToken() {
  const token = getYandexToken();
  if (token) return token;

  window.alert('Сначала подключи Яндекс.Диск и сохрани токен.');
  openCloudModal();
  return null;
}

export async function uploadDatabaseToDisk() {
  const token = requireToken();
  if (!token) return;

  const confirmed = window.confirm(
    'Выгрузить текущую базу с фото на Яндекс.Диск?\n\nПрошлая копия latest.json будет заменена.'
  );
  if (!confirmed) return;

  const progress = showProgress('Выгрузка на Яндекс.Диск');

  try {
    progress.setText('Собираю фото...');
    progress.setProgress(null);
    const backup = await createFullBackupWithImages((done, total) => {
      if (!total) {
        progress.setProgress(null);
        return;
      }
      progress.setProgress((done / total) * 15);
    });

    const invalid = validateFullBackup(backup);
    if (invalid) throw new Error(invalid);

    const summary = getBackupSummary(backup);
    if (summary.tasks === 0) {
      const ok = window.confirm(
        'В локальной базе нет задач. Выгрузить пустую базу на Диск?\n\n' +
        'Это заменит прошлую копию latest.json.'
      );
      if (!ok) {
        progress.close();
        return;
      }
    }

    progress.setText('Загружаю базу на Диск...');
    progress.setProgress(15);
    const path = await uploadLatestBackup(token, backup, percent => {
      if (percent === null) {
        progress.setProgress(null);
        return;
      }
      progress.setProgress(15 + percent * 0.85);
    });

    progress.setProgress(100);
    markAutoSyncUploaded();
    progress.setText(
      `Готово. Файл: ${path.replace('app:/Bonsai/', '')}\nФото и задачи сохранены.`
    );
  } catch (err) {
    console.error('Не удалось выгрузить базу на Диск', err);
    progress.setText(`Ошибка: ${err.message}`);
  }
}

export async function downloadDatabaseFromDisk(options = {}) {
  const token = requireToken();
  if (!token) return;

  if (!options.skipConfirm) {
    const confirmed = window.confirm(
      'Заменить текущую базу базой с Яндекс.Диска?\n\nТекущие задачи, настроения, архив и лог будут заменены.'
    );
    if (!confirmed) return;
  }

  const progress = showProgress('Загрузка с Яндекс.Диска');

  try {
    progress.setText('Скачиваю latest.json...');
    progress.setProgress(null);
    const backup = await downloadLatestBackup(token, percent => {
      if (percent === null) {
        progress.setProgress(null);
        return;
      }
      progress.setProgress(percent * 0.8);
    });

    const error = validateFullBackup(backup);
    if (error) throw new Error(error);

    const summary = getBackupSummary(backup);
    const exportedAt = backup.exportedAt
      ? new Date(backup.exportedAt).toLocaleString('ru-RU')
      : 'дата неизвестна';

    const confirmed = window.confirm(
      `Копия на Диске от ${exportedAt}.\n` +
      `Задач: ${summary.tasks}, настроений: ${summary.moods}.\n\n` +
      'Заменить текущие данные? Перед заменой сохраню локальную точку отката.'
    );
    if (!confirmed) {
      progress.close();
      return;
    }

    progress.setProgress(80);
    progress.setText(
      `Проверено. Задач: ${summary.tasks}, настроений: ${summary.moods}.\nПереношу фото...`
    );

    await migrateBackupImages(backup, (done, total) => {
      if (!total) {
        progress.setProgress(95);
        return;
      }
      progress.setProgress(80 + (done / total) * 15);
    });

    progress.setProgress(96);
    progress.setText('Сохраняю точку отката и восстанавливаю данные...');
    saveRollbackSnapshot();
    restoreFullBackup(backup);
    markAutoSyncUploaded();

    progress.setProgress(100);
    progress.setText('Готово. Перезагружаю приложение...');
    window.setTimeout(() => window.location.reload(), 700);
  } catch (err) {
    console.error('Не удалось загрузить базу с Диска', err);
    if (err.downloadUrl) {
      progress.setText(
        'Браузер не даёт прочитать файл с Диска напрямую (CORS). ' +
        'Скачай его и импортируй через «Импорт полного бэкапа».'
      );
      progress.setAction('Скачать файл', () => {
        window.open(err.downloadUrl, '_blank', 'noopener');
      });
      return;
    }
    progress.setText(`Ошибка: ${err.message}`);
  }
}
