"use strict";

const EPSILON = 1e-9;

function subtract(a, b) {
  return a.map((value, index) => value - b[index]);
}

function dot(a, b) {
  return a.reduce((sum, value, index) => sum + value * b[index], 0);
}

function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

// Ортографическая камера. Глубина растёт в сторону камеры.
const towardCamera = [1, 1, 1].map(value => value / Math.sqrt(3));
const screenRight = [1, 0, -1].map(value => value / Math.sqrt(2));
const screenDown = [1, -2, 1].map(value => value / Math.sqrt(6));

function project(vertex) {
  return [dot(vertex, screenRight), dot(vertex, screenDown)];
}

function edgeLine([ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  return [-dy, dx, dy * ax - dx * ay];
}

function lineValue([a, b, c], x, y) {
  return a * x + b * y + c;
}

function polygonArea(polygon) {
  return polygon.reduce((area, [x, y], index) => {
    const [nextX, nextY] = polygon[(index + 1) % polygon.length];
    return area + x * nextY - y * nextX;
  }, 0) / 2;
}

function bounds(polygon) {
  const xs = polygon.map(([x]) => x);
  const ys = polygon.map(([, y]) => y);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

function overlaps(a, b) {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

function clipPolygon(polygon, line, side = 1) {
  const result = [];
  for (let index = 0; index < polygon.length; index++) {
    const point = polygon[index];
    const next = polygon[(index + 1) % polygon.length];
    const rawValue = lineValue(line, ...point);
    const rawNext = lineValue(line, ...next);
    const value = Math.abs(rawValue) > EPSILON ? side * rawValue : 0;
    const nextValue = Math.abs(rawNext) > EPSILON ? side * rawNext : 0;
    if (value >= 0) result.push(point);
    if ((value < 0 && nextValue > 0) || (value > 0 && nextValue < 0)) {
      const t = value / (value - nextValue);
      result.push([point[0] + t * (next[0] - point[0]), point[1] + t * (next[1] - point[1])]);
    }
  }
  return result;
}

function hasArea(polygon) {
  return polygon.length >= 3 && polygonArea(polygon) > EPSILON;
}

function polygonEdges(polygon) {
  return polygon.map((point, index) => edgeLine(point, polygon[(index + 1) % polygon.length]));
}

function subtractPolygon(polygon, edges) {
  // Каждый внешний фрагмент исключён из остатка перед обработкой следующего ребра.
  const pieces = [];
  let inside = polygon;
  for (const edge of edges) {
    const outside = clipPolygon(inside, edge, -1);
    if (hasArea(outside)) pieces.push(outside);
    inside = clipPolygon(inside, edge);
    if (!hasArea(inside)) return [polygon];
  }
  return pieces;
}

function visibleRegions(face, surfaces) {
  let regions = [face.outline];
  for (const other of surfaces) {
    if (face === other || !overlaps(face.bounds, other.bounds)) continue;
    const depthDifference = subtract(other.depth, face.depth);
    if (depthDifference.every(value => Math.abs(value) <= EPSILON) && other.order > face.order) continue;

    // Проекция заслоняет только там, где глубина другой плоскости ближе к камере.
    let occlusion = clipPolygon(face.outline, depthDifference);
    for (const edge of other.edges) occlusion = clipPolygon(occlusion, edge);
    if (!hasArea(occlusion)) continue;

    const edges = polygonEdges(occlusion);
    const occlusionBounds = bounds(occlusion);
    regions = regions.flatMap(region => overlaps(bounds(region), occlusionBounds)
      ? subtractPolygon(region, edges) : [region]);
    if (regions.length === 0) break;
  }
  return regions;
}

function prepareObject(object) {
  const projected = object.vertices.map(project);
  const objectBounds = bounds(projected);
  const centerX = (objectBounds.left + objectBounds.right) / 2;
  const centerY = (objectBounds.top + objectBounds.bottom) / 2;
  const surfaces = object.faces.flatMap((face, order) => {
    const [a, b, c] = face.indices.map(index => object.vertices[index]);
    const normal = cross(subtract(b, a), subtract(c, a));
    const cameraComponent = dot(normal, towardCamera);
    if (cameraComponent <= EPSILON) return [];

    const outline = face.indices.map(index => projected[index]);
    if (polygonArea(outline) < 0) outline.reverse();
    const [origin, columnEnd, rowEnd] = face.grid;
    return [{
      ...face,
      order,
      outline,
      bounds: bounds(outline),
      edges: polygonEdges(outline),
      depth: [
        -dot(normal, screenRight) / cameraComponent,
        -dot(normal, screenDown) / cameraComponent,
        dot(normal, a) / cameraComponent,
      ],
      grid: {
        origin: project(origin),
        along: project(subtract(columnEnd, origin)),
        down: project(subtract(rowEnd, origin)),
      },
    }];
  });

  for (const face of surfaces) {
    face.regions = visibleRegions(face, surfaces);
  }

  return {
    id: object.id,
    bounds: objectBounds,
    centerX,
    centerY,
    surfaces: surfaces.filter(face => face.regions.length > 0),
  };
}

function nearestFace(surfaces, x, y) {
  let nearest = null;
  let nearestDepth = -Infinity;
  for (const face of surfaces) {
    const { left, right, top, bottom } = face.bounds;
    if (x < left - EPSILON || x > right + EPSILON || y < top - EPSILON || y > bottom + EPSILON) continue;
    if (!face.edges.every(edge => lineValue(edge, x, y) >= -EPSILON)) continue;
    const depth = lineValue(face.depth, x, y);
    if (depth > nearestDepth + EPSILON) {
      nearest = face;
      nearestDepth = depth;
    }
  }
  return nearest;
}
