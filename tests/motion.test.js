const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const ctx = vm.createContext({settings:{seed:1}});
for(const file of ['effects.js','motion.js'])
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','src','studio',file),'utf8'),ctx);
const state = vm.runInContext('motion',ctx);
const style = Object.freeze({part:'roof',glyphs:'-+=',effectSeed:42});
const glyph = {text:'-',color:'#808080',dx:0,dy:0,scale:1};
for(const mode of ['instability','noise','flow','signal','glitch']) {
  test(mode+' is repeatable and respects the material alphabet',()=>{
    state.mode=mode;
    state.time=0;
    const frame=()=>Array.from({length:360},(_,i)=>ctx.animateGlyph({...glyph},style,i%10,Math.floor(i/10), (i%10-5)/20,Math.floor(i/10)/36));
    const still=frame();
    assert(still.every(g=>g.text===glyph.text && g.color===glyph.color));
    let changed=false;
    for(let i=1;i<=30;i++) {
      state.time=i/20;
      const a=frame();
      assert.deepEqual(frame(),a);
      changed ||= JSON.stringify(a)!==JSON.stringify(still);
      for(const g of a) if(g){
        assert(style.glyphs.includes(g.text));
        if(mode==='signal') assert.deepEqual([g.dx,g.dy,g.scale],[0,0,1]);
        if(mode==='glitch') assert(Math.abs(g.dx)<=0.72);
        assert.match(g.color,/^#[a-f0-9]{6}$/i);
        assert(Number.isFinite(g.dx+g.dy+g.scale));
      }
    }
    assert(changed);
  });
}
