#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const DB = path.resolve(import.meta.dirname, '../src/data/exercises.json');

const exercises = JSON.parse(fs.readFileSync(DB, 'utf8'));
if (!exercises.length) {
  console.log('База пуста.');
  process.exit(0);
}

const roleOrder = { warmup: 0, base: 1, harder: 2, finisher: 3, stretch: 4 };
exercises.sort((a, b) => {
  const roleA = roleOrder[a.personal?.role] ?? 9;
  const roleB = roleOrder[b.personal?.role] ?? 9;
  if (roleA !== roleB) return roleA - roleB;
  return a.name.localeCompare(b.name, 'ru');
});

const rows = exercises.map(exercise => ({
  id: exercise.id,
  role: exercise.personal?.role || '—',
  group: exercise.personal?.group || '—',
  priority: exercise.personal?.priority ?? '—',
  load: exercise.personal?.load || '—',
  name: exercise.name
}));

const width = {
  id: Math.max(...rows.map(row => row.id.length), 2),
  role: Math.max(...rows.map(row => row.role.length), 4),
  group: Math.max(...rows.map(row => row.group.length), 5),
  priority: 8
};

for (const row of rows) {
  console.log([
    row.id.padEnd(width.id),
    row.role.padEnd(width.role),
    row.group.padEnd(width.group),
    String(row.priority).padEnd(width.priority),
    row.load.padEnd(12),
    row.name
  ].join('  '));
}

console.log(`\nВсего: ${rows.length}`);
