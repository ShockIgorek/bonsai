let hideTimer = null;

/**
 * Короткое уведомление внутри приложения. Используется, когда системные
 * уведомления недоступны или запрещены.
 */
export function showToast(title, message = '', options = {}) {
  if (typeof document === 'undefined') return;

  let toast = document.getElementById('app-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'app-toast';
    toast.className = 'app-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    document.body.appendChild(toast);
  }

  toast.innerHTML = `
    <div class="app-toast-title"></div>
    <div class="app-toast-body"></div>
  `;
  toast.querySelector('.app-toast-title').textContent = title;
  toast.querySelector('.app-toast-body').textContent = message;
  toast.classList.add('is-visible');

  toast.onclick = () => {
    if (typeof options.onClick === 'function') options.onClick();
    toast.classList.remove('is-visible');
  };

  if (hideTimer) window.clearTimeout(hideTimer);
  hideTimer = window.setTimeout(() => {
    toast.classList.remove('is-visible');
  }, Math.max(2000, Number(options.duration) || 6000));
}
