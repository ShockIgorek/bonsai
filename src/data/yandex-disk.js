const TOKEN_KEY = 'bonsai-yandex-token';
const API = 'https://cloud-api.yandex.net/v1/disk';
const APP_FOLDER = 'app:/Bonsai';
const PHOTOS_FOLDER = 'app:/Bonsai/photos';
const BACKUPS_FOLDER = 'app:/Bonsai/backups';

export function getYandexToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function saveYandexToken(token) {
  const value = String(token || '').trim();
  if (value) localStorage.setItem(TOKEN_KEY, value);
  else localStorage.removeItem(TOKEN_KEY);
}

export function clearYandexToken() {
  localStorage.removeItem(TOKEN_KEY);
}

function authHeaders(token, extra = {}) {
  return {
    Accept: 'application/json',
    Authorization: `OAuth ${token}`,
    ...extra
  };
}

async function readError(response) {
  try {
    const data = await response.json();
    return data.description || data.message || `HTTP ${response.status}`;
  } catch (err) {
    return `HTTP ${response.status}`;
  }
}

async function apiRequest(token, path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: authHeaders(token, options.headers || {})
  });

  if (!response.ok) {
    throw new Error(await readError(response));
  }

  if (response.status === 204) return null;
  return response.json();
}

export async function checkYandexConnection(token = getYandexToken()) {
  if (!token) throw new Error('Токен не задан');

  // При доступе только к папке приложения нельзя читать общую информацию
  // о Диске (GET /), но корень app:/ доступен.
  const folder = await apiRequest(
    token,
    `/resources?path=${encodeURIComponent('app:/')}`
  );

  return {
    user: null,
    totalSpace: null,
    usedSpace: null,
    folder
  };
}

export async function ensureFolder(token, path) {
  const response = await fetch(
    `${API}/resources?path=${encodeURIComponent(path)}`,
    {
      method: 'PUT',
      headers: authHeaders(token)
    }
  );

  if (!response.ok && response.status !== 409) {
    throw new Error(await readError(response));
  }
}

async function uploadBlob(token, path, blob) {
  const upload = await apiRequest(
    token,
    `/resources/upload?path=${encodeURIComponent(path)}&overwrite=true`
  );

  if (!upload || !upload.href) {
    throw new Error('Яндекс.Диск не выдал ссылку для загрузки');
  }

  const response = await fetch(upload.href, {
    method: 'PUT',
    body: blob,
    headers: {
      'Content-Type': blob.type || 'application/octet-stream'
    }
  });

  if (!response.ok) {
    throw new Error(`Не удалось загрузить файл: HTTP ${response.status}`);
  }
}

export async function uploadLatestBackup(token, backup) {
  await ensureFolder(token, APP_FOLDER);
  await ensureFolder(token, BACKUPS_FOLDER);

  const path = `${BACKUPS_FOLDER}/latest.json`;
  const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
  await uploadBlob(token, path, blob);
  return path;
}

export async function downloadLatestBackup(token) {
  const path = `${BACKUPS_FOLDER}/latest.json`;
  const info = await apiRequest(
    token,
    `/resources/download?path=${encodeURIComponent(path)}`
  );

  if (!info || !info.href) {
    throw new Error('На Диске нет файла latest.json');
  }

  const response = await fetch(info.href);
  if (!response.ok) {
    throw new Error(`Не удалось скачать бэкап: HTTP ${response.status}`);
  }

  return response.json();
}

export async function uploadBackup(token, backup) {
  await ensureFolder(token, APP_FOLDER);
  await ensureFolder(token, BACKUPS_FOLDER);

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const path = `${BACKUPS_FOLDER}/bonsai-${stamp}.json`;
  const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });

  await uploadBlob(token, path, blob);
  return path;
}

/**
 * Загружает все фото задач из IndexedDB в app:/Bonsai/photos.
 * В задаче сохраняет imageCloud — путь на Диске.
 */
export async function uploadTaskPhotos(token, tree, getImageRecord, onProgress) {
  await ensureFolder(token, APP_FOLDER);
  await ensureFolder(token, PHOTOS_FOLDER);

  const tasks = [];
  function walk(node) {
    if (!node) return;
    if (node.image && typeof node.image === 'string' && node.image.startsWith('idb:')) {
      tasks.push(node);
    }
    for (const child of node.children || []) walk(child);
  }
  walk(tree);

  let uploaded = 0;
  for (const task of tasks) {
    const record = await getImageRecord(task.image);
    if (!record || !record.blob) continue;

    const id = task.image.slice(4);
    const path = `${PHOTOS_FOLDER}/${id}.jpg`;
    await uploadBlob(token, path, record.blob);
    task.imageCloud = path;
    uploaded += 1;
    if (typeof onProgress === 'function') onProgress(uploaded, tasks.length);
  }

  return { uploaded, total: tasks.length };
}

export { APP_FOLDER, PHOTOS_FOLDER, BACKUPS_FOLDER };
