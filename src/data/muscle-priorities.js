// Стартовые приоритеты групп мышц (1–10).
// Уточняются калибровкой после сборки базы упражнений.
export const MUSCLE_PRIORITY = {
  chest: 9,
  lats: 9,
  shoulders: 8,
  quads: 8,
  hamstrings: 7,
  glutes: 7,
  biceps: 6,
  triceps: 6,
  abs: 6,
  lowerBack: 6,
  traps: 6,
  calves: 5,
  obliques: 5,
  forearms: 4,
  neck: 3
};

export function musclePriority(muscle) {
  return MUSCLE_PRIORITY[muscle] ?? 5;
}
