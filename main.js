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
// Material & Glyphs — материалы и символы
const materials = {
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

function hash32(value) {
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d);
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b);
  return (value ^ (value >>> 16)) >>> 0;
}

function faceKey(id) {
  // Числовые ключи граней куба сохраняют рисунок из предыдущей версии.
  if (typeof id === "number") return id + 1;
  let key = 0;
  for (const character of id) key = Math.imul(key, 31) + character.charCodeAt(0) | 0;
  return key;
}

function drawCell(face, column, row, x, y) {
  const key = settings.seed ^ Math.imul(face.key, 0x9e3779b1)
    ^ Math.imul(column, 0x85ebca77) ^ Math.imul(row, 0xc2b2ae3d);
  // Отдельный хеш для плотности сохраняет символ при изменении порога.
  if (hash32(key ^ 0xa5a5a5a5) >= settings.density * (0x100000000 / 100)) return 0;

  const material = materials[face.material];
  const glyphs = characterSets[settings.characterSet] || material.glyphs;
  context.fillStyle = material.colors?.[face.tone] || material.color;
  context.fillText(glyphs[hash32(key) % glyphs.length], x, y);
  return 1;
}

function measureGrid(context) {
  const metrics = context.measureText("M");
  const glyphs = new Set(
    Object.values(materials).map(material => material.glyphs).join("")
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
const context = canvas.getContext("2d");
const scenes = Object.fromEntries(objects.map(object => {
  const scene = prepareObject(object);
  for (const face of scene.surfaces) face.key = faceKey(face.id);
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

function renderScreenGrid({ bounds, surfaces }, scale, { cellWidth, cellHeight, baselineOffset }) {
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
    context.save();
    clipToFace(face, scale);
    for (const [column, row, x, y] of cells) {
      drawn += drawCell(face, column, row, x, y + baselineOffset);
    }
    context.restore();
  }
  return { potential, drawn };
}

function renderSurfaceGrid({ surfaces }, scale, { cellWidth, cellHeight, baselineOffset }) {
  let potential = 0;
  let drawn = 0;

  for (const face of surfaces) {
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
        drawn += drawCell(face, column, row,
          (column + 0.5) * columnStep, (row + 0.5) * rowStep + baselineOffset);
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
  const { potential, drawn } = renderers[settings.mode](scene, scale, metrics);
  const elapsed = performance.now() - start;
  stats.mode.textContent = controls.mode.selectedOptions[0].textContent;
  stats.cells.textContent = potential;
  stats.glyphs.textContent = drawn;
  stats.time.textContent = `${elapsed.toFixed(2)} ms`;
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
    if (name === "object") syncControls();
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
  Object.assign(settings, DEFAULTS);
  syncControls();
  render();
});

syncControls();
new ResizeObserver(render).observe(canvas);
