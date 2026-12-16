// Run from the dev checkout with node tests/world.cjs. No dependencies.
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const assert=require('node:assert/strict');
const sources=['landscape.js','actors.js'].map(x=>readFileSync(x,'utf8')).join('\n');
const model=runInNewContext(sources+'\n({geography,ground,population,advance,world,MEADOW,WATER,gateY,foot})');
const {geography,ground,population,advance,world,MEADOW,WATER,gateY,foot}=model;
const up=new Set(['KeyW']),down=new Set(['KeyS']),idle=new Set();
for(let seed=7300;seed<7400;seed++){
  const map=geography(seed),actors=population(map);
  const {hero,rabbits}=actors;
  for(let i=0;i<1200;i++){
    advance(map,actors,i<180?up:i<325?down:idle,1/60);
    assert.ok(ground(map,hero.x,hero.y)>=MEADOW,'hero left path '+seed);
    if(i===179)assert.equal(hero.y,gateY,'gate unreachable '+seed);
    if(i===324)assert.ok(hero.y>=foot-1,'cannot return '+seed);
    for(const a of rabbits)assert.equal(ground(map,a.x,a.y),MEADOW,'rabbit entered water or road '+seed);
  }
  if(seed<7304)for(const dark of [true,false]){
    const scene=world(map,dark);
    assert.deepEqual(scene.cells,world(geography(seed),dark).cells);
    for(const p of scene.cells)if(p){
      assert.match(p.ch,/^[ -~]$/);
      if(p.mode==='wave')assert.equal(ground(map,p.x,p.y),WATER);
      if(p.mode==='grass'||p.mode==='bloom')assert.notEqual(ground(map,p.x,p.y),WATER);
    }
  }
}
console.log('PASS 100 routes, 20 s each, three rabbits per route; 4 layouts × 2 phases verified.');
