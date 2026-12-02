"use strict";

const DEFAULTS = {
  mode: "screen",
  resolution: 100,
  density: 100,
  characterSet: "mixed",
  seed: 1,
};

const settings = { ...DEFAULTS };
const fontSize = 13;
const referenceEdgePixels = 250;
const sceneFill = 0.84;
const surfaceGlyphFill = 0.88;
const EPSILON = 1e-9;

// Geometry — геометрия
const vertices = [
  [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
  [-1, -1,  1], [1, -1,  1], [1, 1,  1], [-1, 1,  1],
];

// Обход против часовой стрелки при взгляде снаружи.
// grid указывает углы для начала, направления строки и направления вниз.
const faces = [
  { indices: [3, 7, 6, 2], material: "top", grid: [0, 3, 1] },
  { indices: [4, 5, 6, 7], material: "left", grid: [3, 2, 0] },
  { indices: [1, 2, 6, 5], material: "right", grid: [2, 1, 3] },
  { indices: [0, 3, 2, 1] },
  { indices: [0, 4, 7, 3] },
  { indices: [0, 1, 5, 4] },
];

function subtract(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

// Projection — проекция
// Камера равно наклонена к трём осям. Координата глубины растёт к камере.
const towardCamera = [1, 1, 1].map(value => value / Math.sqrt(3));
const screenRight = [1, 0, -1].map(value => value / Math.sqrt(2));
const screenDown = [1, -2, 1].map(value => value / Math.sqrt(6));

function project(vertex) {
  return [dot(vertex, screenRight), dot(vertex, screenDown)];
}

function projectSurfaceGrid(corners, grid) {
  const [origin, columnEnd, rowEnd] = grid.map(index => corners[index]);
  // Точка на грани имеет вид origin + u * along + v * down.
  const along = subtract(columnEnd, origin);
  const down = subtract(rowEnd, origin);
  return { origin: project(origin), along: project(along), down: project(down) };
}

const projectedVertices = vertices.map(project);
const halfWidth = Math.max(...projectedVertices.map(([x]) => Math.abs(x)));
const halfHeight = Math.max(...projectedVertices.map(([, y]) => Math.abs(y)));
const projectedEdge = Math.hypot(
  projectedVertices[1][0] - projectedVertices[0][0],
  projectedVertices[1][1] - projectedVertices[0][1],
);

// Visibility — видимость поверхностей
function visibleFaces() {
  return faces.flatMap((face, id) => {
    const corners = face.indices.map(index => vertices[index]);
    const [a, b, c] = corners;
    const normal = cross(subtract(b, a), subtract(c, a));
    const cameraComponent = dot(normal, towardCamera);
    if (cameraComponent <= EPSILON) return [];

    const outline = face.indices.map(index => projectedVertices[index]);
    return [{
      id,
      material: face.material,
      grid: projectSurfaceGrid(corners, face.grid),
      outline,
      winding: Math.sign(edgeSide(outline[0], outline[1], ...outline[2])),
      plane: dot(normal, a),
      horizontal: dot(normal, screenRight),
      vertical: dot(normal, screenDown),
      cameraComponent,
    }];
  });
}

function edgeSide([ax, ay], [bx, by], x, y) {
  return (bx - ax) * (y - ay) - (by - ay) * (x - ax);
}

function nearestFace(surfaces, x, y) {
  let nearest = null;
  let nearestDepth = -Infinity;

  for (const face of surfaces) {
    const coversCenter = face.outline.every((start, index, outline) => {
      const end = outline[(index + 1) % outline.length];
      return face.winding * edgeSide(start, end, x, y) >= -EPSILON;
    });
    if (!coversCenter) continue;

    // Решаем уравнение плоскости вдоль луча через центр ячейки.
    const depth = (face.plane - face.horizontal * x - face.vertical * y)
      / face.cameraComponent;

    // При равной глубине остаётся первая грань в порядке списка faces.
    if (depth > nearestDepth + EPSILON) {
      nearest = face;
      nearestDepth = depth;
    }
  }

  return nearest;
}

// Material & Glyphs — материалы и символы
const materials = {
  top:   { color: "#dedede", glyphs: "+++==+" },
  left:  { color: "#999999", glyphs: "###%##" },
  right: { color: "#626262", glyphs: "::.:.:" },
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

function cellKey(face, column, row) {
  return settings.seed ^ Math.imul(face.id + 1, 0x9e3779b1)
    ^ Math.imul(column, 0x85ebca77) ^ Math.imul(row, 0xc2b2ae3d);
}

function drawCell(face, column, row, x, y) {
  const key = cellKey(face, column, row);
  // Отдельный хеш для плотности сохраняет символ при изменении порога.
  if (hash32(key ^ 0xa5a5a5a5) >= settings.density * (0x100000000 / 100)) return 0;

  const material = materials[face.material];
  const glyphs = characterSets[settings.characterSet] || material.glyphs;
  context.fillStyle = material.color;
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
const surfaces = visibleFaces();

function renderScreenGrid(scale, { cellWidth, cellHeight, baselineOffset }) {
  const columns = Math.ceil(halfWidth * scale / cellWidth);
  const rows = Math.ceil(halfHeight * scale / cellHeight);
  let potential = 0;
  let drawn = 0;

  // Сетка привязана к центру сцены, а на ячейку приходится один символ.
  for (let row = -rows; row <= rows; row++) {
    const y = row * cellHeight;
    for (let column = -columns; column <= columns; column++) {
      const x = column * cellWidth;
      const face = nearestFace(surfaces, x / scale, y / scale);
      if (!face) continue;

      potential++;
      drawn += drawCell(face, column, row, x, y + baselineOffset);
    }
  }
  return { potential, drawn };
}

function renderSurfaceGrid(scale, { cellWidth, cellHeight, baselineOffset }) {
  let potential = 0;
  let drawn = 0;

  for (const face of surfaces) {
    // В ортографической проекции локальные оси грани задают одно
    // аффинное преобразование для всех размещённых на ней символов.
    const outline = face.outline.map(([x, y]) => [x * scale, y * scale]);
    const [x, y] = face.grid.origin.map(value => value * scale);
    const [ux, uy] = face.grid.along.map(value => value * scale);
    const [vx, vy] = face.grid.down.map(value => value * scale);
    // Учитываем площадь проекции, сохраняя сопоставимый шаг двух сеток.
    const area = Math.abs(ux * vy - uy * vx);
    const length = Math.sqrt(area);
    const columns = Math.max(1, Math.round(length / cellWidth));
    const rows = Math.max(1, Math.round(length / cellHeight));
    const columnStep = cellWidth / surfaceGlyphFill;
    const rowStep = cellHeight / surfaceGlyphFill;
    potential += columns * rows;

    context.save();
    context.beginPath();
    context.moveTo(...outline[0]);
    for (const vertex of outline.slice(1)) context.lineTo(...vertex);
    context.closePath();
    context.clip();
    const localWidth = columns * columnStep;
    const localHeight = rows * rowStep;
    context.transform(ux / localWidth, uy / localWidth, vx / localHeight, vy / localHeight, x, y);

    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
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

  const planeScale = referenceEdgePixels / projectedEdge;
  const fit = Math.min(
    1,
    width * sceneFill / (2 * halfWidth * planeScale),
    height * sceneFill / (2 * halfHeight * planeScale),
  );
  const resolution = settings.resolution / 100;
  context.scale(fit / resolution, fit / resolution);
  context.font = `${fontSize}px ${getComputedStyle(canvas).fontFamily}`;
  context.textAlign = "center";
  context.textBaseline = "alphabetic";

  const metrics = measureGrid(context);
  const { potential, drawn } = renderers[settings.mode](planeScale * resolution, metrics);
  const elapsed = performance.now() - start;
  stats.mode.textContent = controls.mode.selectedOptions[0].textContent;
  stats.cells.textContent = potential;
  stats.glyphs.textContent = drawn;
  stats.time.textContent = `${elapsed.toFixed(2)} ms`;
}

// Controls — управление
const controls = {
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
  for (const [name, control] of Object.entries(controls)) {
    control.value = settings[name];
  }
  for (const [name, output] of Object.entries(sliderValues)) {
    output.value = `${settings[name]}%`;
  }
  controls.seed.removeAttribute("aria-invalid");
}

for (const name of ["mode", "characterSet"]) {
  controls[name].addEventListener("change", () => {
    settings[name] = controls[name].value;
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
