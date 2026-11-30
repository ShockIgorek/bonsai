const STORAGE_KEY = 'bonsai-tasks-tree';
const EMPTY_TREE = { name: 'Мои задачи', children: [] };
const LEGACY_ROOT_NAMES = new Set(['проживем как нибудь']);

/**
 * Проставляет id узлам без id (старые данные/demoTree) и сохраняет их.
 * Нумерация повторяет ту, что раньше генерировал buildNavIndex,
 * чтобы ссылки на задачи (например, скрытие по настроению) не сломались.
 */
function collectIds(node, used) {
  if (node.id) used.add(node.id);
  if (Array.isArray(node.children)) {
    node.children.forEach(child => collectIds(child, used));
  }
}

function ensureIds(node, state) {
  if (!node.id) {
    let id;
    do {
      id = `n${++state.n}`;
    } while (state.used.has(id));
    node.id = id;
    state.used.add(id);
    state.changed = true;
  }
  if (Array.isArray(node.children)) {
    node.children.forEach(child => ensureIds(child, state));
  }
}

/**
 * Старые задачи могли не иметь type. Если есть интервал — это циклическая,
 * иначе одноразовая. Папкам type не нужен.
 */
function ensureTypes(node, state) {
  const isLeaf = !Array.isArray(node.children) || node.children.length === 0;

  if (isLeaf && node.type !== 'cyclic' && node.type !== 'single') {
    const hasInterval = node.interval && Number(node.interval.totalMinutes) > 0;
    node.type = hasInterval ? 'cyclic' : 'single';
    state.changed = true;
  }

  if (Array.isArray(node.children)) {
    node.children.forEach(child => ensureTypes(child, state));
  }
}

/**
 * Получить текущее дерево задач.
 * Если в localStorage ничего нет — создаём пустое дерево.
 */
export function getTasksTree() {
  const saved = localStorage.getItem(STORAGE_KEY);
  let tree = null;
  let needsSave = false;

  if (saved) {
    try {
      tree = JSON.parse(saved);
    } catch (e) {
      console.warn('Ошибка парсинга дерева задач, создаём пустое дерево');
    }
  }

  if (!tree) {
    // Новый origin начинается с пустого дерева, а не с демо-задач.
    tree = JSON.parse(JSON.stringify(EMPTY_TREE));
    needsSave = true;
  }

  const state = { n: 0, changed: false, used: new Set() };

  if (!tree.name || LEGACY_ROOT_NAMES.has(String(tree.name).trim())) {
    tree.name = 'Мои задачи';
    state.changed = true;
  }

  collectIds(tree, state.used);
  ensureIds(tree, state);
  ensureTypes(tree, state);

  if (needsSave || state.changed) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tree));
  }

  return tree;
}

/**
 * Сохранить дерево задач.
 */
export function saveTasksTree(tree) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tree));
}

/**
 * Сбросить дерево к пустому состоянию.
 */
export function resetTasksTree() {
  localStorage.removeItem(STORAGE_KEY);
  return getTasksTree();
}
