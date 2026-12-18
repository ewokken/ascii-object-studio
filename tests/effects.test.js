"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { prepareGlyphs, computeGlyph } = require("../src/studio/effects.js");
const { resolveMaterial, materialDefaults } = require("../src/studio/materials.js");

const face = { id: "roof/east-slope/edge-2", material: "roof", tone: "top" };
const cubeFace = { id: 0, material: "top" };

function grid(style) {
  return Array.from({ length: 240 }, (_, index) => computeGlyph(style, index % 20 - 6, Math.floor(index / 20) - 3));
}

function style(effects = {}, seed = 1, object = "House_01") {
  return prepareGlyphs(object, face.id, seed, resolveMaterial(face, { ...materialDefaults, ...effects }, "mixed", 100));
}

// LAB-003 sampling order and thresholds, kept here as a regression reference.
function legacyHash(value) {
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d);
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b);
  return (value ^ (value >>> 16)) >>> 0;
}

test("zero effects reproduce LAB-003 glyphs, shading, density and identity transform", () => {
  for (const [object, surface, key, glyphs, color] of [
    ["House_01", face, [...face.id].reduce((hash, char) => (Math.imul(hash, 31) + char.charCodeAt(0)) | 0, 0), "==+=-=", "#aeaeae"],
    ["Cube_01", cubeFace, 1, "+++==+", "#dedede"],
  ]) {
    for (const seed of [0, 1, 0xffffffff]) {
      for (const density of [0, 37, 100]) {
        const prepared = prepareGlyphs(object, surface.id, seed, resolveMaterial(surface, materialDefaults, "mixed", density));
        for (let column = -10; column <= 10; column++) {
          const row = column + 5;
          const cellKey = seed ^ Math.imul(key, 0x9e3779b1)
            ^ Math.imul(column, 0x85ebca77) ^ Math.imul(row, 0xc2b2ae3d);
          const expected = legacyHash(cellKey ^ 0xa5a5a5a5) >= density * (0x100000000 / 100) ? null : {
            text: glyphs[legacyHash(cellKey) % glyphs.length], color, dx: 0, dy: 0, scale: 1, rotation: 0,
          };
          assert.deepEqual(computeGlyph(prepared, column, row), expected);
        }
      }
    }
  }
});

test("effects reproduce for a seed and depend on object identity", () => {
  const effects = { jitter: 75, scale: 80, rotation: 33, variation: 85, shift: 80, fragmentation: 38 };
  const expected = grid(style(effects, 314159));
  assert.deepEqual(grid(style(effects, 314159)), expected);
  assert.notDeepEqual(grid(style(effects, 314160)), expected);
  assert.notDeepEqual(grid(style(effects, 314159, "Cube_01")), expected);
});

test("changing a single effect preserves unrelated glyph properties", () => {
  const effects = { jitter: 40, scale: 40, rotation: 40, variation: 40, shift: 40, fragmentation: 0 };
  const expected = grid(style(effects));
  for (const [field, keys] of Object.entries({
    jitter: ["dx", "dy"], scale: ["scale"], rotation: ["rotation"],
    variation: ["color"], shift: ["dx"], fragmentation: [],
  })) {
    const actual = grid(style({ ...effects, [field]: 80 }));
    let changed = false;
    actual.forEach((glyph, index) => {
      if (!glyph) {
        assert.equal(field, "fragmentation");
        changed = true;
        return;
      }
      for (const key of Object.keys(glyph)) {
        if (keys.includes(key)) changed ||= glyph[key] !== expected[index][key];
        else assert.equal(glyph[key], expected[index][key]);
      }
    });
    assert.ok(changed, field);
  }
});

test("Data Shift follows row pairs and Fragmentation follows neighboring blocks", () => {
  const shifted = style({ shift: 100 });
  const a = computeGlyph(shifted, 0, 0);
  assert.notEqual(a.dx, 0);
  assert.equal(a.dx, computeGlyph(shifted, 4, 1).dx);
  assert.notEqual(a.dx, computeGlyph(shifted, 4, 2).dx);
  assert.equal(a.dy, 0);
  assert.notEqual(computeGlyph(style({ jitter: 100 }), 4, 1).dy, 0);

  const fragments = style({ fragmentation: 50 });
  let holes = 0;
  let filled = 0;
  for (let column = 0; column < 20; column += 4) {
    const missing = computeGlyph(fragments, column, 0) === null;
    assert.equal(computeGlyph(fragments, column + 3, 2) === null, missing);
    if (missing) holes++;
    else filled++;
  }
  assert.ok(holes > 0 && filled > 0);
});

test("maximum effects have finite, bounded transforms and fragmentation 100 clears the grid", () => {
  const maximum = style({ brightness: 200, jitter: 100, scale: 100, rotation: 100, variation: 100, shift: 100 });
  for (const glyph of grid(maximum)) {
    assert.ok(glyph.scale >= 0.68 && glyph.scale <= 1.32);
    assert.ok(Math.abs(glyph.rotation) <= 22 * Math.PI / 180);
    assert.ok(Math.abs(glyph.dx) <= 1.63 && Math.abs(glyph.dy) <= 0.28);
    assert.match(glyph.color, /^#[0-9a-f]{6}$/);
  }
  assert.ok(grid(style({ brightness: 0 })).every(glyph => glyph.color === "#000000"));
  assert.ok(grid(style({ fragmentation: 100 })).every(glyph => glyph === null));
});

test("Density Field thins monotonically and respects zero density", () => {
  const half = grid(style({ densityField: 50 }));
  const full = grid(style({ densityField: 100 }));
  assert.ok(full.some(Boolean) && full.filter(Boolean).length < half.filter(Boolean).length);
  full.forEach((g, i) => { if (g) assert.deepEqual(g, half[i]); });
  assert.ok(grid(style({ densityField: 100, density: 0 })).every(g => g === null));
});

test("Grid Distortion moves neighbors smoothly across zero and preserves text", () => {
  const warped = grid(style({ distortion: 100 }));
  const base = grid(style());
  assert.ok(warped.some(g => Math.abs(g.dx) > 0.1 && Math.abs(g.dy) > 0.1));
  warped.forEach(({ dx, dy, ...rest }, i) => {
    assert.deepEqual({ ...rest, dx: 0, dy: 0 }, base[i]);
    assert.ok(Math.abs(dx) <= 0.95 && Math.abs(dy) <= 0.65);
    if (i % 20) assert.ok(Math.abs(dx - warped[i - 1].dx) < 0.48);
    if (i >= 20) assert.ok(Math.abs(dy - warped[i - 20].dy) < 0.49);
  });
});

test("clusters favor neighboring symbols from the local set", () => {
  const sample = clusters => grid(style({ clusters, characterSet: "linear" }));
  const matches = cells => cells.filter((g,i) => i % 20 && g.text === cells[i - 1].text).length;
  const clustered = sample(100);
  assert.ok(matches(clustered) > matches(sample(0)));
  assert.ok(clustered.every(g => "/\\|-+".includes(g.text)));
});

test("surface effects reproduce by seed and respect total fragmentation", () => {
  const effects = { distortion: 78, clusters: 80, densityField: 46 };
  const cells = grid(style(effects, 17));
  assert.notDeepEqual(cells, grid(style(effects, 23)));
  assert.deepEqual(cells, grid(style(effects, 17)));
  assert.ok(grid(style({ ...effects, fragmentation: 100 })).every(g => g === null));
});
