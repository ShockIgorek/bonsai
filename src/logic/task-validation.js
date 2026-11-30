export const TASK_NAME_MAX_LENGTH = 80;
export const TASK_DESCRIPTION_MAX_LENGTH = 2000;

/**
 * Проверка названия задачи.
 * Возвращает текст ошибки или null.
 */
export function validateTaskName(value) {
  const name = String(value == null ? '' : value).trim();

  if (!name) return 'Название обязательно';
  if (name.length > TASK_NAME_MAX_LENGTH) {
    return `Не больше ${TASK_NAME_MAX_LENGTH} символов`;
  }
  return null;
}

/**
 * Описание можно ограничить мягко: 2000 символов достаточно
 * для подробного текста, но карточки не превращаются в бесконечные.
 * Возвращает текст ошибки или null.
 */
export function validateTaskDescription(value) {
  const desc = String(value == null ? '' : value);
  if (desc.length > TASK_DESCRIPTION_MAX_LENGTH) {
    return `Описание не длиннее ${TASK_DESCRIPTION_MAX_LENGTH} символов`;
  }
  return null;
}
