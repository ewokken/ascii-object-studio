"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = ["geometry.js", "objects.js"].map(file =>
  fs.readFileSync(path.join(__dirname, "..", "src", "studio", file), "utf8"));
const { objects, project, prepareObject, nearestFace, screenRight, screenDown, towardCamera, dot, subtract, cross } =
  vm.runInNewContext([...source,
    "({ objects, project, prepareObject, nearestFace, screenRight, screenDown, towardCamera, dot, subtract, cross })",
  ].join("\n"));
const [cube, house] = objects;
const tolerance = 1e-8;

test("camera projects the cube isometrically and keeps its three reference faces", () => {
  const edges = [[2, 0, 0], [0, 2, 0], [0, 0, 2]].map(edge => Math.hypot(...project(edge)));
  assert.ok(edges.every(length => Math.abs(length - Math.sqrt(8 / 3)) < tolerance));
  assert.deepEqual(Array.from(prepareObject(cube).surfaces, face => face.id), [0, 1, 2]);
});

test("House_01 has seven visible parts, stable IDs, planar polygons and two roof slopes", () => {
  const expectedParts = ["chimney", "door", "foundation", "frame", "roof", "walls", "windows"];
  assert.deepEqual([...new Set(house.faces.map(face => face.part))].sort(), expectedParts);
  assert.deepEqual([...new Set(prepareObject(house).surfaces.map(face => face.part))].sort(), expectedParts);
  assert.equal(new Set(house.faces.map(face => face.id)).size, house.faces.length);

  const roofNormals = [];
  for (const face of house.faces) {
    const [a, b, c, ...corners] = face.indices.map(index => house.vertices[index]);
    const normal = cross(subtract(b, a), subtract(c, a));
    assert.ok(Math.hypot(...normal) > tolerance, face.id);
    for (const point of [...corners, ...face.grid]) {
      assert.ok(Math.abs(dot(normal, subtract(point, a))) < tolerance, face.id);
    }
    const [origin, columnEnd, rowEnd] = face.grid;
    assert.ok(Math.hypot(...cross(subtract(columnEnd, origin), subtract(rowEnd, origin))) > tolerance, face.id);
    if (face.part === "roof" && face.tone === "top" && normal[1] > tolerance && Math.abs(normal[0]) > tolerance) {
      roofNormals.push(normal);
    }
  }
  assert.equal(roofNormals.length, 2);
  assert.ok(roofNormals[0][0] * roofNormals[1][0] < 0);
});

function cameraPoint(x, y, depth) {
  return towardCamera.map((value, index) => x * screenRight[index] + y * screenDown[index] + depth * value);
}

function testScene(...panels) {
  const vertices = [];
  const faces = panels.map(([id, radius, depthAt]) => {
    const points = [[-radius, -radius], [-radius, radius], [radius, radius], [radius, -radius]]
      .map(([x, y]) => cameraPoint(x, y, depthAt(x, y)));
    const indices = points.map((point, index) => vertices.length + index);
    vertices.push(...points);
    return { id, indices, grid: [points[0], points[3], points[1]] };
  });
  return prepareObject({ vertices, faces });
}

function polygonContains(polygon, x, y) {
  // Чётность пересечений с горизонтальным лучом, независимо от формулы отсечения.
  let inside = false;
  for (let index = 0; index < polygon.length; index++) {
    const [ax, ay] = polygon[index];
    const [bx, by] = polygon[(index + 1) % polygon.length];
    if ((ay > y) !== (by > y) && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) inside = !inside;
  }
  return inside;
}

function clipOwners(scene, x, y) {
  return Array.from(scene.surfaces.filter(face => face.regions.some(region => polygonContains(region, x, y))),
    face => face.id);
}

test("crossing planes exchange visibility inside their overlap", () => {
  const scene = testScene(["flat", 1, () => 0], ["slope", 0.8, x => x]);
  for (const [x, y, expected] of [[-0.4, 0.1, "flat"], [0.4, 0.1, "slope"], [0.9, 0.1, "flat"]]) {
    assert.equal(nearestFace(scene.surfaces, x, y).id, expected);
    assert.deepEqual(clipOwners(scene, x, y), [expected]);
  }
});

test("a closer face hides the whole rear face and coplanar ties prefer the first ID", () => {
  const scene = testScene(["rear", 0.7, () => -1], ["first", 1, () => 0], ["second", 1, () => 0]);
  assert.deepEqual(Array.from(scene.surfaces, face => face.id), ["first"]);
  assert.equal(nearestFace(scene.surfaces, 0, 0).id, "first");
  assert.deepEqual(clipOwners(scene, 0, 0), ["first"]);
  assert.equal(nearestFace(scene.surfaces, 1.1, 0), null);
});

function rayHit(object, x, y) {
  // Независимое пересечение луча с треугольниками исходных 3D-граней.
  const origin = cameraPoint(x, y, 100);
  const direction = towardCamera.map(value => -value);
  let nearest = Infinity;
  let owner;
  for (const face of object.faces) {
    const [a, ...corners] = face.indices.map(index => object.vertices[index]);
    for (let index = 1; index < corners.length; index++) {
      const ab = subtract(corners[index - 1], a);
      const ac = subtract(corners[index], a);
      const p = cross(direction, ac);
      const det = dot(ab, p);
      if (Math.abs(det) < tolerance) continue;
      const offset = subtract(origin, a);
      const u = dot(offset, p) / det;
      const q = cross(offset, ab);
      const v = dot(direction, q) / det;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const distance = dot(ac, q) / det;
      if (distance < nearest - tolerance) {
        nearest = distance;
        owner = face.id;
      }
    }
  }
  return owner;
}

for (const object of objects) {
  test(`${object.id}: nearest faces and clipping agree with 2,009 independent ray samples`, () => {
    const scene = prepareObject(object);
    const { left, right, top, bottom } = scene.bounds;
    for (let row = 0; row < 41; row++) {
      const y = top + (bottom - top) * (row + 0.372) / 41;
      for (let column = 0; column < 49; column++) {
        const x = left + (right - left) * (column + 0.217) / 49;
        const expected = rayHit(object, x, y);
        const point = `${x.toFixed(5)}, ${y.toFixed(5)}`;
        assert.equal(nearestFace(scene.surfaces, x, y)?.id, expected, point);
        assert.deepEqual(clipOwners(scene, x, y), expected === undefined ? [] : [expected], point);
      }
    }
  });
}
