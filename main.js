"use strict";

const SETTINGS = {
  fontSize: 13,        // Меньше размер — больше символов на грани.
  lineHeight: 1.15,    // Шаг строк относительно размера шрифта.
  maxEdgePixels: 250,  // Максимальная длина ребра после проекции.
  sceneFill: 0.84,     // Доля доступной ширины и высоты для куба.
  materials: {
    top:   { color: "#dedede", glyphs: "+++==+" },
    left:  { color: "#999999", glyphs: "###%##" },
    right: { color: "#626262", glyphs: "::.:.:" },
  },
};

const EPSILON = 1e-9;

// Geometry — геометрия
const vertices = [
  [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
  [-1, -1,  1], [1, -1,  1], [1, 1,  1], [-1, 1,  1],
];

// Обход против часовой стрелки при взгляде на грань снаружи.
const faces = [
  { indices: [3, 7, 6, 2], material: "top" },
  { indices: [4, 5, 6, 7], material: "left" },
  { indices: [1, 2, 6, 5], material: "right" },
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

const projectedVertices = vertices.map(project);
const halfWidth = Math.max(...projectedVertices.map(([x]) => Math.abs(x)));
const halfHeight = Math.max(...projectedVertices.map(([, y]) => Math.abs(y)));
const projectedEdge = Math.hypot(
  projectedVertices[1][0] - projectedVertices[0][0],
  projectedVertices[1][1] - projectedVertices[0][1],
);

// Visibility — видимость поверхностей
function visibleFaces() {
  return faces.flatMap(face => {
    const [a, b, c] = face.indices.map(index => vertices[index]);
    const normal = cross(subtract(b, a), subtract(c, a));
    const cameraComponent = dot(normal, towardCamera);
    if (cameraComponent <= EPSILON) return [];

    const outline = face.indices.map(index => projectedVertices[index]);
    return [{
      material: face.material,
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
function glyphAt(material, column, row) {
  const pattern = material.glyphs;
  const index = (column + 2 * row) % pattern.length;
  return pattern[(index + pattern.length) % pattern.length];
}

function measureGrid(context) {
  const metrics = context.measureText("M");
  const glyphs = new Set(Object.values(SETTINGS.materials).flatMap(
    material => [...material.glyphs],
  ));
  const glyphMetrics = [...glyphs].map(glyph => context.measureText(glyph));

  const halfCellWidth = Math.max(metrics.width / 2, ...glyphMetrics.flatMap(
    glyph => [glyph.actualBoundingBoxLeft, glyph.actualBoundingBoxRight],
  ));
  const ascent = Math.max(...glyphMetrics.map(glyph => glyph.actualBoundingBoxAscent));
  const descent = Math.max(...glyphMetrics.map(glyph => glyph.actualBoundingBoxDescent));

  return {
    cellWidth: Math.ceil(2 * halfCellWidth),
    cellHeight: Math.ceil(Math.max(SETTINGS.fontSize * SETTINGS.lineHeight, ascent + descent)),
    baselineOffset: (ascent - descent) / 2,
  };
}

// Renderer — отрисовка
const canvas = document.querySelector("canvas");
const context = canvas.getContext("2d");
const surfaces = visibleFaces();

function render() {
  const { width, height } = canvas.getBoundingClientRect();
  if (width === 0 || height === 0) return;

  const pixelRatio = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);

  const fontFamily = getComputedStyle(canvas).fontFamily;
  context.font = `${SETTINGS.fontSize}px ${fontFamily}`;
  context.textAlign = "center";
  context.textBaseline = "alphabetic";

  const { cellWidth, cellHeight, baselineOffset } = measureGrid(context);
  const scale = Math.min(
    SETTINGS.maxEdgePixels / projectedEdge,
    width * SETTINGS.sceneFill / (2 * halfWidth),
    height * SETTINGS.sceneFill / (2 * halfHeight),
  );
  const columns = Math.ceil(halfWidth * scale / cellWidth);
  const rows = Math.ceil(halfHeight * scale / cellHeight);

  // Сетка привязана к центру сцены, а на ячейку приходится один символ.
  for (let row = -rows; row <= rows; row++) {
    const y = row * cellHeight;
    for (let column = -columns; column <= columns; column++) {
      const x = column * cellWidth;
      const face = nearestFace(surfaces, x / scale, y / scale);
      if (!face) continue;

      const material = SETTINGS.materials[face.material];
      context.fillStyle = material.color;
      context.fillText(glyphAt(material, column, row),
        width / 2 + x, height / 2 + y + baselineOffset);
    }
  }
}

new ResizeObserver(render).observe(canvas);
