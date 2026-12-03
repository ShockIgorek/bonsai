import exercises from './exercises.json' with { type: 'json' };

export const EXERCISES = exercises;

export function getExercise(id) {
  return EXERCISES.find(item => item.id === id) || null;
}

export function exercisesForMuscle(muscle) {
  return EXERCISES.filter(item => item.muscles && Number(item.muscles[muscle]) > 0);
}

export function exerciseCover(exercise) {
  return exercise && exercise.image ? exercise.image : '';
}
