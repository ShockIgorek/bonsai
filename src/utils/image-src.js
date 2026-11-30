import { getImageUrl, isImageRef } from '../data/image-store.js';

function escapeAttr(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

export function imageAttrs(ref) {
  const value = String(ref || '');
  if (!value) return '';
  if (isImageRef(value)) return `data-image-ref="${escapeAttr(value)}"`;
  return `src="${escapeAttr(value)}"`;
}

export async function resolveImageSrc(ref) {
  return getImageUrl(ref);
}

export async function hydrateImages(root = document) {
  if (!root || typeof root.querySelectorAll !== 'function') return;

  const images = Array.from(root.querySelectorAll('img[data-image-ref]'));
  await Promise.all(images.map(async img => {
    const ref = img.dataset.imageRef;
    img.removeAttribute('data-image-ref');
    if (!ref) return;

    const src = await resolveImageSrc(ref);
    if (src && img.isConnected) {
      img.src = src;
    } else if (img.isConnected) {
      img.style.display = 'none';
    }
  }));
}
