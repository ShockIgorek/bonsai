export function openTimerGuardModal() {
  const overlay = document.createElement('div');
  overlay.className = 'completion-modal-overlay';
  overlay.style.position = 'fixed';
  overlay.style.inset = '0';
  overlay.style.zIndex = '400000';
  overlay.innerHTML = `
    <div class="modal-card">
      <div class="modal-header">
        <h2 class="modal-title">Таймер запущен</h2>
        <button class="modal-close" type="button" data-close aria-label="Закрыть">×</button>
      </div>
      <div class="modal-body">
        <p style="margin: 0 0 14px; font-size: 13px; line-height: 1.5; color: var(--text-secondary);">
          Сначала заверши задачу с запущенным таймером. Потом можно переходить в тренировку.
        </p>
        <button class="btn-save" type="button" data-close>Понятно</button>
      </div>
    </div>
  `;
  document.getElementById('app').appendChild(overlay);

  const close = () => overlay.remove();
  overlay.querySelectorAll('[data-close]').forEach(button => {
    button.addEventListener('click', close);
  });
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) close();
  });
}
