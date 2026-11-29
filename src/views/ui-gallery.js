import { UI_STATES, openUiState } from '../dev/ui-states.js';

let overlay = null;
let launcher = null;

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

export function renderUiGallery() {
  if (overlay) overlay.remove();

  overlay = document.createElement('div');
  overlay.className = 'ui-gallery';
  overlay.innerHTML = `
    <div class="ui-gallery-header">
      <div>
        <div class="ui-gallery-title">UI-состояния</div>
        <div class="ui-gallery-subtitle">Просмотр интерфейса. Сохранение может изменить текущие данные.</div>
      </div>
      <button class="ui-gallery-close" type="button" data-action="close" aria-label="Закрыть">×</button>
    </div>

    <div class="ui-gallery-body">
      ${UI_STATES.map(group => `
        <section class="ui-gallery-group">
          <h3>${escapeHtml(group.group)}</h3>
          <div class="ui-gallery-grid">
            ${group.items.map(([id, label]) => `
              <button class="ui-gallery-item" type="button" data-state="${escapeHtml(id)}">
                ${escapeHtml(label)}
                <span>${escapeHtml(id)}</span>
              </button>
            `).join('')}
          </div>
        </section>
      `).join('')}
    </div>
  `;

  document.body.appendChild(overlay);

  overlay.querySelector('[data-action="close"]').addEventListener('click', closeGallery);
  overlay.querySelectorAll('[data-state]').forEach(button => {
    button.addEventListener('click', async () => {
      const id = button.dataset.state;
      closeGallery();
      try {
        await openUiState(id);
      } catch (err) {
        console.error('Не удалось открыть UI-состояние', id, err);
      }
    });
  });
}

function closeGallery() {
  if (!overlay) return;
  overlay.remove();
  overlay = null;
}

export function mountUiGalleryLauncher() {
  if (launcher) return;

  launcher = document.createElement('button');
  launcher.type = 'button';
  launcher.className = 'ui-gallery-launcher';
  launcher.textContent = 'UI';
  launcher.title = 'Открыть галерею UI-состояний';
  launcher.addEventListener('click', () => {
    if (overlay) closeGallery();
    else renderUiGallery();
  });
  document.body.appendChild(launcher);
}
