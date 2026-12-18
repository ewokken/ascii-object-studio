"use strict";

const uint32Range = 0x100000000;

function hash32(value) {
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d);
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b);
  return (value ^ (value >>> 16)) >>> 0;
}

function faceKey(id) {
  // Числовые ключи граней куба сохраняют рисунок LAB-003.
  if (typeof id === "number") return id + 1;
  let key = 0;
  for (const character of id) key = Math.imul(key, 31) + character.charCodeAt(0) | 0;
  return key;
}

function gridKey(faceSeed, column, row) {
  return faceSeed ^ Math.imul(column, 0x85ebca77) ^ Math.imul(row, 0xc2b2ae3d);
}

function sampleSigned(key, salt) {
  return hash32(key ^ salt) / uint32Range * 2 - 1;
}

// Smooth interpolation between seeded control points, including negative cells.
function surfaceNoise(seed, x, y) {
  const i = Math.floor(x), j = Math.floor(y);
  const u = x - i, v = y - j;
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const top = sampleSigned(gridKey(seed, i, j), 0) * (1 - a)
    + sampleSigned(gridKey(seed, i + 1, j), 0) * a;
  const bottom = sampleSigned(gridKey(seed, i, j + 1), 0) * (1 - a)
    + sampleSigned(gridKey(seed, i + 1, j + 1), 0) * a;
  return top * (1 - b) + bottom * b;
}

function prepareGlyphs(objectId, id, seed, material) {
  const faceSeed = seed ^ Math.imul(faceKey(id), 0x9e3779b1);
  // Новые эффекты включают ключ объекта. Символы и плотность используют ключи LAB-003.
  const effectSeed = hash32(faceSeed ^ hash32(faceKey(objectId)));
  const palette = material.clusters > 0 ? [...new Set(material.glyphs)] : null;
  return { ...material, palette, faceSeed, effectSeed, densityLimit: material.density * uint32Range };
}

const grayColors = Array.from({ length: 256 }, (_, value) => {
  const hex = value.toString(16).padStart(2, "0");
  return `#${hex.repeat(3)}`;
});

function glyphColor(gray, gain) {
  // Светлые тона при усилении плавно приближаются к белому.
  const value = gain > 1 ? gray * gain / (1 + (gain - 1) * gray / 255) : gray * gain;
  return grayColors[Math.round(value)];
}

function computeGlyph(style, column, row) {
  const key = gridKey(style.faceSeed, column, row);
  let limit = style.densityLimit;
  if (style.densityField > 0) {
    // At full density, dense patches stay filled and thin patches lose glyphs.
    const field = surfaceNoise(style.effectSeed ^ 0x3728ffa3, column / 6, row / 4);
    const thinning = Math.max(0, Math.min(1, 0.38 + field));
    limit *= 1 - thinning * style.densityField / 100;
  }
  if (hash32(key ^ 0xa5a5a5a5) >= limit) return null;

  if (style.fragmentation > 0) {
    // Четыре столбца и три строки используют общий порог. Блоки соседних полос сдвинуты.
    const band = Math.floor(row / 3);
    const block = Math.floor((column + (band & 1) * 2) / 4);
    const blockKey = gridKey(style.effectSeed, block, band);
    if (hash32(blockKey ^ 0x76ba166b) < style.fragmentation / 100 * uint32Range) return null;
  }

  const effectKey = gridKey(style.effectSeed, column, row);
  let dx = 0;
  let dy = 0;
  if (style.jitter > 0) {
    dx = sampleSigned(effectKey, 0xf1378a29) * style.jitter * 0.0028;
    dy = sampleSigned(effectKey, 0xed29a447) * style.jitter * 0.0028;
  }
  if (style.distortion > 0) {
    // Offsets in cell units. Neighbors move together without changing visibility.
    const strength = style.distortion / 100;
    dx += 0.95 * strength * surfaceNoise(style.effectSeed ^ 0x7d1d982f, column / 6, row / 4);
    dy += 0.65 * strength * surfaceNoise(style.effectSeed ^ 0x20c67951, column / 6, row / 4);
  }
  if (style.shift > 0) {
    const stripKey = gridKey(style.effectSeed, 0, Math.floor(row / 2));
    const offset = sampleSigned(stripKey, 0x1b7af61d);
    dx += Math.sign(offset) * (0.45 + 0.9 * Math.abs(offset)) * style.shift / 100;
  }

  const gain = style.brightness / 100 * (1 + (style.variation > 0
    ? sampleSigned(effectKey, 0x349e324a) * style.variation * 0.003
    : 0));
  let text = style.glyphs[hash32(key) % style.glyphs.length];
  if (style.clusters > 0 && hash32(effectKey ^ 0xd951bb23) / uint32Range < style.clusters / 100) {
    // Each patch favors one symbol from the active material's own alphabet.
    const field = surfaceNoise(style.effectSeed ^ 0xf3cb7c35, column / 5, row / 4);
    const t = Math.max(0, Math.min(1, 0.5 + field * 0.75));
    text = style.palette[Math.min(style.palette.length - 1, Math.floor(t * style.palette.length))];
  }
  return {
    text,
    color: gain === 1 ? style.color : glyphColor(style.gray, gain),
    dx,
    dy,
    scale: style.scale > 0 ? 1 + sampleSigned(effectKey, 0xad76b13c) * style.scale * 0.0032 : 1,
    rotation: style.rotation > 0 ? sampleSigned(effectKey, 0x5ba91853) * style.rotation * Math.PI * 22 / 18000 : 0,
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { prepareGlyphs, computeGlyph };
}
