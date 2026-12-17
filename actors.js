"use strict";
// Entity positions are map X/Z, independent of resolution, camera and weather.
const climates=['Clear','Rain','Gale','Upfall'];
function population(map){
  const hero={id:'traveller',x:0,z:homeZ};
  const rabbits=[[-8,34],[7,33],[14,38]].map(([x,z],i)=>({
    id:'hare-'+i,x,z,dir:1,wait:i*.76,leap:0,speed:0,rng:map.seed+577*i,
    shelter:map.refuges[i],lift:0,dx:1,dz:0
  }));
  return {hero,rabbits,gaze:{x:0,y:0,focus:0},lantern:0};
}
// One prevailing wind. Integrate its velocity so the direction of travel
// stays constant even after hours of running the simulation.
function gust(t){return .67+.22*sin(t*.73)+.11*sin(t*1.17)}
function windPhase(t){return .67*t-.22/.73*cos(.73*t)-.11/1.17*cos(1.17*t)}
function advance(map,actors,pointer,dt,weather=0,abyss=false,t=0){
  const {hero:h,gaze}=actors;
  const [u,v]=project(1,15,-9);
  const x=pointer?(pointer.u-u)*cell:2*sin(t*.8),y=pointer?pointer.v-v:cos(t*.41);
  const scale=1/hypot(17,x,y),ease=1-exp(-dt*6);
  gaze.x+=ease*(x*scale*12-gaze.x);
  gaze.y+=ease*(y*scale*4.8-gaze.y);
  gaze.focus+=ease*((pointer?.pull||0)-gaze.focus);
  const [hx,hy]=project(h.x,deck+.2,h.z);
  const near=pointer?clamp(1-hypot((hx+7-pointer.u)*cell,hy-10-pointer.v)/22):0;
  actors.lantern+=ease*(near-actors.lantern);
  for(const a of actors.rabbits){
    const random=()=>((a.rng=(Math.imul(a.rng,1664525)+1013904223)>>>0)/4294967296);
    a.lift+=((weather===3?2.3+sin(t*2+a.x*.3):0)-a.lift)*min(1,dt*4);
    const [mx,mz]=pointer?onPlane(pointer.u,pointer.v+2,deck+.2+a.lift):[0,0];
    const dist=pointer?hypot(a.x-mx,a.z-mz):Infinity;
    const flee=dist<6&&!abyss,stalk=abyss&&dist<16;
    a.wait-=dt;
    if(weather===1||flee||stalk){
      let vx,vz;
      if(flee){
        vx=a.x-mx;vz=a.z-mz;
        if(dist<.2)vx=a.dir;
      }else if(stalk){
        const angle=t*1.35+Number(a.id.slice(-1))*TAU/3;
        vx=mx-a.x+2.6*cos(angle);vz=mz-a.z+2.6*sin(angle);
      }else{
        vx=a.shelter[0]-a.x;vz=a.shelter[1]-a.z;
      }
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

      const fabric=dark?MAGIC:FLAG;
      glow(x,y-5,6.6,.88,INK);
      for(let j=0;j<cloak.length;j++){
        for(let i=0;i<cloak[j].length;i++){
          const ch=cloak[j][i];if(ch===' ')continue;
          const leg=j>=14;
          const v=leg?12:clamp(9+i*.62+sin(i*2.7+j*.6)*2,6,15);
          mark(ch,x+(i-8)*size,y+(j-15)*size,leg?ICE:fabric,v,size);
        }
      }
      for(let i=0;i<20+wind*13;i++){
        const dy=sin(i*.28-(weather===2?windPhase(t)*4.7:t*2.7))*i*.058+i*(weather===1?.19:.08-wind*.14);
        mark('~%#M='[i%5],x-(4+i)*size,y+(dy-11)*size,fabric,15-i*.17,size);
      }
      for(let i=0;i<13;i++)mark('|',x+(8+.09*i)*size,y-i*size,SOIL,14,size);
      glow(x+9*size,y-13*size,3.8+actors.lantern*6,.85,GOLD);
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
