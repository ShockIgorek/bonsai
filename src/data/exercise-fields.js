export const EXERCISE_KINDS = [
  ['warmup', 'Разминка'],
  ['base', 'База'],
  ['variation', 'Вариация базы'],
  ['isolation', 'Изолированное'],
  ['simplified', 'Упрощённое'],
  ['stretch', 'Растяжка'],
  ['cardio', 'Кардио']
];

export const EXERCISE_EQUIPMENT = [
  ['none', 'Без инвентаря'],
  ['bars', 'Брусья'],
  ['pullup', 'Турник'],
  ['dumbbell', 'Гантели'],
  ['kettlebell', 'Гири'],
  ['machine', 'Тренажёр']
];

const LEGACY_ROLE_TO_KIND = {
  base: 'base',
  harder: 'variation',
  finisher: 'isolation',
  warmup: 'warmup',
  stretch: 'stretch'
};

const KIND_TO_LEGACY_ROLE = {
  warmup: 'warmup',
  base: 'base',
  variation: 'harder',
  isolation: 'finisher',
  simplified: 'finisher',
  stretch: 'stretch',
  cardio: 'finisher'
};

export function exerciseKind(exercise) {
  if (exercise && exercise.kind) return exercise.kind;
  const role = exercise && exercise.personal && exercise.personal.role;
  return LEGACY_ROLE_TO_KIND[role] || 'base';
}

export function legacyRoleForKind(kind) {
  return KIND_TO_LEGACY_ROLE[kind] || 'base';
}

export function kindLabel(kind) {
  const found = EXERCISE_KINDS.find(([key]) => key === kind);
  return found ? found[1] : kind;
}

export function exerciseEquipment(exercise) {
  if (exercise && exercise.equipmentKey) return exercise.equipmentKey;
  const label = String((exercise && exercise.equipmentLabel) || '').toLowerCase();
  if (label.includes('турник')) return 'pullup';
  if (label.includes('брус') || label.includes('гриф')) return 'bars';
  if (label.includes('гантел')) return 'dumbbell';
  if (label.includes('гир')) return 'kettlebell';
  if (label.includes('тренаж') || label.includes('скам')) return 'machine';
  return 'none';
}

export function equipmentName(key) {
  const found = EXERCISE_EQUIPMENT.find(([value]) => value === key);
  return found ? found[1] : key;
}
