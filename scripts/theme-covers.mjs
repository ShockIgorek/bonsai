#!/usr/bin/env node
// Приводит обложки упражнений к теме: обрезает белое, вписывает в квадрат,
// заменяет белый фон на панель темы и перекрашивает красные мышцы в акцент.
// Использование: node scripts/theme-covers.mjs [--sample id1,id2] [--out dir]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const DB = path.join(ROOT, 'src/data/exercises.json');
const PANEL = [238, 241, 245]; // #eef1f4, светлая фотопанель
const ACCENT = [255, 77, 0];
const SIZE = 400;

const args = process.argv.slice(2);
const sampleArg = args.indexOf('--sample');
const outArg = args.indexOf('--out');
const sample = sampleArg !== -1 ? args[sampleArg + 1].split(',') : null;
const outDir = outArg !== -1 ? path.resolve(args[outArg + 1]) : path.join(ROOT, 'public/exercises');

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const name = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])), 0);
  return Buffer.concat([length, name, data, crc]);
}

function decodePNG(buffer) {
  let pos = 8;
  let header = null;
  const idat = [];
  while (pos < buffer.length) {
    const length = buffer.readUInt32BE(pos);
    const type = buffer.toString('ascii', pos + 4, pos + 8);
    const data = buffer.subarray(pos + 8, pos + 8 + length);
    pos += 12 + length;
    if (type === 'IHDR') {
      header = {
        width: data.readUInt32BE(0),
        height: data.readUInt32BE(4),
        depth: data[8],
        color: data[9],
        interlace: data[12]
      };
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
  }
  if (!header || header.depth !== 8 || header.color !== 6 || header.interlace !== 0) {
    throw new Error('Поддерживаются только 8-битные RGBA PNG без интерлейса');
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const { width, height } = header;
  const bpp = 4;
  const stride = width * bpp;
  const out = Buffer.alloc(width * height * 4);
  let prev = Buffer.alloc(stride);

  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride);
    const cur = Buffer.alloc(stride);
    for (let x = 0; x < stride; x += 1) {
      const left = x >= bpp ? cur[x - bpp] : 0;
      const up = prev[x];
      const upLeft = x >= bpp ? prev[x - bpp] : 0;
      let value = line[x];
      if (filter === 1) value += left;
      else if (filter === 2) value += up;
      else if (filter === 3) value += Math.floor((left + up) / 2);
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        value += pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
      }
      cur[x] = value & 0xff;
    }
    cur.copy(out, y * stride);
    prev = cur;
  }
  return { width, height, data: out };
}

function encodePNG({ width, height, data }) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    data.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function backgroundMask(data, width, height) {
  const mask = new Uint8Array(width * height);
  const queue = [];
  const isBackground = (x, y) => {
    const i = (y * width + x) * 4;
    return Math.min(data[i], data[i + 1], data[i + 2]) >= 252;
  };
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const index = y * width + x;
    if (mask[index] || !isBackground(x, y)) return;
    mask[index] = 1;
    queue.push(index);
  };
  for (let x = 0; x < width; x += 1) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y += 1) {
    push(0, y);
    push(width - 1, y);
  }
  while (queue.length) {
    const index = queue.pop();
    const x = index % width;
    const y = (index - x) / width;
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }
  return mask;
}

function samplePixel(data, width, height, x, y) {
  const cx = Math.max(0, Math.min(width - 1, x));
  const cy = Math.max(0, Math.min(height - 1, y));
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const fx = cx - x0;
  const fy = cy - y0;
  const pixel = (px, py) => {
    const i = (py * width + px) * 4;
    return [data[i], data[i + 1], data[i + 2], data[i + 3]];
  };
  const a = pixel(x0, y0);
  const b = pixel(x1, y0);
  const c = pixel(x0, y1);
  const d = pixel(x1, y1);
  return [0, 1, 2, 3].map(channel => (
    a[channel] * (1 - fx) * (1 - fy)
    + b[channel] * fx * (1 - fy)
    + c[channel] * (1 - fx) * fy
    + d[channel] * fx * fy
  ));
}

function processImage(source) {
  const { width, height, data } = source;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const min = Math.min(data[i], data[i + 1], data[i + 2]);
      if (min >= 245) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  if (maxX < 0) return source;

  const mask = backgroundMask(data, width, height);
  const isBackground = (x, y) => {
    const px = Math.max(0, Math.min(width - 1, Math.floor(x)));
    const py = Math.max(0, Math.min(height - 1, Math.floor(y)));
    return mask[py * width + px] === 1;
  };

  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  const side = Math.max(maxX - minX, maxY - minY) * 1.1;
  const startX = centerX - side / 2;
  const startY = centerY - side / 2;

  const out = Buffer.alloc(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const sx = startX + (x / SIZE) * side;
      const sy = startY + (y / SIZE) * side;
      const [sourceR, sourceG, sourceB, sourceA] = samplePixel(data, width, height, sx, sy);
      const alpha = sourceA / 255;
      let r = sourceR * alpha + 255 * (1 - alpha);
      let g = sourceG * alpha + 255 * (1 - alpha);
      let b = sourceB * alpha + 255 * (1 - alpha);

      if (isBackground(sx, sy)) {
        r = PANEL[0];
        g = PANEL[1];
        b = PANEL[2];
      }

      if (r > g + 25 && r > b + 25) {
        r = r * 0.25 + ACCENT[0] * 0.75;
        g = g * 0.25 + ACCENT[1] * 0.75;
        b = b * 0.25 + ACCENT[2] * 0.75;
      }

      const i = (y * SIZE + x) * 4;
      out[i] = Math.round(r);
      out[i + 1] = Math.round(g);
      out[i + 2] = Math.round(b);
      out[i + 3] = 255;
    }
  }

  return { width: SIZE, height: SIZE, data: out };
}

const exercises = JSON.parse(fs.readFileSync(DB, 'utf8'));
const targets = sample
  ? exercises.filter(exercise => sample.includes(exercise.id))
  : exercises;

fs.mkdirSync(outDir, { recursive: true });

for (const exercise of targets) {
  const file = path.join(ROOT, 'public', exercise.image);
  if (!fs.existsSync(file)) {
    console.error(`нет файла: ${exercise.image}`);
    continue;
  }
  const decoded = decodePNG(fs.readFileSync(file));
  const processed = processImage(decoded);
  const target = path.join(outDir, path.basename(exercise.image));
  fs.writeFileSync(target, encodePNG(processed));
  console.log(`${exercise.id} -> ${target}`);
}

console.log(`Готово: ${targets.length}`);
