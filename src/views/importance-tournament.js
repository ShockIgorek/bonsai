import { getTasksTree, saveTasksTree } from '../data/tasks-store.js';
import { findNodeById } from '../data/task-tree-utils.js';
import { buildNavIndex } from '../store.js';
import {
  pickPair,
  applyResult,
  gamesOf,
  winsOf,
  tournamentProgress
} from '../logic/importance-tournament.js';
import { hydrateImages, imageAttrs } from '../utils/image-src.js';
import { escapeHtml } from '../utils/escape-html.js';
import { ICONS } from '../utils/icons.js';

function gamesLabel(value) {
  const count = Number(value) || 0;
  const mod10 = count % 10;
  const mod100 = count % 100;

  if (mod10 === 1 && mod100 !== 11) return `${count} сравнение`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} сравнения`;
  }
  return `${count} сравнений`;
}

function collectLeaves(nav) {
  const list = [];
  nav.byId.forEach(node => {
    if (!node.isLeaf || node.id === nav.rootId) return;
    // В турнире участвуют только циклические задачи.
    if (node.type !== 'cyclic') return;
    list.push({
      id: node.id,
      priority: Number(node.priority) || 5,
      wins: winsOf(node),
      games: gamesOf(node)
    });
  });
  return list;
}

function persistTasks(tasks) {
  const tree = getTasksTree();
  for (const task of tasks) {
    const node = findNodeById(tree, task.id);
    if (!node) continue;
    node.wins = task.wins;
    node.games = task.games;
    node.priority = task.priority;
  }
  saveTasksTree(tree);
}

/**
 * Турнир важности: две карточки с фото, случайные пары среди тех,
 * у кого меньше всего сравнений. Каждая победа +1 очко, важность
 * нормализуется в 0..10. Каждый ответ сразу сохраняется.
 */
export function openImportanceTournament(onDone) {
  const tree = getTasksTree();
  const nav = buildNavIndex(tree);
  let tasks = collectLeaves(nav);
  const history = [];

  const screen = document.createElement('div');
  screen.className = 'priority-screen';
  document.getElementById('app').appendChild(screen);

  const close = () => {
    screen.remove();
    if (typeof onDone === 'function') onDone();
  };

  const renderCard = (task, side) => {
    const node = nav.byId.get(task.id);
    if (!node) return '';

    return `
      <div class="priority-choice side-${side}" role="button" tabindex="0" data-id="${escapeHtml(task.id)}">
        <span class="priority-task-media">
          ${node.image
            ? `<img ${imageAttrs(node.image)} alt="" loading="lazy" draggable="false">`
            : `<span>${ICONS.sprout}</span>`}
        </span>
        <span class="priority-task-body">
          <span class="priority-task-name">${escapeHtml(node.name)}</span>
          ${node.path && node.path.length > 1
            ? `<span class="priority-task-path">${escapeHtml(node.path.slice(0, -1).join(' / '))}</span>`
            : ''}
          ${node.desc ? `<span class="priority-task-desc">${escapeHtml(node.desc)}</span>` : ''}
          <span class="priority-task-count">${gamesLabel(task.games)} · побед ${task.wins}</span>
        </span>
      </div>
    `;
  };

  const render = () => {
    const progress = tournamentProgress(tasks);
    const pair = pickPair(tasks);

    if (!pair) {
      screen.innerHTML = `
        <div class="screen-header">
          <button class="back-btn" type="button" data-action="close" aria-label="Назад">${ICONS.back}</button>
          <h1 class="screen-header-title">Турнир важности</h1>
          <span class="screen-header-side"></span>
        </div>
        <div class="priority-empty">Для турнира нужно минимум две циклические задачи.</div>
      `;
      screen.querySelector('[data-action="close"]').addEventListener('click', close);
      return;
    }

    const [idA, idB] = pair;
    const taskA = tasks.find(task => task.id === idA);
    const taskB = tasks.find(task => task.id === idB);
    if (!taskA || !taskB) return;

    screen.innerHTML = `
      <div class="screen-header">
        <button class="back-btn" type="button" data-action="close" aria-label="Назад">${ICONS.back}</button>
        <h1 class="screen-header-title">Турнир важности</h1>
        <button class="priority-finish" type="button" data-action="close">Готово</button>
      </div>

      <div class="priority-progress">
        <div class="priority-progress-track">
          <div class="priority-progress-fill" style="width:${Math.round(progress.progress * 100)}%"></div>
        </div>
        <div class="priority-progress-scale">
          <span data-accuracy="1" class="${progress.level >= 1 ? 'is-reached' : ''} ${progress.level === 1 ? 'is-current' : ''}">примерная</span>
          <span data-accuracy="2" class="${progress.level >= 2 ? 'is-reached' : ''} ${progress.level === 2 ? 'is-current' : ''}">средняя</span>
          <span data-accuracy="3" class="${progress.level >= 3 ? 'is-reached' : ''} ${progress.level === 3 ? 'is-current' : ''}">высокая</span>
        </div>
        <div class="priority-progress-text">Сравнений: ${progress.comparisons} · карточек: ${progress.total}</div>
      </div>

      <div class="priority-pair">
        ${renderCard(taskA, 'a')}
        <div class="priority-center">
          <div class="priority-question">Какая задача <strong>важнее</strong>?</div>
          <div class="priority-actions">
            <button class="priority-undo" type="button" data-action="undo" aria-label="Отменить ответ" title="Отменить ответ" ${history.length ? '' : 'disabled'}>${ICONS.undo}</button>
            <button class="priority-equal-choice" type="button" data-action="equal" aria-label="Одинаково" title="Одинаково">=</button>
          </div>
        </div>
        ${renderCard(taskB, 'b')}
      </div>

      <div class="priority-footer">
        Тап по карточке — она важнее. «=» — одинаково.
        <br>
        <span style="font-size: 11px; color: var(--text-muted);">
          Победа даёт от 0.7 до 1 очка, поражение очко не отнимает. В пары попадают карточки с близким рейтингом.
          <br>
          Результат сохраняется после каждого ответа.
        </span>
      </div>
    `;

    hydrateImages(screen);

    const answer = (result) => {
      history.push(tasks.map(task => ({ ...task })));
      tasks = applyResult(tasks, idA, idB, result);
      persistTasks(tasks);
      render();
    };

    screen.querySelectorAll('.priority-choice').forEach(card => {
      const pick = () => answer(card.dataset.id === idA ? 'a' : 'b');
      card.addEventListener('click', pick);
      card.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        pick();
      });
    });

    screen.querySelector('[data-action="equal"]')?.addEventListener('click', () => answer('draw'));

    screen.querySelector('[data-action="undo"]')?.addEventListener('click', () => {
      if (!history.length) return;
      tasks = history.pop();
      persistTasks(tasks);
      render();
    });

    screen.querySelectorAll('[data-action="close"]').forEach(button => {
      button.addEventListener('click', close);
    });
  };

  render();
  return screen;
}
