#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const DB = path.join(ROOT, 'src/data/exercises.json');

const id = process.argv[2];
if (!id) {
  console.error('Укажи id: node scripts/remove-exercise.mjs <id>');
  process.exit(1);
}

const exercises = JSON.parse(fs.readFileSync(DB, 'utf8'));
const index = exercises.findIndex(exercise => exercise.id === id);
if (index === -1) {
  console.error(`Не нашёл упражнение ${id}`);
  process.exit(1);
}

const [removed] = exercises.splice(index, 1);
fs.writeFileSync(DB, `${JSON.stringify(exercises, null, 2)}\n`);

if (removed.image) {
  const cover = path.join(ROOT, 'public', removed.image);
  if (fs.existsSync(cover)) fs.unlinkSync(cover);
}

console.log(`Удалено: ${removed.name} (${id}), осталось ${exercises.length}`);
