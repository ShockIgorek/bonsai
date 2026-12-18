/**
 * Фильтр для фото в теме.
 * strength = 1 — полный эффект, 0.1 — едва заметные 10% от исходного.
 * Нейтральные значения: grayscale/sepia = 0, contrast/saturate = 1.
 */
export const THEME_FILTER_STRENGTH = 0.1;

const FILTER_PRESETS = {
  noir: { grayscale: 0.85, contrast: 0.06 },
  ice: { sepia: 0.18, hueRotate: 180, saturate: 0.15 },
  neon: { contrast: 0.08, saturate: 0.2, hueRotate: 300 },
  vice: { contrast: 0.05, saturate: 0.12, hueRotate: 240 },
  ember: { sepia: 0.32, saturate: 0.12, hueRotate: -20 },
  training: { contrast: 0.06, saturate: 0.05 },
  nuance: { sepia: 0.12, hueRotate: 300 },
  aqua: { hueRotate: 150, saturate: 0.06 },
  sunset: { sepia: 0.2, saturate: 0.1, hueRotate: -30 },
  amber: { sepia: 0.28, saturate: 0.05 },
  bonsai: { contrast: 0.04, saturate: 0.08 },
  forest: { hueRotate: 60, saturate: 0.08 }
};

function formatNumber(value) {
  return String(Math.round(value * 1000) / 1000);
}

/**
 * Возвращает CSS-фильтр для превью темы.
 * Используется и на экране тем, и на карточках задач/занятий.
 */
export function getThemeFilter(themeId) {
  const preset = FILTER_PRESETS[themeId];
  if (!preset) return 'none';

  return Object.entries(preset).map(([name, delta]) => {
    const value = delta * THEME_FILTER_STRENGTH;
    if (name === 'grayscale' || name === 'sepia') {
      return `${name}(${formatNumber(value)})`;
    }
    if (name === 'hueRotate') {
      return `hue-rotate(${formatNumber(value)}deg)`;
    }
    return `${name}(${formatNumber(1 + value)})`;
  }).join(' ');
}
