import { getTasksTree, saveTasksTree } from '../data/tasks-store.js';
import { ICONS } from '../utils/icons.js';
import {
  createFullBackup,
  createFullBackupWithImages,
  validateFullBackup,
  getBackupSummary,
  restoreFullBackup
} from '../data/backup-store.js';

function formatBackupDate(timestamp) {
  if (!timestamp) return 'дата неизвестна';
  return new Date(timestamp).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

/**
 * Открывает бургер-меню (полноэкранный экран).
 */
import { getActivityDeckSort, setActivityDeckSort, DECK_SORT_GROUPS } from '../data/deck-sort.js';
import { getActiveActivity } from '../data/activities-store.js';

export function openBurgerMenu() {
  const screen = document.createElement('div');
  screen.className = 'burger-screen';
  screen.style.cssText = `
    position: absolute;
    inset: 0;
    background: var(--bg-main);
    color: var(--text-main);
    z-index: 1000;
    display: flex;
    flex-direction: column;
    padding: 0 16px;
    box-sizing: border-box;
  `;
  screen.innerHTML = `
    <div class="screen-header">
      <button class="back-btn" id="burger-close" type="button" aria-label="Закрыть">${ICONS.back}</button>
      <h1 class="screen-header-title">Меню</h1>
      <span class="screen-header-side"></span>
    </div>

    <div class="burger-body" style="flex: 1; overflow-y: auto; padding: 4px 0 24px; display: flex; flex-direction: column; gap: 12px;">
      <button id="burger-log" class="btn-save" style="background: var(--bg-panel); color: var(--text-main); text-align: left; padding: 16px; font-size: 16px;">
        Лог выполнения
      </button>
      <button id="burger-archive" class="btn-save" style="background: var(--bg-panel); color: var(--text-main); text-align: left; padding: 16px; font-size: 16px;">
        Архив
      </button>
      <button id="burger-day" class="btn-save" style="background: var(--bg-panel); color: var(--text-main); text-align: left; padding: 16px; font-size: 16px;">
        Граница нового дня
      </button>
      <button id="burger-notifications" class="btn-save" style="background: var(--bg-panel); color: var(--text-main); text-align: left; padding: 16px; font-size: 16px;">
        Уведомления
      </button>
      <button id="burger-task-stats" class="btn-save" style="background: var(--bg-panel); color: var(--text-main); text-align: left; padding: 16px; font-size: 16px;">
        Статистика задач
      </button>
      <button id="burger-tournament" class="btn-save" style="background: var(--bg-panel); color: var(--text-main); text-align: left; padding: 16px; font-size: 16px;">
        Турнир важности
      </button>
      <button id="burger-recovery-migration" class="btn-save" style="background: var(--bg-panel); color: var(--text-main); text-align: left; padding: 16px; font-size: 16px;">
        Переезд: интервал → минимальный отдых
      </button>

      <div id="burger-deck-sort-title" style="font-size: 11px; font-weight: 700; letter-spacing: 0.4px; text-transform: uppercase; color: var(--text-muted); margin-top: 4px;">
        Сортировка колоды
      </div>
      <div id="burger-deck-sort" style="display: flex; flex-direction: column; gap: 10px;"></div>

      <div style="font-size: 11px; font-weight: 700; letter-spacing: 0.4px; text-transform: uppercase; color: var(--text-muted); margin-top: 4px;">
        Полный бэкап
      </div>
      <button id="burger-full-backup" class="btn-save" style="background: var(--bg-panel); color: var(--text-main); text-align: left; padding: 16px; font-size: 16px;">
        Скачать полный бэкап (без фото)
      </button>
      <button id="burger-full-backup-photos" class="btn-save" style="background: var(--bg-panel); color: var(--text-main); text-align: left; padding: 16px; font-size: 16px;">
        Скачать полный бэкап с фото
      </button>
      <button id="burger-full-import" class="btn-save" style="background: var(--bg-panel); color: var(--text-main); text-align: left; padding: 16px; font-size: 16px;">
        Импорт полного бэкапа
      </button>
      <input type="file" id="burger-full-file-input" accept=".json,application/json" style="display: none;" />

      <div style="font-size: 11px; font-weight: 700; letter-spacing: 0.4px; text-transform: uppercase; color: var(--text-muted); margin-top: 4px;">
        Яндекс.Диск
      </div>
      <button id="burger-cloud-upload" class="btn-save" style="background: var(--bg-panel); color: var(--text-main); text-align: left; padding: 16px; font-size: 16px;">
        Выгрузить базу на Диск
      </button>
      <button id="burger-cloud-download" class="btn-save" style="background: var(--bg-panel); color: var(--text-main); text-align: left; padding: 16px; font-size: 16px;">
        Загрузить базу с Диска
      </button>
      <button id="burger-cloud" class="btn-save" style="background: var(--bg-panel); color: var(--text-main); text-align: left; padding: 16px; font-size: 16px;">
        Настроить токен Яндекс.Диска
      </button>

      <div style="font-size: 11px; font-weight: 700; letter-spacing: 0.4px; text-transform: uppercase; color: var(--text-muted); margin-top: 4px;">
        Только задачи
      </div>
      <button id="burger-export" class="btn-save" style="background: var(--bg-panel); color: var(--text-main); text-align: left; padding: 16px; font-size: 16px;">
        Экспорт только задач
      </button>
      <button id="burger-import" class="btn-save" style="background: var(--bg-panel); color: var(--text-main); text-align: left; padding: 16px; font-size: 16px;">
        Импорт только задач
      </button>
      <input type="file" id="burger-file-input" accept=".json,application/json" style="display: none;" />

      <!-- Разделитель -->
      <div style="flex: 1;"></div>

      <!-- Кнопка "Очистить всё" (внизу) -->
      <button id="burger-clear" class="btn-save" style="background: #e5484d; color: white; text-align: left; padding: 16px; font-size: 16px;">
        Очистить все задачи
      </button>
      <div style="padding-top: 4px; text-align: center; font-size: 11px; color: var(--text-muted);">
        сборка ${__BUILD_ID__}
      </div>
    </div>
  `;
  document.getElementById('app').appendChild(screen);

  const close = () => {
    screen.remove();
    // Настройки могли изменить сортировку — перерисовываем текущий экран.
    const mode = localStorage.getItem('bonsai-current-mode') || 'tinder';
    import('../router.js').then(module => module.showMainView(mode));
  };

  screen.querySelector('#burger-log').addEventListener('click', () => {
    import('./log-view.js').then(module => module.openLogView());
  });

  screen.querySelector('#burger-archive').addEventListener('click', () => {
    import('./archive-view.js').then(module => module.openArchiveView({
      onRestored: () => {
        const mode = localStorage.getItem('bonsai-current-mode') || 'tinder';
        import('../router.js').then(router => router.showMainView(mode));
      }
    }));
  });

  screen.querySelector('#burger-tournament')?.addEventListener('click', () => {
    screen.remove();
    import('./importance-tournament.js').then(module => {
      module.openImportanceTournament(() => {
        const mode = localStorage.getItem('bonsai-current-mode') || 'tinder';
        import('../router.js').then(router => router.showMainView(mode));
      });
    });
  });

  screen.querySelector('#burger-notifications').addEventListener('click', () => {
    import('./notifications-settings.js').then(module => module.openNotificationSettings());
  });

  screen.querySelector('#burger-task-stats').addEventListener('click', () => {
    import('./task-stats-view.js').then(module => module.openTaskStatsView());
  });

  screen.querySelector('#burger-day').addEventListener('click', () => {
    import('./day-settings-modal.js').then(module => module.openDaySettingsModal(() => {
      const mode = localStorage.getItem('bonsai-current-mode') || 'tinder';
      import('../router.js').then(router => router.showMainView(mode));
    }));
  });

  screen.querySelector('#burger-recovery-migration').addEventListener('click', () => {
    import('./recovery-migration.js').then(module => module.openRecoveryMigration(() => {
      const mode = localStorage.getItem('bonsai-current-mode') || 'tinder';
      import('../router.js').then(router => router.showMainView(mode));
    }));
  });

  // Вспомогательная функция для скачивания
  function downloadFile(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function shareOrDownload(blob, fileName, title) {
    if (navigator.share && navigator.canShare) {
      const file = new File([blob], fileName, { type: 'application/json' });
      if (navigator.canShare({ files: [file] })) {
        navigator.share({
          files: [file],
          title,
          text: 'Сохрани файл в удобное место'
        }).catch(() => {
          downloadFile(blob, fileName);
        });
        return;
      }
    }

    downloadFile(blob, fileName);
  }

  function downloadJson(data, fileName, title) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    shareOrDownload(blob, fileName, title);
  }

  // Закрыть
  const renderDeckSort = () => {
    const box = screen.querySelector('#burger-deck-sort');
    if (!box) return;
    const active = getActiveActivity();
    const activeId = active ? active.id : '';
    const current = getActivityDeckSort(activeId);

    const title = screen.querySelector('#burger-deck-sort-title');
    if (title) {
      title.textContent = active ? `Сортировка · ${active.name}` : 'Сортировка колоды';
    }

    box.innerHTML = DECK_SORT_GROUPS.map(group => `
      <div style="display: flex; flex-direction: column; gap: 6px;">
        <div style="font-size: 11px; color: var(--text-muted);">${group.title}</div>
        <div style="display: flex; gap: 8px;">
          ${group.options.map(option => {
            const active = current.metric === group.metric && current.order === option.order;
            return `<button class="deck-sort-option ${active ? 'is-active' : ''}" type="button"
              data-burger-metric="${group.metric}" data-burger-order="${option.order}">${option.label}</button>`;
          }).join('')}
        </div>
      </div>
    `).join('');

    box.querySelectorAll('[data-burger-metric]').forEach(button => {
      button.addEventListener('click', () => {
        setActivityDeckSort(activeId, {
          metric: button.dataset.burgerMetric,
          order: button.dataset.burgerOrder
        });
        renderDeckSort();
      });
    });
  };

  renderDeckSort();

  screen.querySelector('#burger-close').addEventListener('click', close);

  // Экспорт только задач
  screen.querySelector('#burger-export').addEventListener('click', () => {
    const tree = getTasksTree();

    function cleanTree(node) {
      if (node.image && node.image.startsWith('data:')) {
        node.image = '';
      }
      if (node.children) {
        node.children.forEach(cleanTree);
      }
    }
    cleanTree(tree);

    downloadJson(
      tree,
      `bonsai-tasks-${new Date().toISOString().slice(0, 10)}.json`,
      'Экспорт задач Bonsai'
    );
  });

  // Импорт только задач
  const fileInput = screen.querySelector('#burger-file-input');
  screen.querySelector('#burger-import').addEventListener('click', () => {
    fileInput.click();
  });

  // Экспорт полного бэкапа
  screen.querySelector('#burger-full-backup').addEventListener('click', () => {
    const backup = createFullBackup({ includeImages: false });
    downloadJson(
      backup,
      `bonsai-full-backup-${new Date().toISOString().slice(0, 10)}.json`,
      'Полный бэкап Bonsai'
    );
  });

  // Экспорт полного бэкапа с фото из IndexedDB
  screen.querySelector('#burger-cloud').addEventListener('click', () => {
    import('./cloud-modal.js').then(module => module.openCloudModal());
  });

  screen.querySelector('#burger-cloud-upload').addEventListener('click', () => {
    import('./cloud-sync.js').then(module => module.uploadDatabaseToDisk());
  });

  screen.querySelector('#burger-cloud-download').addEventListener('click', () => {
    import('./cloud-sync.js').then(module => module.downloadDatabaseFromDisk());
  });

  screen.querySelector('#burger-full-backup-photos').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    const originalText = button.textContent;
    button.disabled = true;
    button.textContent = 'Собираю фото...';

    try {
      const backup = await createFullBackupWithImages();
      downloadJson(
        backup,
        `bonsai-full-backup-with-photos-${new Date().toISOString().slice(0, 10)}.json`,
        'Полный бэкап Bonsai с фото'
      );
    } catch (err) {
      console.error('Не удалось собрать бэкап с фото', err);
      alert('Не удалось собрать бэкап с фото. Попробуй ещё раз.');
    } finally {
      button.disabled = false;
      button.textContent = originalText;
    }
  });

  // Импорт полного бэкапа
  const fullFileInput = screen.querySelector('#burger-full-file-input');
  screen.querySelector('#burger-full-import').addEventListener('click', () => {
    fullFileInput.click();
  });

  // Очистить всё (с подтверждением)
  screen.querySelector('#burger-clear').addEventListener('click', () => {
    const confirmText = prompt('Это удалит ВСЕ задачи безвозвратно.\nВведите слово "удалить" для подтверждения:');
    if (confirmText === 'удалить') {
      const emptyTree = { name: 'Мои задачи', children: [] };
      saveTasksTree(emptyTree);
      alert('Все задачи удалены.');
      close();
      location.reload();
    } else if (confirmText !== null) {
      alert('Отменено. Слово не совпало.');
    }
  });

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target.result);
        if (!data || typeof data !== 'object' || !data.name) {
          alert('Ошибка: файл не похож на дерево задач Bonsai');
          return;
        }
        saveTasksTree(data);
        alert('Импорт успешен. Дерево задач загружено.');
        close();
        location.reload();
      } catch (err) {
        alert('Ошибка чтения файла: ' + err.message);
      } finally {
        fileInput.value = '';
      }
    };
    reader.readAsText(file);
  });

  fullFileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();

    reader.onload = (event) => {
      try {
        const backup = JSON.parse(event.target.result);
        const error = validateFullBackup(backup);
        if (error) {
          alert(error);
          return;
        }

        const summary = getBackupSummary(backup);
        const lines = [
          `Дата: ${formatBackupDate(summary.exportedAt)}`,
          `Фото: ${summary.includesImages ? 'включены' : 'не включены'}`,
          `Задач: ${summary.tasks}`,
          `Старых настроений: ${summary.moods}`,
          `Архив: ${summary.archive}`,
          `Лог: ${summary.log}`,
          '',
          'Текущие данные будут заменены.'
        ];

        if (!confirm(`Импортировать полный бэкап?\n\n${lines.join('\n')}`)) return;

        const restored = restoreFullBackup(backup);
        alert(`Импорт завершён.\nЗадач: ${restored.tasks}, старых настроений: ${restored.moods}.`);
        close();
        location.reload();
      } catch (err) {
        alert('Не удалось импортировать бэкап: ' + err.message);
      } finally {
        fullFileInput.value = '';
      }
    };

    reader.readAsText(file);
  });
}
