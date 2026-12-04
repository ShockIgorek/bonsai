export function findNodeById(root, id) {
  if (!root || !id) return null;
  if (root.id === id) return root;

  for (const child of root.children || []) {
    const found = findNodeById(child, id);
    if (found) return found;
  }

  return null;
}

export function removeNodeById(root, id) {
  if (!root || !Array.isArray(root.children)) return null;

  const index = root.children.findIndex(child => child.id === id);
  if (index !== -1) {
    return root.children.splice(index, 1)[0];
  }

  for (const child of root.children) {
    const removed = removeNodeById(child, id);
    if (removed) return removed;
  }

  return null;
}

/**
 * Ищет папку по пути имён. Пустой путь — корень.
 */
export function findFolderByPath(root, pathNames = []) {
  let current = root;

  for (const name of pathNames) {
    const children = Array.isArray(current.children) ? current.children : [];
    const next = children.find(child => (
      child.name === name && Array.isArray(child.children)
    ));
    if (!next) return null;
    current = next;
  }

  return current;
}

export function appendTaskToPath(root, pathNames = [], task) {
  const folder = findFolderByPath(root, pathNames);
  const parent = folder || root;

  if (!Array.isArray(parent.children)) parent.children = [];
  parent.children.push(task);

  return {
    parent,
    usedRoot: !folder && pathNames.length > 0
  };
}

export function createTaskId() {
  return `task_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
}

export function makeUniqueTaskId(root, id) {
  if (!id) return createTaskId();
  return findNodeById(root, id) ? createTaskId() : id;
}

/**
 * Вставляет задачу в папку. Папку можно указать объектом { id, name, isRoot }
 * или строкой с именем (старый способ).
 * Возвращает true, если задача добавлена.
 */
export function insertTaskIntoFolder(root, folder, task) {
  if (!root || !task) return false;

  const target = typeof folder === 'string' ? { name: folder } : (folder || {});

  if (target.isRoot) {
    if (!Array.isArray(root.children)) root.children = [];
    root.children.push(task);
    return true;
  }

  if (target.id) {
    const node = findNodeById(root, target.id);
    if (node) {
      if (!Array.isArray(node.children)) node.children = [];
      node.children.push(task);
      return true;
    }
  }

  if (!target.name) return false;

  function addByName(node, name) {
    if (node.name === name) {
      if (!Array.isArray(node.children)) node.children = [];
      node.children.push(task);
      return true;
    }
    for (const child of node.children || []) {
      if (addByName(child, name)) return true;
    }
    return false;
  }

  return addByName(root, target.name);
}
