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

function prepareGlyphs(objectId, id, seed, material) {
  const faceSeed = seed ^ Math.imul(faceKey(id), 0x9e3779b1);
  // Новые эффекты включают ключ объекта. Символы и плотность используют ключи LAB-003.
  const effectSeed = hash32(faceSeed ^ hash32(faceKey(objectId)));
  return { ...material, faceSeed, effectSeed, densityLimit: material.density * uint32Range };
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
  if (hash32(key ^ 0xa5a5a5a5) >= style.densityLimit) return null;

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
  if (style.shift > 0) {
    const stripKey = gridKey(style.effectSeed, 0, Math.floor(row / 2));
    const offset = sampleSigned(stripKey, 0x1b7af61d);
    dx += Math.sign(offset) * (0.45 + 0.9 * Math.abs(offset)) * style.shift / 100;
  }

  const gain = style.brightness / 100 * (1 + (style.variation > 0
    ? sampleSigned(effectKey, 0x349e324a) * style.variation * 0.003
    : 0));
  return {
    text: style.glyphs[hash32(key) % style.glyphs.length],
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
