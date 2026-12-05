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

/**
 * XHR вместо fetch там, где нужен прогресс передачи байтов.
 * onProgress(percent) получает 0–100, либо null, если размер неизвестен.
 */
function transferWithProgress({ method, url, body = null, headers = {}, onProgress }) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);

    Object.entries(headers).forEach(([key, value]) => {
      xhr.setRequestHeader(key, value);
    });

    const notify = event => {
      if (typeof onProgress !== 'function') return;
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      } else {
        onProgress(null);
      }
    };

    if (method === 'PUT' && xhr.upload) {
      xhr.upload.addEventListener('progress', notify);
    } else {
      xhr.addEventListener('progress', notify);
    }

    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(xhr);
        return;
      }

      const details = String(xhr.responseText || '').trim();
      reject(new Error(details
        ? `HTTP ${xhr.status}: ${details.slice(0, 160)}`
        : `HTTP ${xhr.status}`));
    });

    xhr.addEventListener('error', () => reject(new Error('Ошибка сети')));
    xhr.addEventListener('timeout', () => reject(new Error('Превышено время ожидания')));
    xhr.send(body);
  });
}

async function uploadBlob(token, path, blob, onProgress) {
  const upload = await apiRequest(
    token,
    `/resources/upload?path=${encodeURIComponent(path)}&overwrite=true`
  );

  if (!upload || !upload.href) {
    throw new Error('Яндекс.Диск не выдал ссылку для загрузки');
  }

  await transferWithProgress({
    method: 'PUT',
    url: upload.href,
    body: blob,
    headers: {
      'Content-Type': blob.type || 'application/octet-stream'
    },
    onProgress
  });
}

export async function uploadLatestBackup(token, backup, onProgress) {
  await ensureFolder(token, APP_FOLDER);
  await ensureFolder(token, BACKUPS_FOLDER);

  const path = `${BACKUPS_FOLDER}/latest.json`;
  const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
  await uploadBlob(token, path, blob, onProgress);
  return path;
}

export async function getLatestBackupInfo(token = getYandexToken()) {
  if (!token) return null;

  const path = `${BACKUPS_FOLDER}/latest.json`;
  const response = await fetch(
    `${API}/resources?path=${encodeURIComponent(path)}`,
    { headers: authHeaders(token) }
  );

  if (response.status === 404) return null;
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export async function downloadLatestBackup(token, onProgress) {
  const path = `${BACKUPS_FOLDER}/latest.json`;
  const info = await apiRequest(
    token,
    `/resources/download?path=${encodeURIComponent(path)}`
  );

  if (!info || !info.href) {
    throw new Error('На Диске нет файла latest.json');
  }

  let xhr;
  try {
    xhr = await transferWithProgress({
      method: 'GET',
      url: info.href,
      onProgress
    });
  } catch (err) {
    const error = new Error(err.message || 'Ошибка сети');
    error.downloadUrl = info.href;
    throw error;
  }

  try {
    return JSON.parse(xhr.responseText);
  } catch (err) {
    throw new Error('Файл latest.json повреждён');
  }
}

export async function getLatestBackupDownloadUrl(token = getYandexToken()) {
  if (!token) return null;

  const path = `${BACKUPS_FOLDER}/latest.json`;
  const info = await apiRequest(
    token,
    `/resources/download?path=${encodeURIComponent(path)}`
  );

  return info && info.href ? info.href : null;
}

export async function uploadBackup(token, backup, onProgress) {
  await ensureFolder(token, APP_FOLDER);
  await ensureFolder(token, BACKUPS_FOLDER);

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const path = `${BACKUPS_FOLDER}/bonsai-${stamp}.json`;
  const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });

  await uploadBlob(token, path, blob, onProgress);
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
