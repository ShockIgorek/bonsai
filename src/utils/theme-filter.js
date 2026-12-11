/**
 * Возвращает CSS-фильтр для превью темы.
 * Используется и на экране тем, и на карточках настроений.
 */
export function getThemeFilter(themeId) {
  const filters = {
    'noir': 'grayscale(0.85) contrast(1.06)',
    'ice': 'sepia(0.18) hue-rotate(180deg) saturate(1.15)',
    'neon': 'contrast(1.08) saturate(1.2) hue-rotate(300deg)',
    'vice': 'contrast(1.05) saturate(1.12) hue-rotate(240deg)',
    'ember': 'sepia(0.32) saturate(1.12) hue-rotate(-20deg)',
    'training': 'contrast(1.06) saturate(1.05)',
    'nuance': 'sepia(0.12) hue-rotate(300deg)',
    'aqua': 'hue-rotate(150deg) saturate(1.06)',
    'sunset': 'sepia(0.2) saturate(1.1) hue-rotate(-30deg)',
    'amber': 'sepia(0.28) saturate(1.05)',
    'bonsai': 'contrast(1.04) saturate(1.08)',
    'forest': 'hue-rotate(60deg) saturate(1.08)',
    'dark': 'none',
    'light': 'none'
  };
  return filters[themeId] || 'none';
}
