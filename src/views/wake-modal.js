import { getTasksTree } from '../data/tasks-store.js';
import { saveTasksTreeWithRecovery, isQuotaError } from '../utils/media-compaction.js';
import { getWakeCandidates, applyWakeAdjustment } from '../logic/wake.js';
import { getPendingWake, clearPendingWake } from '../data/wake-store.js';
import { formatCountdown } from '../utils/format-time.js';

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

/**
 * Показывает подтверждение досрочного восстановления задач после пробуждения.
 * Вызывается после отрисовки основного экрана.
 */
export function maybePromptWake() {
  const wakeAt = getPendingWake();
  if (!wakeAt) return;
  if (document.querySelector('.completion-modal-overlay')) return;

  clearPendingWake();
  const tree = getTasksTree();
  const now = Date.now();
  const candidates = getWakeCandidates(tree, now);
  if (!candidates.length) return;

  const overlay = document.createElement('div');
  overlay.className = 'completion-modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card wake-modal">
      <div class="modal-header">
        <h2 class="modal-title">Похоже, ты проснулся</h2>
        <button class="modal-close" type="button" data-action="close" aria-label="Закрыть">×</button>
      </div>

      <div class="modal-body">
        <div style="font-size: 13px; line-height: 1.4; color: var(--text-secondary);">
          До восстановления этих задач осталось меньше 6 часов. Обновить их сейчас?
        </div>

        <div class="wake-list">
          ${candidates.map(candidate => `
            <div class="wake-item">
              <div class="wake-item-main">
                <strong>${escapeHtml(candidate.name)}</strong>
                <span>${escapeHtml(candidate.path.slice(0, -1).join(' / '))}</span>
              </div>
              <div class="wake-item-time">${formatCountdown(candidate.remainingMs)}</div>
            </div>
          `).join('')}
        </div>

        <div style="font-size: 11px; line-height: 1.4; color: var(--text-muted);">
          Следующий цикл начнётся от фактического выполнения, поэтому расписание подстроится под твой режим.
        </div>
      </div>

      <div class="modal-footer completion-footer">
        <button class="btn-save completion-cancel" type="button" data-action="cancel">Оставить как есть</button>
        <button class="btn-save completion-submit" type="button" data-action="apply">Обновить</button>
      </div>
    </div>
  `;
  document.getElementById('app').appendChild(overlay);

  const close = () => overlay.remove();

  overlay.querySelector('[data-action="close"]').addEventListener('click', close);
  overlay.querySelector('[data-action="cancel"]').addEventListener('click', close);
  overlay.addEventListener('click', event => {
    if (event.target === overlay) close();
  });

  overlay.querySelector('[data-action="apply"]').addEventListener('click', async () => {
    try {
      const freshTree = getTasksTree();
      applyWakeAdjustment(freshTree, now);
      await saveTasksTreeWithRecovery(freshTree);
      close();

      const mode = localStorage.getItem('bonsai-current-mode') || 'tinder';
      if (document.querySelector('.tinder-view, .list-view, .nav-view')) {
        import('../router.js').then(router => router.showMainView(mode));
      }
    } catch (err) {
      console.error('Не удалось обновить задачи после пробуждения', err);
      window.alert(isQuotaError(err)
        ? 'Не хватает места для сохранения. Уменьши или удали фото.'
        : 'Не удалось обновить задачи. Попробуй ещё раз.');
    }
  });
}
