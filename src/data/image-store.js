const DB_NAME = 'bonsai-media';
const DB_VERSION = 1;
const STORE = 'images';
const MAX_SIDE = 1400;
const JPEG_QUALITY = 0.82;

let dbPromise = null;
const urlCache = new Map();

function openDb() {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB open failed'));
  });

  return dbPromise;
}

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `img_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function withStore(mode, action) {
  return openDb().then(db => new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const store = transaction.objectStore(STORE);
    let request;

    try {
      request = action(store);
    } catch (err) {
      reject(err);
      return;
    }

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB request failed'));
  }));
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error || new Error('FileReader failed'));
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(blob);
  });
}

function loadImage(file) {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(file).catch(() => null);
  }
  return Promise.resolve(null);
}

async function decodeFallback(file) {
  const dataUrl = await blobToDataUrl(file);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Не удалось прочитать изображение'));
    img.src = dataUrl;
  });
}

async function compressFile(file) {
  let source = await loadImage(file);
  if (!source) source = await decodeFallback(file);

  const width = source.width || source.naturalWidth;
  const height = source.height || source.naturalHeight;
  if (!width || !height) throw new Error('Пустое изображение');

  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(source, 0, 0, targetWidth, targetHeight);

  if (typeof source.close === 'function') source.close();

  const blob = await new Promise(resolve => {
    canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY);
  });

  if (!blob) throw new Error('Не удалось сжать изображение');

  return {
    blob,
    width: targetWidth,
    height: targetHeight
  };
}

export function isImageRef(ref) {
  return typeof ref === 'string' && ref.startsWith('idb:');
}

/**
 * Сохраняет фото в IndexedDB. Возвращает ссылку idb:<id>.
 * Если IndexedDB недоступна — возвращает сжатый data URL.
 */
export async function saveImageFile(file) {
  const compressed = await compressFile(file);

  try {
    const id = makeId();
    await withStore('readwrite', store => store.put({
      id,
      blob: compressed.blob,
      width: compressed.width,
      height: compressed.height,
      type: compressed.blob.type || 'image/jpeg',
      createdAt: Date.now()
    }));
    return `idb:${id}`;
  } catch (err) {
    console.warn('IndexedDB недоступен, сохраняем фото как data URL', err);
    return blobToDataUrl(compressed.blob);
  }
}

export async function saveImageDataUrl(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    return dataUrl;
  }

  try {
    const response = await fetch(dataUrl);
    const blob = await response.blob();
    const file = new File([blob], 'photo.jpg', { type: blob.type || 'image/jpeg' });
    return await saveImageFile(file);
  } catch (err) {
    console.warn('Не удалось перенести фото в IndexedDB', err);
    return dataUrl;
  }
}

export async function getImageRecord(ref) {
  if (!isImageRef(ref)) return null;
  const id = ref.slice(4);
  try {
    return await withStore('readonly', store => store.get(id));
  } catch (err) {
    console.warn('Не удалось прочитать фото', err);
    return null;
  }
}

export async function getImageUrl(ref) {
  if (!ref) return '';
  if (!isImageRef(ref)) return ref;

  const id = ref.slice(4);
  if (urlCache.has(id)) return urlCache.get(id);

  const record = await getImageRecord(ref);
  if (!record || !record.blob) return '';

  const url = URL.createObjectURL(record.blob);
  urlCache.set(id, url);
  return url;
}

export async function deleteImage(ref) {
  if (!isImageRef(ref)) return;
  const id = ref.slice(4);
  const cached = urlCache.get(id);
  if (cached) {
    URL.revokeObjectURL(cached);
    urlCache.delete(id);
  }

  try {
    await withStore('readwrite', store => store.delete(id));
  } catch (err) {
    console.warn('Не удалось удалить фото', err);
  }
}

export async function getImageDataUrl(ref) {
  if (!isImageRef(ref)) return ref || '';
  const record = await getImageRecord(ref);
  if (!record || !record.blob) return '';
  return blobToDataUrl(record.blob);
}

export async function estimateImages() {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, 'readonly');
      const request = transaction.objectStore(STORE).count();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    return 0;
  }
}
