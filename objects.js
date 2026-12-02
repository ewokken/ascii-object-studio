"use strict";

const cubeVertices = [
  [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
  [-1, -1,  1], [1, -1,  1], [1, 1,  1], [-1, 1,  1],
];

const cube = {
  id: "Cube_01",
  vertices: cubeVertices,
  faces: [
    ["top", [3, 7, 6, 2]],
    ["left", [4, 5, 6, 7]],
    ["right", [1, 2, 6, 5]],
    ["bottom", [0, 3, 2, 1], "right"],
    ["west", [0, 4, 7, 3], "left"],
    ["back", [0, 1, 5, 4], "right"],
  ].map(([part, indices, material = part], id) => {
    const gridOrder = [[0, 3, 1], [3, 2, 0], [2, 1, 3]][id] || [0, 1, 3];
    return { id, part, indices, grid: gridOrder.map(index => cubeVertices[indices[index]]), material };
  }),
};

function createHouse() {
  const vertices = [];
  const faces = [];

  function addVertices(points) {
    const start = vertices.length;
    vertices.push(...points);
    return points.map((point, index) => start + index);
  }

  // Грани выпуклы и обходятся против часовой стрелки при взгляде снаружи.
  // Три точки grid задают начало, ось столбцов и ось строк в пространстве.
  function addFace(part, name, indices, gridOrder, tone, grid) {
    faces.push({
      id: `${part}/${name}`,
      part,
      indices,
      grid: grid || gridOrder.map(index => vertices[indices[index]]),
      material: part,
      tone,
    });
  }

  function box(part, name, [x0, x1], [y0, y1], [z0, z1]) {
    const [a, b, c, d, e, f, g, h] = addVertices([
      [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
      [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
    ]);
    addFace(part, `${name}/top`, [d, h, g, c], [0, 3, 1], "top");
    addFace(part, `${name}/front`, [e, f, g, h], [3, 2, 0], "front");
    addFace(part, `${name}/right`, [b, c, g, f], [2, 1, 3], "side");
    addFace(part, `${name}/bottom`, [a, b, f, e], [0, 1, 3], "side");
    addFace(part, `${name}/left`, [a, e, h, d], [3, 2, 0], "side");
    addFace(part, `${name}/back`, [a, d, c, b], [2, 1, 3], "side");
  }

  // Сечение в XY идёт против часовой стрелки. Торцы лежат в плоскостях Z.
  function prism(part, name, profile, [z0, z1], endGrid) {
    const back = addVertices(profile.map(([x, y]) => [x, y, z0]));
    const front = addVertices(profile.map(([x, y]) => [x, y, z1]));
    addFace(part, `${name}/front`, front, [0, 1, front.length - 1], "front", endGrid?.(z1));
    addFace(part, `${name}/back`, [...back].reverse(), [0, 1, back.length - 1], "side", endGrid?.(z0));
    for (let index = 0; index < profile.length; index++) {
      const next = (index + 1) % profile.length;
      const tone = profile[next][0] < profile[index][0] ? "top" : "side";
      addFace(part, `${name}/edge-${index}`, [back[index], back[next], front[next], front[index]], [3, 0, 2], tone);
    }
  }

  const width = [-1.7, 1.7];
  const depth = [-1.35, 1.35];
  const sill = 0.30;
  const eaves = 2.45;
  const ridge = 4.00;
  const roofEdge = 1.94;
  const roofDepth = [-1.56, 1.56];
  const overhangY = eaves - (ridge - eaves) * (roofEdge - width[1]) / width[1];

  box("foundation", "stone-base", [-1.8, 1.8], [0, sill], [-1.45, 1.45]);
  box("walls", "main", width, [sill, eaves], depth);
  prism("walls", "gable", [[width[0], eaves], [width[1], eaves], [0, ridge]], depth,
    z => [[width[0], ridge, z], [width[1], ridge, z], [width[0], eaves, z]]);

  const roofThickness = 0.14;
  prism("roof", "west-slope", [
    [-roofEdge, overhangY], [0, ridge], [0, ridge + roofThickness], [-roofEdge, overhangY + roofThickness],
  ], roofDepth);
  prism("roof", "east-slope", [
    [0, ridge], [roofEdge, overhangY], [roofEdge, overhangY + roofThickness], [0, ridge + roofThickness],
  ], roofDepth);

  const beamWidth = 0.14;
  for (const [name, x] of [["left", -1.63], ["right", 1.63]]) {
    box("frame", `front-post-${name}`, [x - beamWidth / 2, x + beamWidth / 2], [sill, eaves], [1.32, 1.43]);
  }
  box("frame", "front-tie", width, [eaves - beamWidth, eaves], [1.33, 1.43]);
  box("frame", "front-sill", width, [sill, sill + beamWidth], [1.34, 1.42]);
  box("frame", "gable-post", [-0.07, 0.07], [eaves, 3.92], [1.32, 1.43]);
  for (const [name, z] of [["front", 1.28], ["middle", 0], ["back", -1.28]]) {
    box("frame", `side-post-${name}`, [1.67, 1.77], [sill, eaves], [z - beamWidth / 2, z + beamWidth / 2]);
  }
  box("frame", "side-tie", [1.68, 1.77], [eaves - beamWidth, eaves], depth);
  box("frame", "side-sill", [1.68, 1.77], [sill, sill + beamWidth], depth);
  box("door", "planks", [-0.42, 0.42], [sill, 1.83], [1.33, 1.46]);

  for (const [name, x] of [["left", -1.02], ["right", 1.02]]) {
    box("windows", `front-${name}`, [x - 0.25, x + 0.25], [1.35, 1.98], [1.34, 1.44]);
    box("frame", `front-window-sill-${name}`, [x - 0.31, x + 0.31], [1.29, 1.37], [1.34, 1.49]);
  }
  for (const [name, z] of [["front", 0.63], ["back", -0.63]]) {
    box("windows", `side-${name}`, [1.68, 1.78], [1.35, 1.98], [z - 0.25, z + 0.25]);
    box("frame", `side-window-sill-${name}`, [1.68, 1.83], [1.29, 1.37], [z - 0.31, z + 0.31]);
  }

  box("chimney", "shaft", [0.59, 1.10], [2.77, 4.40], [-0.83, -0.34]);
  box("chimney", "cap", [0.53, 1.16], [4.33, 4.49], [-0.89, -0.28]);

  return { id: "House_01", vertices, faces };
}

const objects = [cube, createHouse()];
