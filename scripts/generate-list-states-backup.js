import fs from 'node:fs';
import path from 'node:path';

const now = Date.now();
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const ROOT = 'Bonsai · состояния';
const FOLDER = 'Состояния задач';

const LOCAL_IMAGES = {
  active: '/test-images/active.jpg',
  bonsai: '/test-images/bonsai.jpg',
  desk: '/test-images/desk.jpg',
  forest: '/test-images/forest.jpg',
  timer: '/test-images/timer-running.jpg',
  water: '/test-images/water.jpg'
};

const IMAGE_BY_TASK = {
  'state-active': LOCAL_IMAGES.active,
  'state-streak': LOCAL_IMAGES.bonsai,
  'state-timer-running': LOCAL_IMAGES.timer,
  'state-timer-paused': LOCAL_IMAGES.desk,
  'state-cooling': LOCAL_IMAGES.water,
  'state-bonus': LOCAL_IMAGES.active,
  'state-long-cooldown': LOCAL_IMAGES.forest,
  'state-quota-active': LOCAL_IMAGES.water,
  'state-quota-partial': LOCAL_IMAGES.water,
  'state-quota-gap': LOCAL_IMAGES.water,
  'state-quota-done': LOCAL_IMAGES.bonsai,
  'state-quota-week': LOCAL_IMAGES.forest,
  'state-single': LOCAL_IMAGES.desk,
  'state-hidden': LOCAL_IMAGES.forest,
  'home-cooling': LOCAL_IMAGES.water,
  'home-active': LOCAL_IMAGES.desk
};

function image(seed) {
  // Локальные фото лежат в public/test-images и не зависят от внешних CDN.
  return IMAGE_BY_TASK[seed] || LOCAL_IMAGES.bonsai;
}

function entry(at, difficulty = 5) {
  return { at, difficulty, moodId: 'default', actualMinutes: null };
}

function intervalTask(id, name, options = {}) {
  return {
    id,
    name,
    desc: options.desc || '',
    type: 'cyclic',
    image: options.image === undefined ? image(id) : options.image,
    priority: options.priority ?? 6,
    difficulty: options.difficulty ?? 5,
    timeScore: options.timeScore ?? 4,
    duration: { estimated: options.minutes ?? 20, actual: null },
    interval: { totalMinutes: options.intervalMinutes ?? 8 * 60 },
    completionHistory: options.history || []
  };
}

function quotaTask(id, name, options = {}) {
  return {
    id,
    name,
    desc: options.desc || '',
    type: 'cyclic',
    image: options.image === undefined ? image(id) : options.image,
    priority: options.priority ?? 6,
    difficulty: options.difficulty ?? 4,
    quota: {
      count: options.count ?? 5,
      period: options.period || 'day',
      periodMinutes: options.periodMinutes ?? 24 * 60,
      minGap: options.minGap || { mode: 'time', value: 0 },
      sessionStartedAt: options.sessionStartedAt ?? null,
      sessionDeadline: options.sessionDeadline ?? null
    },
    completionHistory: options.history || []
  };
}

const timerStart = now - 2 * HOUR;
const timerGapStart = now - 3 * HOUR;

const tasks = [
  intervalTask('state-active', 'Активная без таймера', {
    desc: 'Обычная задача без истории и таймера.',
    priority: 7,
    intervalMinutes: 8 * 60
  }),
  intervalTask('state-streak', 'Активная с серией', {
    desc: 'Десять завершённых циклов, серия видна в полоске.',
    priority: 8,
    intervalMinutes: 2 * 24 * 60,
    history: Array.from({ length: 10 }, (_, index) => entry(now - (3 + (9 - index) * 2) * DAY, 4))
  }),
  intervalTask('state-timer-running', 'Таймер идёт', {
    desc: 'Таймер запущен: рамка должна мягко пульсировать.',
    priority: 9,
    intervalMinutes: 4 * 60
  }),
  intervalTask('state-timer-paused', 'Таймер на паузе', {
    desc: 'Таймер стоит на паузе: акцентная рамка без анимации.',
    priority: 7,
    intervalMinutes: 4 * 60
  }),
  intervalTask('state-cooling', 'Кулдаун 25%', {
    desc: 'Последнее выполнение час назад, интервал 4 часа.',
    priority: 6,
    intervalMinutes: 4 * 60,
    history: [entry(now - HOUR, 5)]
  }),
  intervalTask('state-bonus', 'Бонус +25%', {
    desc: 'Задача восстановилась и получает бонус до 150% интервала.',
    priority: 6,
    intervalMinutes: 4 * 60,
    history: [entry(now - 5 * HOUR, 6)]
  }),
  intervalTask('state-long-cooldown', 'Долгий кулдаун', {
    desc: 'Недельный интервал, восстановление ещё далеко.',
    priority: 5,
    intervalMinutes: 7 * 24 * 60,
    history: [entry(now - DAY, 7)]
  }),
  quotaTask('state-quota-active', 'Квота 1/5', {
    desc: 'Сессия началась, выполнена одна часть квоты.',
    priority: 8,
    count: 5,
    sessionStartedAt: timerStart,
    sessionDeadline: timerStart + DAY,
    history: [entry(timerStart + 10 * MINUTE, 3)]
  }),
  quotaTask('state-quota-partial', 'Квота 3/5', {
    desc: 'Три выполнения из пяти, дедлайн ещё не близко.',
    priority: 6,
    count: 5,
    sessionStartedAt: now - 6 * HOUR,
    sessionDeadline: now - 6 * HOUR + DAY,
    history: [
      entry(now - 5.5 * HOUR, 4),
      entry(now - 4 * HOUR, 4),
      entry(now - 2 * HOUR, 3)
    ]
  }),
  quotaTask('state-quota-gap', 'Квота: минимальный интервал', {
    desc: 'Следующее выполнение заблокировано минимальным интервалом.',
    priority: 7,
    count: 5,
    minGap: { mode: 'time', value: 2 * 60 },
    sessionStartedAt: timerGapStart,
    sessionDeadline: timerGapStart + DAY,
    history: [entry(now - 30 * MINUTE, 4)]
  }),
  quotaTask('state-quota-done', 'Квота 5/5', {
    desc: 'Квота закрыта, задача ждёт дедлайна.',
    priority: 5,
    count: 5,
    sessionStartedAt: now - 4 * HOUR,
    sessionDeadline: now - 4 * HOUR + DAY,
    history: [
      entry(now - 3.8 * HOUR, 3),
      entry(now - 3.2 * HOUR, 3),
      entry(now - 2.6 * HOUR, 2),
      entry(now - 2 * HOUR, 4),
      entry(now - 1.4 * HOUR, 3)
    ]
  }),
  quotaTask('state-quota-week', 'Квота 3 раза в неделю', {
    desc: 'Недельная квота, выполнена одна часть.',
    priority: 6,
    count: 3,
    period: 'week',
    periodMinutes: 7 * 24 * 60,
    sessionStartedAt: now - 2 * DAY,
    sessionDeadline: now - 2 * DAY + 7 * DAY,
    history: [entry(now - 2 * DAY + 2 * HOUR, 5)]
  }),
  {
    id: 'state-single',
    name: 'Одноразовая',
    desc: 'Одноразовая задача с дедлайном.',
    type: 'single',
    image: image('state-single'),
    priority: 7,
    difficulty: 3,
    timeScore: 2,
    duration: { estimated: 15, actual: null },
    deadline: new Date(now + 2 * DAY).toISOString().slice(0, 10),
    completionHistory: []
  },
  intervalTask('state-hidden', 'Скрытая в «Устал»', {
    desc: 'Должна появиться в зоне скрытых настроения «Устал».',
    priority: 4,
    intervalMinutes: 24 * 60
  }),
  intervalTask('state-no-image', 'Без картинки', {
    desc: 'Проверка заглушки слева.',
    image: '',
    priority: 3,
    intervalMinutes: 6 * 60
  })
];

const homeTasks = [
  intervalTask('home-cooling', 'Полить цветы', {
    desc: 'Домашняя задача с кулдауном.',
    priority: 5,
    intervalMinutes: 12 * 60,
    history: [entry(now - 2 * HOUR, 2)]
  }),
  intervalTask('home-active', 'Разобрать стол', {
    desc: 'Активная домашняя задача.',
    priority: 6,
    intervalMinutes: 24 * 60
  })
];

const tasksTree = {
  name: ROOT,
  children: [
    { name: FOLDER, children: tasks },
    { name: 'Дом', children: homeTasks }
  ]
};

const testTimers = {
  'state-timer-running': {
    taskId: 'state-timer-running',
    taskName: 'Таймер идёт',
    taskPath: [ROOT, FOLDER, 'Таймер идёт'],
    moodId: 'default',
    startedAt: now - 12 * MINUTE,
    accumulatedMs: 0,
    isPaused: false,
    lastStartedAt: now - 12 * MINUTE,
    updatedAt: now - 12 * MINUTE
  },
  'state-timer-paused': {
    taskId: 'state-timer-paused',
    taskName: 'Таймер на паузе',
    taskPath: [ROOT, FOLDER, 'Таймер на паузе'],
    moodId: 'default',
    startedAt: 0,
    accumulatedMs: 18 * MINUTE,
    isPaused: true,
    lastStartedAt: now - 40 * MINUTE,
    updatedAt: now - 20 * MINUTE
  }
};

const backup = {
  app: 'bonsai',
  kind: 'full-backup',
  version: 1,
  exportedAt: new Date(now).toISOString(),
  buildId: 'list-states-test',
  includesImages: false,
  data: {
    tasksTree,
    moods: [
      {
        id: 'default',
        name: 'Норма',
        description: 'Все состояния списка',
        theme: 'bonsai',
        image: '',
        hiddenTasks: [],
        priorities: {}
      },
      {
        id: 'tired',
        name: 'Устал',
        description: 'Проверка скрытых задач',
        theme: 'ember',
        image: '',
        hiddenTasks: ['state-hidden'],
        priorities: {}
      }
    ],
    archive: [],
    log: [],
    settings: {
      theme: 'bonsai',
      activeMood: 'default',
      showHidden: 'false',
      currentMode: 'list'
    },
    extra: {},
    testTimers
  }
};

const outputDir = path.resolve('test-backup');
fs.mkdirSync(outputDir, { recursive: true });
const outputFile = path.join(outputDir, 'bonsai-list-states-backup.json');
fs.writeFileSync(outputFile, JSON.stringify(backup, null, 2));

console.log(`Создан тестовый бэкап: ${outputFile}`);
console.log(`Задач: ${tasks.length + homeTasks.length}, настроений: 2, таймеров: ${Object.keys(testTimers).length}`);
console.log('Состояния:');
console.log('  state-active             активная без таймера');
console.log('  state-streak             активная с серией');
console.log('  state-timer-running      таймер идёт');
console.log('  state-timer-paused       таймер на паузе');
console.log('  state-cooling            кулдаун 25%');
console.log('  state-bonus              бонус +25%');
console.log('  state-long-cooldown      недельный кулдаун');
console.log('  state-quota-active       квота 1/5');
console.log('  state-quota-partial      квота 3/5');
console.log('  state-quota-gap          минимальный интервал квоты');
console.log('  state-quota-done         квота 5/5, ждёт дедлайн');
console.log('  state-quota-week         недельная квота 1/3');
console.log('  state-single             одноразовая');
console.log('  state-hidden             скрыта в «Устал»');
console.log('  state-no-image           без картинки');
console.log('  home-*                   вторая папка для средних');
console.log('\nИмпортируй файл сразу после генерации: кулдауны зависят от текущего времени.');
