/**
 * Уменьшает шрифт, пока текст не поместится в заданное число строк.
 * Нужен для заголовков, где важна стабильная высота карточки:
 * многоточие и обрезка не используются.
 */
export function fitTextToLines(element, options = {}) {
  if (!element) return null;

  const {
    maxSize = 15,
    minSize = 11,
    maxLines = 2,
    step = 0.5
  } = options;

  let size = maxSize;
  element.style.whiteSpace = 'normal';
  element.style.overflowWrap = 'anywhere';
  element.style.fontSize = `${size}px`;

  const lineHeight = () => {
    const value = parseFloat(window.getComputedStyle(element).lineHeight);
    return Number.isFinite(value) && value > 0 ? value : size * 1.2;
  };

  const lineCount = () => {
    const height = element.scrollHeight;
    const lh = lineHeight();
    return lh > 0 ? height / lh : 1;
  };

  while (size > minSize && lineCount() > maxLines + 0.05) {
    size = Math.max(minSize, size - step);
    element.style.fontSize = `${size}px`;
  }

  element.dataset.fitSize = String(size);
  return size;
}
