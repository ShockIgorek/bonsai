import { getTasksTree } from '../data/tasks-store.js';
import { buildNavIndex } from '../store.js';
import { getMoods } from '../data/moods-store.js';
import { getQuota } from '../logic/task-schedule.js';

export const UI_STATES = [
  {
    group: 'Экраны',
    items: [
      ['screen-moods', 'Настроения'],
      ['screen-themes', 'Темы'],
      ['screen-themes-for-mood', 'Тема настроения'],
      ['screen-tinder-ready', 'Тиндер'],
      ['screen-tinder-end', 'Тиндер: конец'],
      ['screen-tinder-create', 'Тиндер: создание'],
      ['screen-list-flat', 'Список'],
      ['screen-list-grouped', 'Список: папки'],
      ['screen-list-hidden', 'Список: скрытые'],
      ['screen-nav-root', 'Навигация'],
      ['screen-nav-folder', 'Навигация: папка']
    ]
  },
  {
    group: 'Просмотры',
    items: [
      ['view-task-interval', 'Задача: интервал'],
      ['view-task-quota', 'Задача: квота'],
      ['view-task-single', 'Задача: одноразовая'],
      ['view-task-folder', 'Папка'],
      ['view-archive-list', 'Архив'],
      ['view-log-list', 'Лог'],
      ['view-calibration', 'Калибровка']
    ]
  },
  {
    group: 'Модалки',
    items: [
      ['modal-burger', 'Бургер-меню'],
      ['modal-mood-new', 'Новое настроение'],
      ['modal-mood-edit', 'Редактирование настроения'],
      ['modal-sorting', 'Сортировка настроения'],
      ['modal-task-add', 'Добавить задачу'],
      ['modal-task-edit', 'Редактировать задачу'],
      ['modal-task-delete', 'Удалить задачу'],
      ['modal-task-subtask', 'Добавить подзадачу'],
      ['modal-description', 'Описание'],
      ['modal-image-picker', 'Фото'],
      ['modal-schedule-interval', 'Расписание: интервал'],
      ['modal-schedule-quota', 'Расписание: квота'],
      ['modal-schedule-error', 'Расписание: ошибка'],
      ['modal-completion-interval', 'Выполнение: интервал'],
      ['modal-completion-quota', 'Выполнение: квота'],
      ['modal-timer', 'Таймер'],
      ['modal-add-task-panel', 'Панель создания']
    ]
  }
];

function context() {
  const nav = buildNavIndex(getTasksTree());
  const moods = getMoods();
  const mood = moods[0];
  const nodes = Array.from(nav.byId.values());
  const leaves = nodes.filter(node => node.isLeaf && node.id !== nav.rootId);
  const folder = nodes.find(node => !node.isLeaf && node.id !== nav.rootId) || nav.byId.get(nav.rootId);

  return {
    nav,
    moods,
    mood,
    folder,
    root: nav.byId.get(nav.rootId),
    leaves,
    quotaTask: leaves.find(node => getQuota(node)),
    intervalTask: leaves.find(node => node.type === 'cyclic' && !getQuota(node)),
    singleTask: leaves.find(node => node.type === 'single'),
    anyTask: leaves[0]
  };
}

function syntheticTask(overrides = {}) {
  const name = overrides.name || 'Тестовая задача';
  return {
    id: overrides.id || `ui-state-${Date.now()}`,
    name,
    type: overrides.type || 'cyclic',
    path: ['UI-состояния', name],
    isLeaf: true,
    difficulty: overrides.difficulty ?? 5,
    timeScore: 5,
    duration: { estimated: overrides.estimated ?? 20, actual: null },
    interval: overrides.interval || { totalMinutes: 8 * 60 },
    quota: overrides.quota || null,
    deadline: overrides.deadline || null,
    completionHistory: overrides.completionHistory || [],
    priority: 6
  };
}

function quotaTask(ctx) {
  return ctx.quotaTask || syntheticTask({
    name: 'Вода',
    quota: {
      count: 5,
      period: 'day',
      minGap: { mode: 'time', value: 120 },
      sessionStartedAt: Date.now() - 60 * 60 * 1000,
      sessionDeadline: Date.now() + 9 * 60 * 60 * 1000
    },
    completionHistory: [{ at: Date.now() - 30 * 60 * 1000, difficulty: 3 }]
  });
}

function intervalTask(ctx) {
  return ctx.intervalTask || syntheticTask({
    name: 'Растяжка',
    interval: { totalMinutes: 8 * 60 }
  });
}

function singleTask(ctx) {
  return ctx.singleTask || syntheticTask({
    type: 'single',
    name: 'Одноразовая',
    duration: { estimated: 15, actual: null }
  });
}

function withListOptions(options, action) {
  const keys = {
    'bonsai-list-group': String(Boolean(options.group)),
    'bonsai-list-only-hidden': String(Boolean(options.hidden))
  };
  const previous = {};

  for (const [key, value] of Object.entries(keys)) {
    previous[key] = localStorage.getItem(key);
    localStorage.setItem(key, value);
  }

  try {
    action();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    }
  }
}

function scheduleDraft(mode) {
  return {
    mode,
    intervalMinutes: 8 * 60,
    quota: {
      count: 5,
      period: 'day',
      periodMinutes: 1440,
      minGap: { mode: 'time', value: 120 }
    }
  };
}

/**
 * Открывает конкретное UI-состояние по ID.
 * Используется галереей ?ui=states.
 */
export async function openUiState(id) {
  const ctx = context();
  const router = await import('../router.js');
  const mood = ctx.mood;

  switch (id) {
    case 'screen-moods':
      router.showMoodsScreen();
      return;

    case 'screen-themes':
      router.showThemesScreen({});
      return;

    case 'screen-themes-for-mood':
      router.showThemesScreen({ forMoodId: mood && mood.id });
      return;

    case 'screen-tinder-ready':
    case 'screen-tinder-end':
      router.showMainView('tinder');
      return;

    case 'screen-tinder-create': {
      const { openAddTaskPanel } = await import('../views/add-task-panel.js');
      openAddTaskPanel();
      return;
    }

    case 'screen-list-flat':
      withListOptions({ group: false, hidden: false }, () => router.showMainView('list'));
      return;

    case 'screen-list-grouped':
      withListOptions({ group: true, hidden: false }, () => router.showMainView('list'));
      return;

    case 'screen-list-hidden':
      withListOptions({ group: false, hidden: true }, () => router.showMainView('list'));
      return;

    case 'screen-nav-root':
      router.showMainView('navigation');
      return;

    case 'screen-nav-folder':
      if (ctx.folder) {
        localStorage.setItem('bonsai-nav-target-path', JSON.stringify(ctx.folder.path));
      }
      router.showMainView('navigation');
      return;

    case 'view-task-interval': {
      const { openTaskView } = await import('../views/task-view.js');
      openTaskView(intervalTask(ctx));
      return;
    }

    case 'view-task-quota': {
      const { openTaskView } = await import('../views/task-view.js');
      openTaskView(quotaTask(ctx));
      return;
    }

    case 'view-task-single': {
      const { openTaskView } = await import('../views/task-view.js');
      openTaskView(singleTask(ctx));
      return;
    }

    case 'view-task-folder':
      if (ctx.folder) {
        const { openTaskView } = await import('../views/task-view.js');
        openTaskView(ctx.folder);
      }
      return;

    case 'view-archive-list': {
      const { openArchiveView } = await import('../views/archive-view.js');
      openArchiveView();
      return;
    }

    case 'view-log-list': {
      const { openLogView } = await import('../views/log-view.js');
      openLogView();
      return;
    }

    case 'view-calibration': {
      const { openPriorityTest } = await import('../views/priority-test.js');
      if (mood) openPriorityTest(mood);
      return;
    }

    case 'modal-burger': {
      const { openBurgerMenu } = await import('../views/burger-menu.js');
      openBurgerMenu();
      return;
    }

    case 'modal-mood-new': {
      const { openMoodModal } = await import('../views/mood-modal.js');
      openMoodModal(null);
      return;
    }

    case 'modal-mood-edit': {
      const { openMoodModal } = await import('../views/mood-modal.js');
      openMoodModal(mood);
      return;
    }

    case 'modal-sorting': {
      const { openSortingModal } = await import('../views/sorting-modal.js');
      if (mood) openSortingModal(mood);
      return;
    }

    case 'modal-task-add': {
      const { openAddTaskModal } = await import('../views/task-modal.js');
      openAddTaskModal(ctx.folder ? ctx.folder.name : (ctx.root ? ctx.root.name : 'Задачи'));
      return;
    }

    case 'modal-task-edit': {
      const { openEditTaskModal } = await import('../views/task-modal.js');
      openEditTaskModal(ctx.anyTask || syntheticTask());
      return;
    }

    case 'modal-task-delete': {
      const { openDeleteTaskModal } = await import('../views/task-modal.js');
      openDeleteTaskModal(ctx.anyTask || syntheticTask());
      return;
    }

    case 'modal-task-subtask': {
      const { openAddSubtaskModal } = await import('../views/task-modal.js');
      openAddSubtaskModal(ctx.anyTask || syntheticTask());
      return;
    }

    case 'modal-description': {
      const { openDescriptionModal } = await import('../views/description-modal.js');
      openDescriptionModal('Пример описания задачи для проверки интерфейса.');
      return;
    }

    case 'modal-image-picker': {
      const { openImagePicker } = await import('../views/image-picker.js');
      openImagePicker('');
      return;
    }

    case 'modal-schedule-interval': {
      const { openScheduleModal } = await import('../views/schedule-modal.js');
      openScheduleModal(scheduleDraft('interval'));
      return;
    }

    case 'modal-schedule-quota': {
      const { openScheduleModal } = await import('../views/schedule-modal.js');
      openScheduleModal(scheduleDraft('quota'));
      return;
    }

    case 'modal-schedule-error': {
      const { openScheduleModal } = await import('../views/schedule-modal.js');
      const draft = scheduleDraft('quota');
      draft.quota = {
        count: 5,
        period: 'custom',
        periodMinutes: 10 * 60,
        minGap: { mode: 'time', value: 3 * 60 }
      };
      openScheduleModal(draft);
      return;
    }

    case 'modal-completion-interval': {
      const { openCompletionModal } = await import('../views/completion-modal.js');
      openCompletionModal(intervalTask(ctx), mood && mood.id);
      return;
    }

    case 'modal-completion-quota': {
      const { openCompletionModal } = await import('../views/completion-modal.js');
      openCompletionModal(quotaTask(ctx), mood && mood.id);
      return;
    }

    case 'modal-timer': {
      const { openTimerModal } = await import('../views/timer-modal.js');
      openTimerModal(intervalTask(ctx), mood && mood.id);
      return;
    }

    case 'modal-add-task-panel': {
      const { openAddTaskPanel } = await import('../views/add-task-panel.js');
      openAddTaskPanel();
      return;
    }

    default:
      console.warn('Неизвестное UI-состояние', id);
  }
}
