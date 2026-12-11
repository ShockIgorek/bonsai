import { escapeHtml } from '../utils/escape-html.js';

const REASONS = [
  {
    id: 'done_already',
    title: 'Уже выполнена',
    note: 'Не нужно повторять сейчас'
  },
  {
    id: 'not_yet',
    title: 'Время ещё не пришло',
    note: 'Сделаю, но позже'
  },
  {
    id: 'not_now',
    title: 'Не сейчас',
    note: 'Важно, но мешают обстоятельства'
  },
  {
    id: 'too_long',
    title: 'Слишком долго',
    note: 'Нужен длинный слот или разбиение'
  },
  {
    id: 'too_hard',
    title: 'Слишком тяжело',
    note: 'Нужны шаги поменьше'
  },
  {
    id: 'dont_want',
    title: 'Не хочу',
    note: 'Без объяснений. Это нормально'
  }
];

export function openSkipReasonModal(options = {}) {
  const overlay = document.createElement('div');
  overlay.className = 'completion-modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card" style="max-width: 440px;">
      <div class="modal-header">
        <div style="min-width:0; flex:1;">
          <h2 class="modal-title">Что не так?</h2>
          <div style="margin-top:3px; font-size:12px; color:var(--text-muted); overflow-wrap:anywhere;">
            ${escapeHtml(options.taskName || 'Задача')}
          </div>
        </div>
        <button class="modal-close" type="button" data-action="close" aria-label="Закрыть">×</button>
      </div>

      <div class="modal-body" style="gap:8px;">
        <div style="font-size:12px; line-height:1.45; color:var(--text-secondary);">
          Можно не объяснять. Выбери, что ближе — это нужно только для сортировки и связей.
        </div>

        ${REASONS.map(reason => `
          <button class="skip-reason" type="button" data-reason="${reason.id}">
            <span class="skip-reason-title">${reason.title}</span>
            <span class="skip-reason-note">${reason.note}</span>
          </button>
        `).join('')}

        ${options.canHideForMood ? `
          <button class="skip-hide-mood" type="button" data-action="hide-mood">
            Скрыть для этого настроения
          </button>
        ` : ''}
      </div>

      <div class="modal-footer completion-footer">
        <button class="btn-save completion-cancel" type="button" data-action="close">Отмена</button>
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

  overlay.querySelectorAll('[data-reason]').forEach(button => {
    button.addEventListener('click', () => {
      const reason = button.dataset.reason;
      close();
      if (typeof options.onSelect === 'function') options.onSelect(reason);
    });
  });

  overlay.querySelector('[data-action="hide-mood"]')?.addEventListener('click', () => {
    close();
    if (typeof options.onHideForMood === 'function') options.onHideForMood();
  });

  return close;
}
