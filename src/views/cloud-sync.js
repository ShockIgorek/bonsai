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
        <div id="cloud-sync-status" style="font-size: 13px; line-height: 1.5; color: var(--text-secondary);">
          Подготовка...
        </div>
      </div>
    </div>
  `;
  document.getElementById('app').appendChild(overlay);

  const statusEl = overlay.querySelector('#cloud-sync-status');
  const close = () => overlay.remove();
  overlay.querySelector('[data-action="close"]').addEventListener('click', close);
  overlay.addEventListener('click', event => {
    if (event.target === overlay) close();
  });

  return {
    setText(text) {
      statusEl.textContent = text;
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
    const backup = await createFullBackupWithImages();

    progress.setText('Загружаю базу на Диск...');
    const path = await uploadLatestBackup(token, backup);

    progress.setText(
      `Готово. Файл: ${path.replace('app:/Bonsai/', '')}\nФото и задачи сохранены.`
    );
  } catch (err) {
    console.error('Не удалось выгрузить базу на Диск', err);
    progress.setText(`Ошибка: ${err.message}`);
  }
}

export async function downloadDatabaseFromDisk() {
  const token = requireToken();
  if (!token) return;

  const confirmed = window.confirm(
    'Заменить текущую базу базой с Яндекс.Диска?\n\nТекущие задачи, настроения, архив и лог будут заменены.'
  );
  if (!confirmed) return;

  const progress = showProgress('Загрузка с Яндекс.Диска');

  try {
    progress.setText('Скачиваю latest.json...');
    const backup = await downloadLatestBackup(token);

    const error = validateFullBackup(backup);
    if (error) throw new Error(error);

    const summary = getBackupSummary(backup);
    progress.setText(
      `Проверено. Задач: ${summary.tasks}, настроений: ${summary.moods}.\nПереношу фото...`
    );

    await migrateBackupImages(backup);

    progress.setText('Восстанавливаю данные...');
    restoreFullBackup(backup);

    progress.setText('Готово. Перезагружаю приложение...');
    window.setTimeout(() => window.location.reload(), 700);
  } catch (err) {
    console.error('Не удалось загрузить базу с Диска', err);
    progress.setText(`Ошибка: ${err.message}`);
  }
}
