"use strict";

const DEFAULTS = {
  object: "House_01",
  mode: "surface",
  resolution: 100,
  density: 100,
  characterSet: "mixed",
  seed: 1,
};

const settings = { ...DEFAULTS };
const fontSize = 13;
const referenceHeight = 500;
const sceneFill = 0.84;
const surfaceGlyphFill = 0.88;
const partsState = createMaterialState(objects);
let selectedPart = null;

function glyphStyle(objectId, face) {
  const material = resolveMaterial(face, partsState[objectId][face.part], settings.characterSet, settings.density);
  const style = prepareGlyphs(objectId, face.id, settings.seed, material);
  style.part = face.part;
  return style;
}

function drawCell(style, column, row, x, y, columnStep, rowStep, baselineOffset, worldX, worldY) {
  let glyph = computeGlyph(style, column, row);
  if (glyph && motion.time) {
    const scene = scenes[settings.object];
    const height = scene.bounds.bottom - scene.bounds.top;
    glyph = animateGlyph(glyph, style, column, row, (worldX - scene.centerX) / height,
      (worldY - scene.bounds.top) / height);
  }
  if (!glyph) return 0;

  const centerX = x + glyph.dx * columnStep;
  const centerY = y + glyph.dy * rowStep;
  context.fillStyle = glyph.color;
  if (glyph.rotation === 0 && glyph.scale === 1) {
    context.fillText(glyph.text, centerX, centerY + baselineOffset);
  } else {
    context.save();
    context.translate(centerX, centerY);
    context.rotate(glyph.rotation);
    context.scale(glyph.scale, glyph.scale);
    context.fillText(glyph.text, 0, baselineOffset);
    context.restore();
  }
  return 1;
}

function measureGrid(context) {
  const metrics = context.measureText("M");
  const glyphs = new Set(
    Object.values(baseMaterials).map(material => material.glyphs).join("")
    + Object.values(characterSets).join(""),
  );
  const glyphMetrics = [...glyphs].map(glyph => context.measureText(glyph));

  const halfCellWidth = Math.max(metrics.width / 2, ...glyphMetrics.flatMap(
    glyph => [glyph.actualBoundingBoxLeft, glyph.actualBoundingBoxRight],
  ));
  const ascent = Math.max(...glyphMetrics.map(glyph => glyph.actualBoundingBoxAscent));
  const descent = Math.max(...glyphMetrics.map(glyph => glyph.actualBoundingBoxDescent));

  return {
    cellWidth: Math.ceil(2 * halfCellWidth),
    cellHeight: Math.ceil(Math.max(fontSize * 1.15, ascent + descent)),
    baselineOffset: (ascent - descent) / 2,
  };
}

// Renderer — отрисовка
const canvas = document.querySelector("canvas");
let context = canvas.getContext("2d");
const scenes = Object.fromEntries(objects.map(object => {
  const scene = prepareObject(object);
  return [scene.id, scene];
}));

function clipToFace(face, scale) {
  context.beginPath();
  for (const region of face.regions) {
    const [[x, y], ...vertices] = region;
    context.moveTo(x * scale, y * scale);
    for (const [px, py] of vertices) context.lineTo(px * scale, py * scale);
    context.closePath();
  }
  context.clip();
}

function renderScreenGrid({ id, bounds, surfaces }, scale, { cellWidth, cellHeight, baselineOffset }) {
  const cellsByFace = new Map();
  let potential = 0;
  let drawn = 0;

  // Сетка привязана к центру координат сцены, на ячейку приходится один символ.
  for (let row = Math.ceil(bounds.top * scale / cellHeight); row <= Math.floor(bounds.bottom * scale / cellHeight); row++) {
    const y = row * cellHeight;
    for (let column = Math.ceil(bounds.left * scale / cellWidth); column <= Math.floor(bounds.right * scale / cellWidth); column++) {
      const x = column * cellWidth;
      const face = nearestFace(surfaces, x / scale, y / scale);
      if (!face) continue;
      if (!cellsByFace.has(face)) cellsByFace.set(face, []);
      cellsByFace.get(face).push([column, row, x, y]);
      potential++;
    }
  }

  for (const [face, cells] of cellsByFace) {
    const style = glyphStyle(id, face);
    context.save();
    clipToFace(face, scale);
    for (const [column, row, x, y] of cells) {
      drawn += drawCell(style, column, row, x, y, cellWidth, cellHeight, baselineOffset, x / scale, y / scale);
    }
    context.restore();
  }
  return { potential, drawn };
}

function renderSurfaceGrid({ id, surfaces }, scale, { cellWidth, cellHeight, baselineOffset }) {
  let potential = 0;
  let drawn = 0;

  for (const face of surfaces) {
    const style = glyphStyle(id, face);
    const [x, y] = face.grid.origin.map(value => value * scale);
    const [ux, uy] = face.grid.along.map(value => value * scale);
    const [vx, vy] = face.grid.down.map(value => value * scale);
    // Площадь сохраняет сопоставимую плотность сеток, отношение длин — пропорции прямоугольных граней.
    const area = Math.abs(ux * vy - uy * vx);
    const aspect = Math.hypot(ux, uy) / Math.hypot(vx, vy);
    const columns = Math.max(1, Math.round(Math.sqrt(area * aspect) / cellWidth));
    const rows = Math.max(1, Math.round(Math.sqrt(area / aspect) / cellHeight));
    const columnStep = cellWidth / surfaceGlyphFill;
    const rowStep = cellHeight / surfaceGlyphFill;
    const localWidth = columns * columnStep;
    const localHeight = rows * rowStep;

    context.save();
    clipToFace(face, scale);
    context.transform(ux / localWidth, uy / localWidth, vx / localHeight, vy / localHeight, x, y);
    for (let row = 0; row < rows; row++) {
      const v = (row + 0.5) / rows;
      for (let column = 0; column < columns; column++) {
        const u = (column + 0.5) / columns;
        const centerX = (x + u * ux + v * vx) / scale;
        const centerY = (y + u * uy + v * vy) / scale;
        if (nearestFace(surfaces, centerX, centerY) !== face) continue;
        potential++;
        drawn += drawCell(style, column, row, (column + 0.5) * columnStep, (row + 0.5) * rowStep,
          columnStep, rowStep, baselineOffset, centerX, centerY);
      }
    }
    context.restore();
  }
  return { potential, drawn };
}

const renderers = { screen: renderScreenGrid, surface: renderSurfaceGrid };

function render() {
  const start = performance.now();
  const { width, height } = canvas.getBoundingClientRect();
  if (width === 0 || height === 0) return;

  const pixelRatio = window.devicePixelRatio || 1;
  const pixelWidth = Math.max(1, Math.round(width * pixelRatio));
  const pixelHeight = Math.max(1, Math.round(height * pixelRatio));
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
  context.resetTransform();
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
  context.translate(width / 2, height / 2);

  const { potential, drawn } = drawScene(width, height);
  const elapsed = performance.now() - start;
  stats.mode.textContent = controls.mode.selectedOptions[0].textContent;
  stats.cells.textContent = potential;
  stats.glyphs.textContent = drawn;
  stats.time.textContent = `${elapsed.toFixed(2)} ms`;
}

function drawScene(width, height) {
  const scene = scenes[settings.object];
  const sceneWidth = scene.bounds.right - scene.bounds.left;
  const sceneHeight = scene.bounds.bottom - scene.bounds.top;
  const planeScale = referenceHeight / sceneHeight;
  const fit = Math.min(1, width * sceneFill / (sceneWidth * planeScale), height * sceneFill / referenceHeight);
  const resolution = settings.resolution / 100;
  const scale = planeScale * resolution;
  context.scale(fit / resolution, fit / resolution);
  context.translate(-scene.centerX * scale, -scene.centerY * scale);
  context.font = `${fontSize}px ${getComputedStyle(canvas).fontFamily}`;
  context.textAlign = "center";
  context.textBaseline = "alphabetic";

  const metrics = measureGrid(context);
  return renderers[settings.mode](scene, scale, metrics);
}

// Controls — управление
const controls = {
  object: document.getElementById("object"),
  mode: document.getElementById("rendering-mode"),
  resolution: document.getElementById("resolution"),
  density: document.getElementById("density"),
  characterSet: document.getElementById("character-set"),
  seed: document.getElementById("seed"),
};
const stats = {
  mode: document.getElementById("stat-mode"),
  cells: document.getElementById("stat-cells"),
  glyphs: document.getElementById("stat-glyphs"),
  time: document.getElementById("stat-time"),
};
const sliderValues = {
  resolution: document.getElementById("resolution-value"),
  density: document.getElementById("density-value"),
};

const partLabels = {
  roof: "Roof", walls: "Walls", frame: "Frame", foundation: "Foundation",
  door: "Door", windows: "Windows", chimney: "Chimney",
  top: "Top", left: "Left", right: "Right", bottom: "Bottom", west: "West", back: "Back",
};
const partsList = document.getElementById("parts");
const localSet = document.getElementById("material-character-set");
const materialTarget = document.getElementById("material-target");
const materialSliders = {};

function currentMaterials() {
  return selectedMaterials(partsState, settings.object, selectedPart);
}

function syncMaterialControls() {
  const materials = currentMaterials();
  materialTarget.textContent = selectedPart === null ? "All Parts" : partLabels[selectedPart];
  localSet.value = commonMaterialValue(materials, "characterSet") ?? "";
  for (const [field, { input, output }] of Object.entries(materialSliders)) {
    const value = commonMaterialValue(materials, field);
    const mixed = value === null;
    const values = materials.map(m => m[field]);
    input.value = mixed ? Math.round(values.reduce((a,b) => a+b, 0) / values.length) : value;
    input.toggleAttribute("data-mixed", mixed);
    output.value = mixed ? `${Math.min(...values)}–${Math.max(...values)}%` : `${value}%`;
    input.setAttribute("aria-valuetext", output.value);
  }
  for (const button of presetsList.children) {
    const matches = Object.entries(effectPresets[button.textContent])
      .every(([field, value]) => commonMaterialValue(materials, field) === value);
    button.setAttribute("aria-pressed", String(matches));
  }
}

function syncParts() {
  const list = [[null, "All Parts"], ...Object.keys(partsState[settings.object]).map(part => [part, partLabels[part]])];
  const buttons = list.map(([part, label]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.setAttribute("aria-pressed", String(part === selectedPart));
    button.onclick = () => {
      selectedPart = part;
      partsList.querySelector('[aria-pressed="true"]').setAttribute("aria-pressed", "false");
      button.setAttribute("aria-pressed", "true");
      syncMaterialControls();
    };
    return button;
  });
  partsList.replaceChildren(...buttons);
}

const sliderTemplate = document.getElementById("material-slider");
const slidersContainer = document.getElementById("material-fields");
for (const [field, { label, max }] of Object.entries(materialFields)) {
  const slider = sliderTemplate.content.firstElementChild.cloneNode(true);
  const input = slider.querySelector("input");
  const output = slider.querySelector("output");
  input.id = `material-${field}`;
  input.max = max;
  output.htmlFor.value = input.id;
  const caption = slider.querySelector("label");
  caption.htmlFor = input.id;
  caption.textContent = label;
  materialSliders[field] = { input, output };
  const update = () => {
    setMaterialValue(currentMaterials(), field, input.valueAsNumber);
    syncMaterialControls();
    render();
  };
  input.addEventListener("input", update);
  // A click at the thumb's starting position also resolves a mixed range.
  input.addEventListener("pointerup", () => {
    if (input.hasAttribute("data-mixed")) update();
  });
  slidersContainer.append(slider);
}

const presetsList = document.getElementById("presets");
for (const preset of Object.keys(effectPresets)) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = preset;
  button.onclick = () => {
    applyEffectPreset(currentMaterials(), preset);
    syncMaterialControls();
    render();
  };
  presetsList.append(button);
}

localSet.addEventListener("change", () => {
  setMaterialValue(currentMaterials(), "characterSet", localSet.value);
  syncMaterialControls();
  render();
});
document.getElementById("random-material").onclick = () => {
  for (const [part, material] of Object.entries(partsState[settings.object])) {
    if (selectedPart === null || selectedPart === part) randomizeMaterial(part, material);
  }
  syncMaterialControls();
  render();
};
document.getElementById("reset-material").addEventListener("click", () => {
  resetMaterials(currentMaterials());
  syncMaterialControls();
  render();
});

function syncControls() {
  canvas.setAttribute("aria-label", `Isometric ASCII rendering of ${settings.object}`);
  for (const [name, control] of Object.entries(controls)) {
    control.value = settings[name];
  }
  for (const [name, output] of Object.entries(sliderValues)) {
    output.value = `${settings[name]}%`;
  }
  controls.seed.removeAttribute("aria-invalid");
}

for (const name of ["object", "mode", "characterSet"]) {
  controls[name].addEventListener("change", () => {
    settings[name] = controls[name].value;
    if (name === "object") {
      selectedPart = null;
      syncControls();
      syncParts();
      syncMaterialControls();
    }
    render();
  });
}
for (const [name, output] of Object.entries(sliderValues)) {
  controls[name].addEventListener("input", () => {
    settings[name] = controls[name].valueAsNumber;
    output.value = `${settings[name]}%`;
    render();
  });
}

controls.seed.addEventListener("input", () => {
  if (!controls.seed.validity.valid) {
    controls.seed.setAttribute("aria-invalid", "true");
    return;
  }
  controls.seed.removeAttribute("aria-invalid");
  settings.seed = controls.seed.valueAsNumber;
  render();
});
controls.seed.addEventListener("blur", () => {
  controls.seed.value = settings.seed;
  controls.seed.removeAttribute("aria-invalid");
});
document.getElementById("random").addEventListener("click", () => {
  const [seed] = crypto.getRandomValues(new Uint32Array(1));
  settings.seed = seed === settings.seed ? (seed + 1) >>> 0 : seed;
  syncControls();
  render();
});
document.getElementById("reset").addEventListener("click", () => {
  setPlaying(false);
  motion.time = 0;
  animation.value = motion.mode = "instability";
  speed.value = "1";
  motion.speed = 1;
  play.disabled = speed.disabled = false;
  Object.assign(settings, DEFAULTS);
  for (const object of objects) resetMaterials(selectedMaterials(partsState, object.id, null));
  selectedPart = null;
  syncControls();
  syncParts();
  syncMaterialControls();
  render();
});

syncControls();
syncParts();
syncMaterialControls();
new ResizeObserver(render).observe(canvas);

const play = document.getElementById("play");
const animation = document.getElementById("animation");
const speed = document.getElementById("speed");
let pendingFrame, lastFrame = null;

function tick(now) {
  if (lastFrame === null) lastFrame = now;
  const elapsed = now - lastFrame;
  if (elapsed >= 1000 / 30 - 1) {
    motion.time += Math.min(elapsed, 150) * 0.001 * motion.speed;
    lastFrame = now;
    render();
  }
  pendingFrame = requestAnimationFrame(tick);
}
function setPlaying(value) {
  cancelAnimationFrame(pendingFrame);
  motion.playing = value;
  lastFrame = null;
  play.textContent = value ? "Ⅱ Pause" : "▶ Play";
  if (value && !document.hidden) pendingFrame = requestAnimationFrame(tick);
}
play.onclick = () => setPlaying(!motion.playing);
animation.onchange = () => {
  motion.mode = animation.value;
  motion.time = 0;
  play.disabled = speed.disabled = motion.mode === "off";
  setPlaying(!play.disabled);
  render();
};
speed.onchange = () => { motion.speed = Number(speed.value); };
document.addEventListener("visibilitychange", () => setPlaying(motion.playing));
