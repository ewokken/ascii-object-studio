// From a dev checkout run node tests/world.cjs. No external dependencies.
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const assert=require('node:assert/strict');
const sources=['landscape.js','actors.js','renderer.js'].map(x=>readFileSync(x,'utf8')).join('\n');
const model=runInNewContext(sources+'\n({geography,ground,population,advance,world,MEADOW,gateZ,homeZ,project,onPlane,banners,W})');
const {geography,ground,population,advance,world,MEADOW,gateZ,homeZ,project,onPlane,banners,W}=model;
const up=new Set(['KeyW']),down=new Set(['KeyS']),idle=new Set();
for(const [x,y,z] of [[5,2,-7],[10,12,34],[-12.5,8,7]]){
  const [u,v,d]=project(x,y,z),[a,b]=onPlane(u,v,y);
  assert.ok(Math.hypot(a-x,b-z)<1e-8);
  const [u1,v1,d1]=project(x+1,y+1,z+1);
  assert.ok(Math.hypot(u-u1,v-v1)<1e-8&&d1>d);
}
for(let seed=7300;seed<7400;seed++){
  const map=geography(seed),actors=population(map);
  const {hero,rabbits}=actors;
  for(let i=0;i<1200;i++){
    const weather=seed%4;
    advance(map,actors,i<390?up:i<780?down:idle,1/60,weather,seed%3===0,i/60);
    assert.ok(ground(map,hero.x,hero.z)>=MEADOW,'hero left path '+seed);
    if(i===389)assert.equal(hero.z,gateZ,'gate unreachable '+seed);
    if(i===779)assert.ok(hero.z>=homeZ-1,'cannot return '+seed);
    for(const a of rabbits)assert.equal(ground(map,a.x,a.z),MEADOW,'hare left meadow '+seed);
  }
  if(seed%4===1)assert.ok(rabbits.every(a=>Math.hypot(a.shelter[0]-a.x,a.shelter[1]-a.z)<.25));
  if(seed%4===3)assert.ok(rabbits.every(a=>a.lift>1));
  if(seed<7304)for(const dark of [true,false]){
    const scene=world(map,dark);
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
console.log('PASS 100 routes, 20 s each. Projection, depth, shelter, lift, deterministic worlds and flags verified.');
