# UI-состояния Bonsai

Список экранов, модалок и отдельных состояний для пошаговой правки интерфейса.
Цель: открыть любое состояние по ID без ручного прохождения приложения.

## Экраны

| ID | Состояние |
| --- | --- |
| `screen-moods` | Стартовый экран выбора настроения |
| `screen-moods-empty` | Настроения без задач |
| `screen-themes` | Список тем |
| `screen-themes-for-mood` | Выбор темы для конкретного настроения |
| `screen-tinder-ready` | Тиндер, обычная доступная задача |
| `screen-tinder-cooling` | Тиндер, интервальный кулдаун |
| `screen-tinder-bonus` | Тиндер, бонус +25% |
| `screen-tinder-quota-active` | Тиндер, квота идёт |
| `screen-tinder-quota-gap` | Тиндер, минимальный интервал квоты |
| `screen-tinder-quota-done` | Тиндер, квота закрыта |
| `screen-tinder-end` | Экран «Все задачи просмотрены» |
| `screen-tinder-empty` | Экран «Пока нет задач» |
| `screen-tinder-create` | Панель создания задачи с большим плюсом |
| `screen-list-flat` | Список без группировки |
| `screen-list-grouped` | Список со средними по папкам |
| `screen-list-search-empty` | Список: поиск без результатов |
| `screen-list-hidden` | Список с показом скрытых задач |
| `screen-nav-root` | Навигация в корне |
| `screen-nav-folder` | Навигация внутри папки |
| `screen-nav-hidden` | Навигация с показом скрытых |
| `screen-nav-drag` | Навигация с активным перетаскиванием |

## Экраны-просмотры

| ID | Состояние |
| --- | --- |
| `view-task-interval` | Задача: интервальная циклическая |
| `view-task-quota` | Задача: квота |
| `view-task-single` | Задача: одноразовая |
| `view-task-folder` | Папка |
| `view-archive-empty` | Архив пуст |
| `view-archive-list` | Архив с записями |
| `view-log-empty` | Лог пуст |
| `view-log-list` | Лог с записями |
| `view-calibration-importance` | Калибровка: вопрос о важности |
| `view-calibration-time` | Калибровка: вопрос о времени |
| `view-calibration-difficulty` | Калибровка: вопрос о сложности |
| `view-calibration-progress` | Калибровка: высокий прогресс |

## Модалки

| ID | Состояние |
| --- | --- |
| `modal-burger` | Бургер-меню |
| `modal-mood-new` | Новое настроение |
| `modal-mood-edit` | Редактирование настроения |
| `modal-mood-delete` | Удаление настроения |
| `modal-sorting` | Веса и направления сортировки |
| `modal-task-add-single` | Добавление одноразовой задачи |
| `modal-task-add-cyclic` | Добавление циклической задачи |
| `modal-task-add-quota` | Добавление задачи с квотой |
| `modal-task-edit-interval` | Редактирование интервальной задачи |
| `modal-task-edit-quota` | Редактирование задачи с квотой |
| `modal-task-delete` | Удаление задачи |
| `modal-task-subtask` | Добавление подзадачи |
| `modal-description` | Описание задачи |
| `modal-image-picker` | Выбор фото |
| `modal-schedule-interval` | Дополнительные параметры: интервал |
| `modal-schedule-quota` | Дополнительные параметры: квота |
| `modal-schedule-error` | Дополнительные параметры: ошибка минимального интервала |
| `modal-completion-interval` | Выполнение интервальной задачи |
| `modal-completion-timer` | Выполнение задачи с таймером |
| `modal-completion-quota` | Выполнение задачи с квотой |
| `modal-timer-empty` | Таймер не запущен |
| `modal-timer-running` | Таймер идёт |
| `modal-timer-paused` | Таймер на паузе |
| `modal-timer-other` | Идёт другой таймер |
| `modal-wake` | Предложение обновить задачи после пробуждения |
| `modal-add-task-panel` | Панель создания из Тиндера |

## Отдельные элементы

| ID | Состояние |
| --- | --- |
| `state-list-swipe-hide` | Список: свайп вправо раскрывает «Скрыть» |
| `state-list-swipe-show` | Список: свайп вправо раскрывает «Показать» |
| `state-list-actions` | Список: кнопки выполнить / Тиндер / Навигация |
| `state-list-progress` | Список: мини-полоса серии и квоты |
| `state-tinder-header-timer` | Шапка: активный таймер |
| `state-tinder-header-paused` | Шапка: таймер на паузе |
| `state-tinder-bonus-badge` | Бейдж бонуса |
| `state-tinder-quota-label` | Подпись квоты на карточке |
| `state-mood-hidden-badge` | Метка скрытой задачи |
| `state-empty` | Пустые состояния списка, архива, лога |

## Функция открытия

Планируемый модуль: `src/dev/ui-states.js`.

```js
openUiState('modal-completion-quota');
openUiState('screen-list-grouped');
openUiState('modal-schedule-error');
```

Требования:

- Работает с текущими задачами и настроениями, но при отсутствии подходящей задачи создаёт синтетическую.
- Не сохраняет изменения в реальные данные при просмотре.
- Для экранов вызывает роутер, для модалок — соответствующий `open…` из `views`.
- Для состояний с таймером, кулдауном и квотой подставляет нужные метки времени.
- Галерея состояний доступна по `?ui=states` и содержит кнопки по всем ID.
- После закрытия модалки возвращает галерею, а не главный экран.

## Порядок правок

1. Экраны и навигация.
2. Карточка Тиндера и все её состояния.
3. Список, строки, свайпы и полосы прогресса.
4. Модалки задач и расписания.
5. Выполнение, таймеры, квоты.
6. Настроения, темы, сортировка.
7. Архив, лог, калибровка.
8. Пустые состояния, ошибки и подтверждения.
