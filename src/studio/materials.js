"use strict";

// Material & Glyphs — материалы и символы
const baseMaterials = {
  top:   { color: "#dedede", glyphs: "+++==+" },
  left:  { color: "#999999", glyphs: "###%##" },
  right: { color: "#626262", glyphs: "::.:.:" },
  roof:       { colors: { top: "#aeaeae", front: "#dadada", side: "#707070" }, glyphs: "==+=-=" },
  walls:      { colors: { top: "#dedede", front: "#d8d8d8", side: "#969696" }, glyphs: "+++:+." },
  frame:      { colors: { top: "#858585", front: "#8e8e8e", side: "#767676" }, glyphs: "#%###" },
  foundation: { colors: { top: "#b4b4b4", front: "#b8b8b8", side: "#828282" }, glyphs: "%##%#+" },
  door:       { colors: { top: "#b6b6b6", front: "#a7a7a7", side: "#747474" }, glyphs: "||#||" },
  windows:    { colors: { top: "#909090", front: "#646464", side: "#555555" }, glyphs: "##%#" },
  chimney:    { colors: { top: "#cccccc", front: "#b8b8b8", side: "#828282" }, glyphs: "%#%#+" },
};

const characterSets = {
  mixed: "",
  solid: "@#",
  linear: "/\\|-+",
  minimal: ".:+",
};

const materialFields = {
  density:       { label: "Local Density", max: 200, initial: 100 },
  brightness:    { label: "Base Brightness", max: 200, initial: 100 },
  densityField:  { label: "Density Field", max: 100, initial: 0 },
  distortion:    { label: "Grid Distortion", max: 100, initial: 0 },
  clusters:      { label: "Character Clusters", max: 100, initial: 0 },
  jitter:        { label: "Jitter", max: 100, initial: 0 },
  scale:         { label: "Scale Variation", max: 100, initial: 0 },
  rotation:      { label: "Rotation Variation", max: 100, initial: 0 },
  variation:     { label: "Brightness Variation", max: 100, initial: 0 },
  shift:         { label: "Data Shift", max: 100, initial: 0 },
  fragmentation: { label: "Fragmentation", max: 100, initial: 0 },
};
const materialDefaults = {
  characterSet: "inherit",
  ...Object.fromEntries(Object.entries(materialFields).map(([field, { initial }]) => [field, initial])),
};
const flatSurface = { densityField: 0, distortion: 0, clusters: 0 };
const effectPresets = {
  Stable:     { ...flatSurface, jitter:  0, scale:  0, rotation:  0, variation:  0, shift:  0, fragmentation:  0 },
  Drift:      { densityField: 46, distortion: 78, clusters: 80,
                jitter: 0, scale: 0, rotation: 0, variation: 0, shift: 0, fragmentation: 0 },
  Unstable:   { ...flatSurface, jitter: 52, scale: 34, rotation: 36, variation: 35, shift:  0, fragmentation:  0 },
  Corrupted:  { ...flatSurface, jitter: 30, scale: 30, rotation: 29, variation: 36, shift: 90, fragmentation: 24 },
  Dissolving: { ...flatSurface, jitter: 72, scale: 50, rotation: 55, variation: 58, shift: 40, fragmentation: 47 },
};

function createMaterialState(models) {
  return Object.fromEntries(models.map(({ id, faces }) => [
    id, Object.fromEntries([...new Set(faces.map(face => face.part))]
      .map(part => [part, { ...materialDefaults }])),
  ]));
}

function selectedMaterials(state, object, part) {
  const materials = state[object];
  return part === null ? Object.values(materials) : [materials[part]];
}

function commonMaterialValue(materials, field) {
  const value = materials[0][field];
  return materials.every(material => material[field] === value) ? value : null;
}

function setMaterialValue(materials, field, value) {
  if (field === "characterSet") {
    if (value !== "inherit" && !Object.hasOwn(characterSets, value)) return;
  } else {
    if (!Object.hasOwn(materialFields, field) || !Number.isFinite(value)) return;
    value = Math.max(0, Math.min(materialFields[field].max, value));
  }
  for (const material of materials) material[field] = value;
}

function resetMaterials(materials) {
  for (const material of materials) Object.assign(material, materialDefaults);
}

function applyEffectPreset(materials, preset) {
  if (!Object.hasOwn(effectPresets, preset)) return;
  for (const material of materials) Object.assign(material, effectPresets[preset]);
}

function resolveMaterial(face, material, globalSet, globalDensity) {
  const base = baseMaterials[face.material];
  const set = material.characterSet === "inherit" ? globalSet : material.characterSet;
  const color = base.colors?.[face.tone] || base.color;
  return {
    ...material,
    glyphs: characterSets[set] || base.glyphs,
    density: Math.min(1, globalDensity * material.density / 10000),
    gray: Number.parseInt(color.slice(1, 3), 16),
    color,
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    createMaterialState, selectedMaterials, commonMaterialValue, setMaterialValue,
    resetMaterials, applyEffectPreset, resolveMaterial, materialDefaults, effectPresets,
  };
}

// Structural details get narrower ranges to keep the silhouette legible.
function randomizeMaterial(part, material, random = Math.random) {
  const support = ["frame", "foundation", "door", "windows", "chimney"].includes(part);
  const roof = part === "roof";
  const pick = (min, max) => min + Math.floor(random() * (max - min + 1));
  Object.assign(material, {
    density: pick(support ? 96 : roof ? 75 : 86, 100),
    brightness: pick(support ? 94 : roof ? 80 : 88, support ? 110 : roof ? 120 : 112),
    densityField: pick(0, support ? 6 : 22),
    distortion: support ? pick(0, 9) : pick(10, 35),
    clusters: pick(10, support ? 35 : 78),
    jitter: pick(0, support ? 6 : 20),
    scale: pick(0, support ? 7 : 20),
    rotation: pick(0, support ? 4 : 16),
    variation: pick(5, support ? 20 : 48),
    shift: pick(0, support ? 0 : 9),
    fragmentation: pick(0, support ? 0 : roof ? 5 : 2),
  });
}
if (typeof module !== "undefined" && module.exports) module.exports.randomizeMaterial = randomizeMaterial;
