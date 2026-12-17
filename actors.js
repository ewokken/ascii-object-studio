"use strict";
// Entity positions are map X/Z, independent of resolution, camera and weather.
const climates=['Clear','Rain','Gale','Upfall'];
function population(map){
  const hero={id:'traveller',x:0,z:homeZ,stride:0,moving:false};
  const rabbits=[[-8,34],[7,33],[14,38]].map(([x,z],i)=>({
    id:'hare-'+i,x,z,dir:1,wait:i*.76,leap:0,speed:0,rng:map.seed+577*i,
    shelter:map.refuges[i],lift:0,dx:1,dz:0
  }));
  return {hero,rabbits};
}
function gust(t){return .67+.24*sin(t*2.35)+.09*sin(t*5.5)}
function advance(map,actors,keys,dt,weather=0,abyss=false,t=0){
  const h=actors.hero;
  const dx=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
  const dz=Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'));
  const speed=dt*7.7/(hypot(dx,dz)||1)*(weather===1?.79:weather===2?1-.36*gust(t):1);
  const x=h.x,z=h.z;
  const tx=x+dx*speed,tz=clamp(z+dz*speed,gateZ,47);
  const validHero=(a,b)=>a-b> -70&&a+b<57&&ground(map,a,b)>=MEADOW;
  if(validHero(tx,tz)){h.x=tx;h.z=tz}
  else if(dx&&validHero(tx,z))h.x=tx;
  else if(dz&&validHero(x,tz))h.z=tz;
  h.moving=h.x!==x||h.z!==z;
  if(h.moving)h.stride+=dt*12;
  for(const a of actors.rabbits){
    const random=()=>((a.rng=(Math.imul(a.rng,1664525)+1013904223)>>>0)/4294967296);
    a.lift+=((weather===3?2.3+sin(t*2+a.x*.3):0)-a.lift)*min(1,dt*4);
    const dist=hypot(a.x-h.x,a.z-h.z);
    const flee=dist<5&&!abyss,stalk=abyss&&dist<14;
    a.wait-=dt;
    if(weather===1||flee||stalk){
      let vx,vz;
      if(weather===1){
        vx=a.shelter[0]-a.x;vz=a.shelter[1]-a.z;
      }else if(stalk){
        vx=h.x-a.x+2.6*cos(t*1.6);vz=h.z-a.z+2.6*sin(t*1.6);
      }else{vx=a.x-h.x;vz=a.z-h.z}
      const mag=hypot(vx,vz);
      a.dx=vx/(mag||1);a.dz=vz/(mag||1);a.speed=mag<.18?0:flee?8:4;a.wait=.12;
    }else if(a.wait<=0){
      const angle=random()*TAU;
      a.dx=cos(angle);a.dz=sin(angle);a.speed=3+random()*2;
      a.wait=.6+random()*1.05;
    }
    const step=a.speed*dt*(weather===2?.52:weather===3?.34:1);
    const nx=a.x+step*a.dx,nz=a.z+step*a.dz;
    const valid=(x,z)=>abs(x)<17&&z>29&&z<42&&ground(map,x,z)===MEADOW;
    if(valid(nx,nz)){a.x=nx;a.z=nz}
    else if(valid(nx,a.z))a.x=nx;
    else if(valid(a.x,nz))a.z=nz;
    else a.wait=0;
    a.dir=a.dx-a.dz>=0?1:-1;
    a.leap+=step*1.56;
    if(a.wait<=.1||!a.speed){
      if(a.speed)a.wait=(weather===2?2:1)*(.5+random()*2);
      a.speed=0;a.leap=0;
    }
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

function inhabitants(pen,actors,t,dark,weather){
  const {glyph,glow,visible}=pen;
  const {hero:h,rabbits}=actors;
  for(const a of [...rabbits,h].sort((a,b)=>a.x+a.z-b.x-b.z)){
    const [x,y,d]=project(a.x,deck+.2,a.z);
    const wind=weather===2?gust(t):.12;
    function mark(ch,u,v,ink,value,k){
      if(visible(u,v,d+(y-v)/(2*V)+1.4))glyph(ch,u,v,ink,value,k);
    }
    if(a===h){
      const size=.79;
      const step=h.moving?sin(h.stride):0;
      const fabric=dark?MAGIC:FLAG;
      glow(x,y-5,6.6,.88,INK);
      for(let j=0;j<cloak.length;j++){
        for(let i=0;i<cloak[j].length;i++){
          const ch=cloak[j][i];if(ch===' ')continue;
          const leg=j>=14;
          const dx=leg?(i<8?-step:step):0;
          const v=leg?12:clamp(9+i*.62+sin(i*2.7+j*.6)*2,6,15);
          mark(ch,x+(i-8+dx)*size,y+(j-15-abs(step)*.42)*size,leg?ICE:fabric,v,size);
        }
      }
      for(let i=0;i<20+wind*13;i++){
        const dy=sin(i*.28-t*(2.8+wind*6))*i*.058+i*(weather===1?.19:.08-wind*.14);
        mark('~%#M='[i%5],x-(4+i)*size,y+(dy-11)*size,fabric,15-i*.17,size);
      }
      for(let i=0;i<13;i++)mark('|',x+(8+.09*i)*size,y-i*size,SOIL,14,size);
      glow(x+9*size,y-13*size,3.8,.85,GOLD);
      mark('*',x+9*size,y-13*size,GOLD,15,size*1.35);
    }else{
      const k=1.3,jump=abs(sin(a.leap)),u=y-1.6*jump-a.lift*V*2;
      glow(x,y-1,3.6,.96,INK);
      const sprite=dark?[' Y Y Y ','\\|@|/ ','{o@o}>','/| |\\ ',' V V  ']:
        jump>.44?['    // ','   (o> ','o(@@/  ',' /  \\  ']:['   \\| ','   (o>','o(@@/ ',' /_L  '];
      if(dark){
        glow(x,u-2,4.7,.58,MAGIC);
        for(let i=0;i<3;i++)for(let j=0;j<5;j++)
          mark('~|:'[i],x+(i-1)*2+sin(t*4+j*.7+i),u+j*.7,MAGIC,14-j,k);
      }
      sprite.forEach((s,j)=>[...s].forEach((ch,i)=>{
        if(ch===' ')return;
        if(a.dir<0)ch=({'/':'\\','\\':'/','>':'<','(':')',L:'J'})[ch]||ch;
        mark(ch,x+(i-3)*k*a.dir,u+(j-sprite.length+1)*k,
          dark?ch==='@'?GOLD:MAGIC:ch==='o'&&i>1?GOLD:ICE,j===3?11:15,k);
      }));
    }
  }
}
