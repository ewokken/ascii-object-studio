"use strict";
// Simulation runs without Canvas. Units are cells and seconds. Visual effects
// and switching skies do not move the shoreline or reset the inhabitants.
function ground(map,x,y){
  x=round(x);y=round(y);
  return x<0||x>=W||y<0||y>=H?BLOCK:map.terrain[y*W+x];
}
const walkable=(map,x,y)=>ground(map,x,y)>=MEADOW;
function population(map){
  const hero={id:'traveller',x:map.hero,y:foot,stride:0,moving:false};
  const rabbits=[-1,1,1].map((s,i)=>{
    const x=C+s*[77,65,112][i];
    return {id:'hare-'+i,x,y:max(map.shore[x]+6,129+i*2),dir:-s,
      wait:i*.57,leap:0,speed:0,rng:map.seed+577*i};
  });
  return {hero,rabbits};
}
function advance(map,actors,keys,dt){
  const h=actors.hero;
  const dx=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
  const dy=Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'));
  const speed=dt*15/(hypot(dx,dy)||1);
  const x=h.x,y=h.y;
  let tx=clamp(x+dx*speed/cell,8,W-9),ty=clamp(y+dy*speed,gateY,H-3);
  // Bend with the deck on forward/back input. Lateral input overrides guidance.
  if(!dx&&dy&&y<=foot+1&&ty<=foot+1&&abs(x-map.route[round(y)])<=map.width[round(y)]+.5){
    const center=v=>mix(map.route[floor(v)],map.route[floor(v)+1],v-floor(v));
    const offset=x-center(y);
    tx=center(ty)+offset*exp(-dt*4);
  }
  if(walkable(map,tx,ty)){h.x=tx;h.y=ty}
  else if(dx&&walkable(map,tx,y))h.x=tx;
  else if(dy&&walkable(map,x,ty))h.y=ty;
  h.moving=h.x!==x||h.y!==y;
  if(h.moving)h.stride+=dt*12;
  for(const a of actors.rabbits){
    const danger=hypot((a.x-h.x)*cell,a.y-h.y)<12;
    const random=()=>((a.rng=(Math.imul(a.rng,1664525)+1013904223)>>>0)/4294967296);
    a.wait-=dt;
    if(a.wait<=0||(danger&&a.speed<27)){
      a.dir=danger?(a.x>h.x?1:-1):random()>.5?1:-1;
      a.speed=danger?34:14+random()*11;
      a.wait=.6+random()*1.55;
    }
    if(!a.speed)continue;
    const nx=a.x+a.dir*dt*a.speed;
    const ny=max(map.shore[round(nx)]+5,a.y);
    if(abs(nx-C)>151||ground(map,nx,ny)!==MEADOW||ny>=H-2){
      a.dir*=-1;a.speed=0;a.wait=.45;a.leap=0;continue;
    }
    a.x=nx;a.y=ny;a.leap+=dt*a.speed*.39;
    if(a.wait<.12){a.speed=0;a.wait=1.1+random()*3.2;a.leap=0}
  }
}
const cloak=[
 '       _^_      ',
 '      /###\\     ',
 '     /#@@@#\\    ',
 '     |%@@@%|    ',
 '     /%%%%%\\    ',
 '    /@#M|M##\\   ',
 '   /@@#X|@M#|   ',
 '   |@#/M|#X#|   ',
 '  /@@//M|#M#\\   ',
 '  |@X///|#@M|   ',
 ' /@@/#/M|/#%\\   ',
 '/#//#/M/|#@M|   ',
 '~==##/M/|#%#\\   ',
 '   ^^==/^=^^    ',
 '      |   |     ',
 '     /_   L_    '
];
function inhabitants(paint,actors,t,dark){
  const {glyph,glow,shadow}=paint;
  const {hero:h,rabbits}=actors;
  for(const a of [...rabbits,h].sort((a,b)=>a.y-b.y)){
    const x=a.x,y=a.y;
    if(a===h){
      const size=.68+.5*clamp((y-gateY)/37);
      shadow(x,y-5*size,9*size);
      const step=h.moving?sin(h.stride):0;
      const fabric=dark?'aqua':'scarlet';
      for(let j=0;j<cloak.length;j++){
        for(let i=0;i<cloak[j].length;i++){
          const ch=cloak[j][i];if(ch===' ')continue;
          const leg=j>=14;
          const dx=leg?(i<8?-step:step):0;
          const v=leg?12:clamp(9+i*.62+sin(i*2.7+j*.6)*2,6,15);
          glyph(ch,x+(i-8+dx)*size,y+(j-15-abs(step)*.42)*size,leg?'ice':fabric,v,size);
        }
      }
      for(let i=0;i<31;i++){
        const dy=sin(i*.28-t*2.8)*i*.062+i*.089;
        glyph('~%#M='[i%5],x-(4+i)*size,y+(dy-11)*size,fabric,15-i*.17,size);
        if(i<17)glyph('=',x-(4+i)*size,y+(dy-10)*size,fabric,11,size);
      }
      for(let i=0;i<13;i++)glyph('|',x+(9+.09*i)*size,y-i*size,'wood',14,size);
      glow(x+10*size,y-13*size,4*size,.85,'gold');
      glyph('*',x+10*size,y-13*size,'gold',15,size*1.35);
    }else{
      const k=1.55,jump=abs(sin(a.leap)),u=y-2.6*jump;
      shadow(x,y-2,5.1);
      const sprite=jump>.44?['    // ','   (o> ','o(@@/  ',' /  \\  ']:['   \\| ','   (o>','o(@@/ ',' /_L  '];
      sprite.forEach((s,j)=>[...s].forEach((ch,i)=>{
        if(ch===' ')return;
        if(a.dir<0)ch=({'/':'\\','\\':'/','>':'<','(':')',L:'J'})[ch]||ch;
        glyph(ch,x+(i-3)*k*a.dir,u+(j-3)*k,ch==='o'&&i>1?'gold':'ice',j===3?10:15,k);
      }));
    }
  }
}
