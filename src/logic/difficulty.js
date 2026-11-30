/**
 * Три уровня субъективной сложности.
 * Значения специально неравномерные: между «легко» и «средне» шаг меньше,
 * чем между «средне» и «тяжело», чтобы шкала не была линейной 0/5/10.
 */
export const DIFFICULTY_LEVELS = [
  { id: 'easy', label: 'Легко', value: 2.5 },
  { id: 'medium', label: 'Средне', value: 5 },
  { id: 'hard', label: 'Тяжело', value: 8.5 }
];

export function difficultyLevel(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;

  return DIFFICULTY_LEVELS.find(level => Math.abs(level.value - number) < 0.01) || null;
}
