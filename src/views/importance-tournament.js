import { getTasksTree, saveTasksTree } from '../data/tasks-store.js';
import { findNodeById } from '../data/task-tree-utils.js';
import { buildNavIndex } from '../store.js';
import {
  createTournament,
  recordResult,
  undoResult,
  currentPair,
  rankParticipants,
  isFinished,
  answeredCount,
  totalMatches,
  TOURNAMENT_ROUNDS
} from '../logic/importance-tournament.js';
import { escapeHtml } from '../utils/escape-html.js';
import { ICONS } from '../utils/icons.js';

function collectLeafTasks() {
  const tree = getTasksTree();
  const nav = buildNavIndex(tree);
  const tasks = [];

  nav.byId.forEach(node => {
    if (node.isLeaf && node.id !== nav.rootId) {
      tasks.push({ id: node.id, priority: node.priority });
    }
  });

  return { tree, nav, tasks };
}

function applyPriorities(state) {
  const tree = getTasksTree();
  for (const participant of state.participants) {
    const node = findNodeById(tree, participant.id);
    if (node) node.priority = participant.priority;
  }
  saveTasksTree(tree);
}

/**
 * Турнир важности: швейцарская система, меняет только priority.
 * Закрытие до конца ничего не сохраняет.
 */
export function openImportanceTournament(onDone) {
  const { nav, tasks } = collectLeafTasks();
  if (tasks.length < 2) return;

  let state = createTournament(tasks);

  const overlay = document.createElement('div');
  overlay.className = 'tournament-screen';

  const close = () => {
    overlay.remove();
    if (typeof onDone === 'function') onDone();
  };

  const nameOf = id => {
    const node = nav.byId.get(id);
    return node ? node.name : 'Задача';
  };

  const pathOf = id => {
    const node = nav.byId.get(id);
    if (!node || !Array.isArray(node.path)) return '';
    return node.path.slice(0, -1).join(' / ');
  };

  const renderResults = () => {
    const ranked = rankParticipants(state);
    return `
      <div class="tournament-header">
        <button class="back-btn" type="button" data-action="close" aria-label="Закрыть">${ICONS.back}</button>
        <h1 class="screen-header-title">Итог турнира</h1>
        <span class="screen-header-side"></span>
      </div>
      <div class="tournament-body">
        <div class="tournament-final-list">
          ${ranked.map((item, index) => `
            <div class="tournament-final-row">
              <span class="tournament-place">${index + 1}</span>
              <span class="tournament-final-name">${escapeHtml(nameOf(item.id))}</span>
              <span class="tournament-final-priority">
                ${Number(item.initialPriority).toFixed(1)} → <strong>${Number(item.priority).toFixed(1)}</strong>
              </span>
            </div>
          `).join('')}
        </div>
        <button class="btn-save tournament-done" type="button" data-action="close">Готово</button>
      </div>
    `;
  };

  const renderPair = () => {
    const pair = currentPair(state);
    if (!pair) return '';

    const [idA, idB] = pair;
    const done = answeredCount(state);
    const total = totalMatches(state);

    overlay.innerHTML = `
      <div class="tournament-header">
        <button class="back-btn" type="button" data-action="close" aria-label="Закрыть">${ICONS.back}</button>
        <h1 class="screen-header-title">Турнир важности</h1>
        <span class="tournament-progress">${done + 1} / ${total}</span>
      </div>

      <div class="tournament-body">
        <div class="tournament-round">Раунд ${state.round} из ${TOURNAMENT_ROUNDS}</div>
        <div class="tournament-question">Какая задача важнее?</div>

        <button class="tournament-card" type="button" data-pick="a">
          <span class="tournament-card-name">${escapeHtml(nameOf(idA))}</span>
          ${pathOf(idA) ? `<span class="tournament-card-path">${escapeHtml(pathOf(idA))}</span>` : ''}
        </button>

        <div class="tournament-or">или</div>

        <button class="tournament-card" type="button" data-pick="b">
          <span class="tournament-card-name">${escapeHtml(nameOf(idB))}</span>
          ${pathOf(idB) ? `<span class="tournament-card-path">${escapeHtml(pathOf(idB))}</span>` : ''}
        </button>

        <div class="tournament-actions">
          <button class="tournament-equal" type="button" data-pick="draw">Важны одинаково</button>
          <button class="tournament-undo" type="button" data-action="undo" ${state.history.length ? '' : 'disabled'}>Назад</button>
        </div>
      </div>
    `;

    overlay.querySelectorAll('[data-pick]').forEach(button => {
      button.addEventListener('click', () => {
        state = recordResult(state, button.dataset.pick);
        if (isFinished(state)) {
          applyPriorities(state);
          renderFinished();
        } else {
          renderPair();
        }
      });
    });

    overlay.querySelector('[data-action="undo"]')?.addEventListener('click', () => {
      if (!state.history.length) return;
      state = undoResult(state);
      renderPair();
    });

    overlay.querySelector('[data-action="close"]')?.addEventListener('click', close);
  };

  const renderFinished = () => {
    overlay.innerHTML = renderResults();
    overlay.querySelectorAll('[data-action="close"]').forEach(button => {
      button.addEventListener('click', close);
    });
  };

  renderPair();
  document.getElementById('app').appendChild(overlay);
  return overlay;
}
