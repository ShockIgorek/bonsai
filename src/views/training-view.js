import { ICONS } from '../utils/icons.js';
import { setActiveActivity } from '../data/activities-store.js';

export function renderTrainingView() {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = `
    <div style="height:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:24px; box-sizing:border-box; text-align:center; gap:16px;">
      <div style="width:96px; height:96px; border-radius:50%; border:2px solid var(--accent); display:flex; align-items:center; justify-content:center; color:var(--accent); background:color-mix(in srgb, var(--accent) 12%, var(--bg-main));">
        ${ICONS.cyclic}
      </div>
      <h1 style="margin:0; font-size:28px; font-weight:800; color:var(--text-main);">Тренировка</h1>
      <p style="max-width:380px; margin:0; font-size:14px; line-height:1.5; color:var(--text-secondary);">
        Здесь будут разминка, упражнения, подходы, отдых и растяжка.
        Пока занятие готовится — можно вернуться к делам.
      </p>
      <button id="training-back" type="button" style="margin-top:8px; padding:12px 20px; border:none; border-radius:12px; background:var(--accent); color:var(--bg-main); font-family:inherit; font-size:15px; font-weight:800; cursor:pointer;">
        Вернуться в Дела
      </button>
    </div>
  `;

  main.querySelector('#training-back')?.addEventListener('click', () => {
    setActiveActivity('dela');
    import('../router.js').then(module => module.showMainView(
      localStorage.getItem('bonsai-current-mode') || 'tinder'
    ));
  });
}
