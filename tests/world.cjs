// From a dev checkout run node tests/world.cjs. No external dependencies.
const {join}=require('node:path');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const assert=require('node:assert/strict');
const sources=['landscape.js','actors.js','renderer.js'].map(x=>readFileSync(join(__dirname,'..','src','world',x),'utf8')).join('\n');
const model=runInNewContext(sources+'\n({geography,ground,population,advance,world,MEADOW,deck,gust,windPhase,homeZ,project,onPlane,banners,W})');
const {geography,ground,population,advance,world,MEADOW,deck,gust,windPhase,homeZ,project,onPlane,banners,W}=model;
for(let t=0;t<7200;t+=.37){
  const vel=(windPhase(t+.001)-windPhase(t))/.001;
  assert.ok(vel>.33&&vel<=1&&Math.abs(vel-gust(t))<.001);
}
for(const dark of [false,true]){
  const m=geography(7864),a=population(m);
  const [u,v]=project(-5,deck+.2,34);
  for(let i=0;i<20;i++)advance(m,a,{u,v:v-2,pull:1},1/60,0,dark,i/60);
  assert.ok(dark?a.rabbits[0].x>-8:a.rabbits[0].x< -8);
  assert.ok(a.gaze.x< -1&&a.gaze.y>1&&a.gaze.focus>.8);
  for(let i=0;i<60;i++)advance(m,a,{u:476,v:3,pull:0},1/60,0,dark,i/60);
  assert.ok(a.gaze.x>1&&a.gaze.y<0&&a.gaze.focus<.01);
}
for(const [x,y,z] of [[5,2,-7],[10,12,34],[-12.5,8,7]]){
  const [u,v,d]=project(x,y,z),[a,b]=onPlane(u,v,y);
  assert.ok(Math.hypot(a-x,b-z)<1e-8);
  const [u1,v1,d1]=project(x+1,y+1,z+1);
  assert.ok(Math.hypot(u-u1,v-v1)<1e-8&&d1>d);
}
// BUILD-001A. Each cottage emits one chimney, even behind another building.
// Move just the record on a copy to catch a second, hard-coded draw or an unused id.
const west={id:'cottage-west',type:'cottage',x:-8.2,z:.3,baseY:2.45};
const chimney=({x,z,baseY})=>project(x+1.35,baseY+6.25,z-.85);
const originalChimney=chimney(west);
for(const seed of [7319,7320,7321,7322]){
  const map=geography(seed),copy=structuredClone(map);
  assert.deepEqual(copy.buildings[west.id],west);
  assert.equal(Object.values(copy.buildings).filter(b=>b.id===west.id).length,1);
  assert.deepEqual(map.buildings,geography(seed).buildings);
  const moved=copy.buildings[west.id];
  Object.assign(moved,{x:-7,z:-1,baseY:3});
  for(const dark of [false,true]){
    const before=world(map,dark).chimneys;
    const after=world(copy,dark).chimneys;
    const matches=before.filter(p=>p.every((v,i)=>v===originalChimney[i]));
    assert.equal(matches.length,1,`west cottage count on ${seed}, dark=${dark}`);
    const expected=before.slice();
    expected[before.indexOf(matches[0])]=chimney(moved);
    assert.deepEqual(after,expected,`cottage order on ${seed}, dark=${dark}`);
  }
}
console.log('PASS BUILD-001A: one map-local cottage, repeat generation, clone and both phases on 7319–7322.');
for(const seed of [7864,6329,...Array.from({length:100},(_,i)=>7300+i)]){
  const map=geography(seed),actors=population(map);
  const {hero,rabbits}=actors;
  for(let i=0;i<1200;i++){
    const weather=seed%4;
    advance(map,actors,null,1/60,weather,seed%3===0,i/60);
    assert.ok(ground(map,hero.x,hero.z)>=MEADOW,'hero left path '+seed);
    assert.equal(hero.z,homeZ);
    assert.equal(hero.x,0);
    for(const a of rabbits)assert.equal(ground(map,a.x,a.z),MEADOW,'hare left meadow '+seed);
  }
  if(seed%4===1)assert.ok(rabbits.every(a=>Math.hypot(a.shelter[0]-a.x,a.shelter[1]-a.z)<.25));
  if(seed%4===3)assert.ok(rabbits.every(a=>a.lift>1));
  if(seed<7304||seed===7864)for(const dark of [true,false]){
    const scene=world(map,dark);
    assert.ok(scene.depth.every(n=>n> -999&&Number.isFinite(n)));
    assert.ok(scene.wells.length===3&&scene.wells.every(([u,v])=>scene.wet[u+v*W]));
    assert.ok(scene.crowns.length>0&&map.heights.some(Boolean));
    assert.deepEqual(scene.cells,world(geography(seed),dark).cells);
    for(const p of scene.cells)if(p)assert.match(String.fromCharCode(p&255),/^[ -~]$/);
    for(const flag of scene.flags){
      assert.ok(flag.v>=1);
      const subset={dark,flags:[flag]};
      const visible=(u,v,d)=>scene.depth[Math.round(v)*W+Math.round(u)]<=d+.01;
      for(let j=0;j<20;j++){
        let attached=false;
        banners({visible,cloth:(ch,u,v)=>{if(u===flag.u-1&&v===flag.v)attached=true}},subset,j*.17,j%4);
        assert.ok(attached,'detached flag at '+JSON.stringify(flag));
      }
      banners({visible:()=>false,cloth:()=>assert.fail('depth ignored')},subset,0,0);
    }
  }
}
console.log('PASS 102 maps, 20 s each. Pointer, wind, fixed hero. Projection, depth, shelter, lift, deterministic worlds and flags verified.');
