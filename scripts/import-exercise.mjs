#!/usr/bin/env node
// Импорт упражнения с fitaiapp.com в локальную базу.
// Использование: node scripts/import-exercise.mjs https://fitaiapp.com/ru/exercise/kettlebell-swing
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const DB_PATH = path.join(ROOT, 'src/data/exercises.json');
const IMAGE_DIR = path.join(ROOT, 'public/exercises');

const MUSCLE_KEYS = {
  'Шея': 'neck',
  'Трапеции': 'traps',
  'Плечи': 'shoulders',
  'Грудь': 'chest',
  'Бицепсы': 'biceps',
  'Трицепсы': 'triceps',
  'Предплечья': 'forearms',
  'Пресс': 'abs',
  'Косые': 'obliques',
  'Широчайшие': 'lats',
  'Поясница': 'lowerBack',
  'Ягодицы': 'glutes',
  'Квадрицепсы': 'quads',
  'Бицепсы бедра': 'hamstrings',
  'Икры': 'calves'
};

const OPACITY_KEYS = {
  Neck: 'neck',
  Traps: 'traps',
  Shoulders: 'shoulders',
  Chest: 'chest',
  Biceps: 'biceps',
  Triceps: 'triceps',
  Forearms: 'forearms',
  Abs: 'abs',
  Obliques: 'obliques',
  Lats: 'lats',
  LowerBack: 'lowerBack',
  Glutes: 'glutes',
  Quads: 'quads',
  Hamstrings: 'hamstrings',
  Calves: 'calves'
};

const TYPES = {
  'Сила': 'strength',
  'Кардио': 'cardio',
  'Растяжка': 'stretch',
  'Мобильность': 'mobility',
  'Баланс': 'balance',
  'Мощность': 'power',
  'Выносливость': 'endurance'
};

const EQUIPMENT = {
  'Гиря': 'kettlebell',
  'Гантель': 'dumbbell',
  'Штанга': 'barbell',
  'Собственный вес': 'bodyweight',
  'Тренажер с рычагами': 'lever',
  'Саночная машина': 'sled',
  'Блок': 'cable',
  'Скамья': 'bench',
  'Резинка': 'band'
};

function decode(value) {
  return String(value)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&laquo;/g, '«')
    .replace(/&raquo;/g, '»')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/\s+/g, ' ')
    .trim();
}

function match(html, re, group = 1) {
  const found = html.match(re);
  return found ? found[group] : null;
}

function slugify(value) {
  const map = {
    'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'e',
    'ж': 'zh', 'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm',
    'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u',
    'ф': 'f', 'х': 'h', 'ц': 'c', 'ч': 'ch', 'ш': 'sh', 'щ': 'sch', 'ъ': '',
    'ы': 'y', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya'
  };
  return String(value).toLowerCase().split('').map(ch => map[ch] ?? ch).join('')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function parseMuscles(html) {
  const muscles = {};
  const shares = {};
  const opacityRe = /--([A-Za-z]+)-opacity:([\d.]+)/g;
  let m;
  while ((m = opacityRe.exec(html))) {
    const key = OPACITY_KEYS[m[1]];
    if (!key) continue;
    const value = Number(m[2]);
    if (value > 0) muscles[key] = value;
  }
  const shareRe = /alt="([^"]+)"\/><div><span>[^<]+<\/span><span>(\d+)\s*%/g;
  while ((m = shareRe.exec(html))) {
    const key = MUSCLE_KEYS[m[1]];
    if (key) shares[key] = Number(m[2]);
  }
  return { muscles, shares };
}

function parseMuscleGroups(html) {
  const toKeys = block => [...block.matchAll(/alt="([^"]+)"/g)]
    .map(match => MUSCLE_KEYS[match[1]])
    .filter(Boolean);
  const primaryStart = html.indexOf('__primaryMuscles');
  const secondaryStart = html.indexOf('__secondaryMuscles');
  const equipmentStart = html.indexOf('__equipmentInfo');
  if (primaryStart === -1 || secondaryStart === -1) return null;
  return {
    primary: toKeys(html.slice(primaryStart, secondaryStart)),
    secondary: toKeys(html.slice(secondaryStart, equipmentStart === -1 ? undefined : equipmentStart))
  };
}

function parseSteps(html) {
  const block = match(html, /<h2>Шаги выполнения<\/h2><ol>([\s\S]*?)<\/ol>/);
  if (!block) return [];
  return [...block.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)]
    .map(item => decode(item[1]))
    .filter(Boolean);
}

function parseMistakes(html) {
  const block = match(html, /<h2>Ошибки<\/h2><ul[^>]*>([\s\S]*?)<\/ul>/);
  if (!block) return [];
  return [...block.matchAll(/<li>\s*<span>([\s\S]*?)<\/span>\s*<span>([\s\S]*?)<\/span>/g)]
    .map(([, text, fix]) => {
      const clean = decode(fix).replace(/^Исправление:\s*/, '');
      return {
        text: decode(text),
        fix: clean ? clean[0].toUpperCase() + clean.slice(1) : clean
      };
    })
    .filter(item => item.text);
}

function parseCues(html) {
  const block = match(html, /<h2>Подсказки тренера<\/h2>([\s\S]*?)<p>/);
  if (!block) return [];
  return [...block.matchAll(/<span>([^<]+)<\/span>/g)].map(item => decode(item[1])).filter(Boolean);
}

function parseVolume(html) {
  const volume = {};
  const re = /setsRepsCard"><span>([^<]+)<\/span><span>([\s\S]*?)<\/span>/g;
  let m;
  while ((m = re.exec(html))) {
    const key = decode(m[1]).toLowerCase();
    const value = decode(m[2]);
    if (key.includes('нович')) volume.novice = value;
    else if (key.includes('средн')) volume.medium = value;
    else if (key.includes('продвин')) volume.advanced = value;
  }
  return volume;
}

async function importExercise(url) {
  const response = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 Bonsai importer' } });
  if (!response.ok) throw new Error(`Не удалось загрузить ${url}: ${response.status}`);
  const html = await response.text();

  const id = url.split('/').filter(Boolean).pop();
  const name = decode(match(html, /<h1[^>]*>([\s\S]*?)<\/h1>/) || '');
  if (!name) throw new Error('Не нашёл название упражнения');

  const aliasesBlock = match(html, /aliases">([\s\S]*?)<\/p>/);
  const aliases = aliasesBlock
    ? decode(aliasesBlock).replace(/^Также известно как:\s*/, '').split('·').map(item => item.trim()).filter(Boolean)
    : [];

  const equipmentLabel = decode(match(html, /EquipmentView[^>]*>[\s\S]*?<span>([^<]+)<\/span>/) || '');
  const typeLabel = decode(match(html, /ExerciseTypeView[^>]*>[\s\S]*?<span>([^<]+)<\/span>/) || '');
  const levelLabel = decode(match(html, /DifficultyLevelView[^>]*>[\s\S]*?<span>([^<]+)<\/span>/) || '');
  const levelNumber = Number(match(html, /Почему уровень (\d+)\?/) || 0);

  const { muscles, shares } = parseMuscles(html);
  const groups = parseMuscleGroups(html);
  const primary = groups && groups.primary.length
    ? groups.primary
    : Object.keys(muscles).filter(key => muscles[key] >= 1);
  const secondary = groups && groups.secondary.length
    ? groups.secondary
    : Object.keys(muscles).filter(key => muscles[key] < 1);
  const imageUrl = match(html, /property="og:image" content="([^"]+)"/);
  const videoUrl = match(html, /itemProp="contentUrl" content="([^"]+)"/);
  const tip = decode(match(html, /<h2>Советы экспертов<\/h2><div[^>]*>([\s\S]*?)<\/div>/) || '');

  const exercise = {
    id,
    name,
    aliases,
    level: levelNumber || null,
    levelLabel,
    laterality: decode(match(html, /factChip"[^>]*>([^<]+)</) || '') === 'Билатерально' ? 'bilateral' : 'unilateral',
    lateralityLabel: decode(match(html, /factChip"[^>]*>([^<]+)</) || ''),
    equipment: EQUIPMENT[equipmentLabel] || slugify(equipmentLabel),
    equipmentLabel,
    type: TYPES[typeLabel] || slugify(typeLabel) || 'strength',
    typeLabel,
    tip,
    steps: parseSteps(html),
    mistakes: parseMistakes(html),
    cues: parseCues(html),
    muscles,
    shares,
    primary,
    secondary,
    volume: parseVolume(html),
    image: `/exercises/${id}.png`,
    video: videoUrl || '',
    source: url
  };

  await fs.mkdir(IMAGE_DIR, { recursive: true });
  if (imageUrl) {
    const image = await fetch(imageUrl);
    if (!image.ok) throw new Error(`Не удалось загрузить картинку: ${image.status}`);
    const bytes = Buffer.from(await image.arrayBuffer());
    await fs.writeFile(path.join(IMAGE_DIR, `${id}.png`), bytes);
  }

  let db = [];
  try {
    db = JSON.parse(await fs.readFile(DB_PATH, 'utf8'));
  } catch (err) {
    db = [];
  }
  const index = db.findIndex(item => item.id === id);
  if (index >= 0) db[index] = exercise;
  else db.push(exercise);
  db.sort((a, b) => a.name.localeCompare(b.name, 'ru'));

  await fs.writeFile(DB_PATH, `${JSON.stringify(db, null, 2)}\n`);
  return exercise;
}

const url = process.argv[2];
if (!url) {
  console.error('Укажи ссылку: node scripts/import-exercise.mjs <url>');
  process.exit(1);
}

importExercise(url)
  .then(exercise => {
    console.log(`Импортировано: ${exercise.name} (${exercise.id})`);
    console.log(`  мышцы: ${Object.entries(exercise.shares).map(([key, value]) => `${key} ${value}%`).join(', ')}`);
    console.log(`  шагов: ${exercise.steps.length}, ошибок: ${exercise.mistakes.length}, подсказок: ${exercise.cues.length}`);
    console.log(`  картинка: ${exercise.image}`);
  })
  .catch(err => {
    console.error(err.message);
    process.exit(1);
  });
