"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const {
  createMaterialState, selectedMaterials, commonMaterialValue, setMaterialValue,
  resetMaterials, applyEffectPreset, resolveMaterial, materialDefaults, effectPresets,
} = require("../src/studio/materials.js");

const objects = vm.runInNewContext(`${fs.readFileSync(path.resolve(__dirname, "../src/studio/objects.js"), "utf8")}\nobjects;`);
const roofFace = { material: "roof", tone: "front" };

test("materials follow model parts and stay independent within and across objects", () => {
  const state = createMaterialState(objects);
  assert.deepEqual(Object.keys(state.House_01), ["foundation", "walls", "roof", "frame", "door", "windows", "chimney"]);
  assert.deepEqual(Object.keys(state.Cube_01), ["top", "left", "right", "bottom", "west", "back"]);
  setMaterialValue(selectedMaterials(state, "House_01", "roof"), "density", 45);
  setMaterialValue(selectedMaterials(state, "Cube_01", null), "density", 75);
  const house = selectedMaterials(state, "House_01", null);
  assert.equal(commonMaterialValue(house, "density"), null);
  assert.equal(state.House_01.walls.density, 100);
  assert.equal(state.House_01.roof.density, 45);
  assert.equal(state.Cube_01.top.density, 75);

  setMaterialValue(house, "jitter", 50);
  assert.equal(commonMaterialValue(house, "jitter"), 50);
  assert.equal(commonMaterialValue(house, "density"), null);
  assert.equal(state.Cube_01.top.jitter, 0);
});

test("global character sets and density combine with local overrides", () => {
  const material = { ...materialDefaults, density: 150 };
  assert.equal(resolveMaterial(roofFace, material, "minimal", 50).glyphs, ".:+");
  assert.equal(resolveMaterial(roofFace, material, "minimal", 50).density, 0.75);
  assert.equal(resolveMaterial(roofFace, material, "minimal", 100).density, 1);
  assert.equal(resolveMaterial(roofFace, material, "minimal", 0).density, 0);
  material.characterSet = "mixed";
  assert.equal(resolveMaterial(roofFace, material, "minimal", 50).glyphs, "==+=-=");
});

test("presets change effect parameters only and material reset respects its scope", () => {
  const state = createMaterialState(objects);
  const roof = selectedMaterials(state, "House_01", "roof");
  const wall = state.House_01.walls;
  setMaterialValue(roof, "density", 45);
  setMaterialValue(roof, "brightness", 130);
  setMaterialValue(roof, "characterSet", "linear");
  setMaterialValue([wall], "jitter", 20);

  for (const [preset, effects] of Object.entries(effectPresets)) {
    applyEffectPreset(roof, preset);
    assert.deepEqual(roof[0], { ...materialDefaults, ...effects, density: 45, brightness: 130, characterSet: "linear" });
    assert.equal(wall.jitter, 20);
  }

  resetMaterials(roof);
  assert.deepEqual(roof[0], materialDefaults);
  assert.equal(wall.jitter, 20);
  resetMaterials(selectedMaterials(state, "House_01", null));
  assert.deepEqual(wall, materialDefaults);
});

test("material parameters clamp at their own bounds and reject invalid input", () => {
  const material = { ...materialDefaults };
  for (const [field, max] of [["density", 200], ["brightness", 200], ["jitter", 100], ["fragmentation", 100]]) {
    setMaterialValue([material], field, max + 1);
    assert.equal(material[field], max);
    setMaterialValue([material], field, NaN);
    assert.equal(material[field], max);
    setMaterialValue([material], field, -1);
    assert.equal(material[field], 0);
  }
  setMaterialValue([material], "characterSet", "invalid");
  assert.equal(material.characterSet, "inherit");
});

test('generation protects details, preserves alphabet and respects roof limits',()=>{
  const { randomizeMaterial }=require('../src/studio/materials.js');
  const limits=require('../src/studio/materials.js').materialDefaults;
  for(const part of ['roof','walls','frame','windows','top']){
    for(const n of [0,0.5,0.999999]){
      const m={characterSet:'linear'};
      randomizeMaterial(part,m,()=>n);
      assert.equal(m.characterSet,'linear');
      for(const key of Object.keys(limits)) if(key!=='characterSet')assert(Number.isInteger(m[key]));
      if(part==='roof'){
        assert(m.density>=75 && m.density<=100 && m.brightness>=80 && m.brightness<=120);
        assert(m.distortion>=10 && m.distortion<=35 && m.jitter<=20 && m.fragmentation<=5);
      }
      if(['frame','windows'].includes(part))assert.equal(m.fragmentation+m.shift,0);
    }
  }
});
