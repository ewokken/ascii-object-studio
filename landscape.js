"use strict";
const W=504,H=156,C=W/2,cell=.64,TAU=Math.PI*2;
const {floor,round,abs,min,max,cos,sin,exp,pow,sqrt,hypot}=Math;
const clamp=(a,b=0,c=1)=>max(b,min(c,a));
const mix=(a,b,u)=>a+(b-a)*u;
function randomStream(n){
  return (a=0,b=1)=>{
    n=(Math.imul(n,1664525)+1013904223)>>>0;
    return mix(a,b,n/4294967296);
  };
}
function layer(w,h){
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  return c.getContext('2d',{willReadFrequently:true});
}
const districts=['CITADEL','TWIN SPIRES','VIADUCT','SKY REEF'];
const code='10=~+%#[]/<>?{}*';
const indexOfSeed=seed=>(seed+1)%4;
const BLOCK=0,WATER=1,MEADOW=2,TRAIL=3,BRIDGE=4;
const gateZ=6,homeZ=35,deck=2;
// Same orthogonal basis as House_01. X and Z span the floor, Y is up.
// One common scale and a correction for the non-square character cell.
const U=3.25,V=U*cell/sqrt(3),origin=85;
function project(x,y,z){
  return [C+(x-z)*U,origin+(x+z-2*y)*V,x+y+z];
}
function onPlane(u,v,y){
  const a=(u-C)/U,b=(v-origin)/V+2*y;
  return [(a+b)/2,(b-a)/2];
}
function geography(seed){
  const type=indexOfSeed(seed),rng=randomStream(seed*637);
  const shore=26+round(rng(-2,2)),phase=rng(0,6);
  const land=new Uint8Array(161*161);
  const features=[],refuges=[];
  function area(x,z){
    if(abs(x)<16&&z>=-24&&z<gateZ)return BLOCK;
    const bank=shore+round(sin(x*.35+phase)*1.45+sin(.112*x)*2);
    if(z>=bank&&z<52+sin(.4*x)*3&&x>=-38&&x<28){
      return abs(x-max(0,z-homeZ)*.65)<3?TRAIL:MEADOW;
    }
    if(abs(x)<=2&&z>=gateZ&&z<=bank)return BRIDGE;
    return WATER;
  }
  for(let z=-80;z<=80;z++)for(let x=-80;x<=80;x++)land[(z+80)*161+x+80]=area(x,z);
  function grove(x,z,h){
    features.push({kind:'pine',x,z,h});
    if(area(x,z)===MEADOW)land[(z+80)*161+x+80]=BLOCK;
  }
  for(let i=0;i<130;i++){
    const x=round(rng(-37,27)),z=round(rng(22,51));
    if(area(x,z)===MEADOW&&(abs(x)>17||z>43||z<28&&abs(x)>7))grove(x,z,rng(2,7));
  }
  for(const [x,z] of [[-13,33],[14,34],[10,41]]){
    grove(x,z,5);refuges.push([x+(x<0?2:-2),z]);
  }
  return {seed,type,shore,phase,land,features,refuges};
}
function ground(map,x,z){
  x=round(x);z=round(z);
  return abs(x)>80||abs(z)>80?BLOCK:map.land[(z+80)*161+x+80];
}
// A projected cell keeps the nearest surface along the camera ray.
// Packed style = 8-bit glyph plus a 4-bit intensity and a palette index.
const style=(ch,v,ink)=>ch.charCodeAt(0)|(clamp(round(v),1,15)<<8)|(ink<<12);
const STONE=0,ROOF=1,ICE=2,GOLD=3,LEAF=4,LAKE=5,FLAG=6,SOIL=7,
      MAGIC=8,FOAM=9,SKY=10,BARK=11,INK=12,RUNE=13;
function world(map,dark){
  const {seed,type}=map,r=randomStream(seed),pick=s=>s[floor(r()*s.length)];
  const cells=new Uint16Array(W*H),depth=new Float32Array(W*H).fill(-999);
  const wet=new Uint8Array(W*H),mirror=new Uint16Array(W*H);
  const flags=[],lights=[],stems=[],spray=[],embers=[],spires=[];
  const voidEye=project(1,15,-9);
  const put=(u,v,d,ch,l,m)=>{
    u=round(u);v=round(v);
    if(u<0||u>=W||v<0||v>=H)return;
    const i=u+v*W;
    if(d<depth[i]-.0001)return;
    depth[i]=d;cells[i]=ch===' '?0:style(ch,l,m);wet[i]=0;
  };
  function light(x,y,z,size,strength,ink=GOLD){
    const [u,v,d]=project(x,y,z);lights.push({u,v,d,size,strength,ink});
  }
  // Rasterise planar faces in local face coordinates; interpolate true depth
  // before choosing a glyph. Reproject submerged mirror geometry into the lake.
  function face(A,B,D,material,triangle=false,reflect=true){
    for(let pass=0;pass<=(reflect?1:0);pass++){
      const vertex=p=>project(p[0],pass?-p[1]:p[1],p[2]);
      const [x,y,d]=vertex(A),b=vertex(B),c=vertex(D);
      const bx=b[0]-x,by=b[1]-y,cx=c[0]-x,cy=c[1]-y;
      const det=bx*cy-cx*by;
      if(abs(det)<1e-5)continue;
      const x0=max(0,Math.ceil(x+min(0,bx)+min(0,cx))),x1=min(W-1,floor(x+max(0,bx)+max(0,cx)));
      const y0=max(0,Math.ceil(y+min(0,by)+min(0,cy))),y1=min(H-1,floor(y+max(0,by)+max(0,cy)));
      for(let v=y0;v<=y1;v++)for(let u=x0;u<=x1;u++){
        const a=((u-x)*cy-(v-y)*cx)/det,k=((v-y)*bx-(u-x)*by)/det;
        if(a<0||k<0||a>1||k>1||(triangle&&a+k>1))continue;
        const i=v*W+u;
        const z=d+(b[2]-d)*a+(c[2]-d)*k;
        if(pass){
          if(wet[i]&&z>mirrorDepth[i]){
            mirrorDepth[i]=z;mirror[i]=material(a,k,u,v);
          }
        }else if(z>=depth[i]-.0001){
          depth[i]=z;cells[i]=material(a,k,u,v);wet[i]=0;
        }
      }
    }
  }
  const mirrorDepth=new Float32Array(W*H).fill(-999);
  const angle=map.phase;
  const moonX=type===1?371:105,moonY=31;
  for(let v=0;v<H;v++)for(let u=0;u<W;u++){
    const i=u+v*W,[x,z]=onPlane(u,v,0);
    const edge=45+5*cos(u*.021+angle)+2*sin(u*.057+angle);
    const md=hypot((u-moonX)*cell,v-moonY);
    if(v<edge||md<=15){
      const haze=exp(-abs(md-16)/8);
      if(md<=15){
        const lit=md>13.7||!dark;
        cells[i]=style(lit?pick('@#W80%*'):pick(' .:'),lit?12+2*sin(.16*u+.71*v)+r(-1,2):3,lit?ICE:SKY);
      }else if(abs(md-18)<.34||r()<.042)cells[i]=style(pick('..:+*'),r(6,15),ICE);
      else if(r()<.38)cells[i]=style(pick('..-:~'),r(1,4)+haze*7,SKY);
    }else{
      wet[i]=1;depth[i]=x+z;
      const moon=abs(u-moonX)<r(3,27)&&r()<.54;
      cells[i]=style(pick('-.~_=-'),moon?r(7,14):r(4,10)+sin(u*.082+v*.54),moon?ICE:LAKE);
    }
    const [gx,gz]=onPlane(u,v,deck);
    const tile=ground(map,gx,gz);
    if(gz<18||tile===WATER||tile===BRIDGE)continue;
    const glint=ground(map,gx,gz-1)===WATER;
    const m=tile===TRAIL?SOIL:LEAF;
    const l=glint?14:r(6,13)+sin(gx*.4+gz*.25)*2;
    const ch=glint?'=':m===SOIL?pick('+:=-_.'):pick('/\\i|v;.w');
    put(u,v,gx+gz+deck,ch,l,m);
    if(m===LEAF&&r()<.048)stems.push({u,v,d:gx+gz+deck,l,flower:r()<.27});
  }
  function block(x,z,base,w,b,h,kind){
    const l=x-w/2,q=x+w/2,j=z-b/2,f=z+b/2,top=base+h;
    for(let side=0;side<2;side++){
      const length=side?b:w;
      const detail=(a,k,u,v)=>{
        const col=floor(a*length*3.2),row=floor((1-k)*h*2.35);
        const tone=(side?6.6:12.3)+r(-1.6,1.6)-1.5*(1-k);
        if(kind==='rock')return style(pick('|!:/\\#.%'),tone*.73+sin(col*.37)*2,SOIL);
        if(kind==='wood')return style(row%3===0?'=':pick('|#:'),tone,SOIL);
        if(kind==='gate'&&!side&&abs(a-.5)<.225&&k<.83-abs(a-.5)*1.3)
          return style(pick('MH%@'),15,GOLD);
        if(a<.055||a>.945)return style('|',side?9:15,STONE);
        if(row%8===0||row===1)return style(row?'=':'_',tone+3,STONE);
        if(kind!=='rampart'&&col%6<2&&row%8>1&&row%8<7){
          const bright=(floor(col/6)+floor(row/8)*3+round(x+z))%5!==0;
          return style(row%8===2?'^':row%8===6?'U':'#',bright?15:3,bright?GOLD:STONE);
        }
        if(kind==='house'&&(col%7===1||row%5===1))return style('#',13,BARK);
        return style(row%2?pick(':+%#'):pick('_=-:'),tone,STONE);
      };
      face(side?[q,base,f]:[l,base,f],side?[q,base,j]:[q,base,f],side?[q,top,f]:[l,top,f],detail);
    }
    face([l,top,j],[q,top,j],[l,top,f],(a,k)=>style(pick(kind==='wood'?'_-|=':'%#+:-'),r(10,15),kind==='wood'?SOIL:STONE),false,false);
  }
  function roof(x,z,y,w,b,h,gable){
    const l=x-w/2,q=x+w/2,j=z-b/2,f=z+b/2;
    const tile=side=>(a,k,u,v)=>style(k<.07?'=':a<.05||a+k>.96?(side?'\\':'/'):pick(side?'/\\:x':'+xX/#'),(side?6:13.6)+r(-2,2)+((floor(k*h*2)%4===0)?2:0),ROOF);
    if(gable){
      face([l,y,f],[q,y,f],[x,y+h,f],(a,k)=>style(a<.1||a+k>.9?'#':pick('+=|%'),12,BARK),true);
      face([q,y,f],[q,y,j],[x,y+h,f],(a,k)=>style(k<.04||k>.95?'=':pick('/#xX:'),r(7,13),ROOF));
    }else{
      face([l,y,f],[q,y,f],[x,y+h,z],tile(false),true);
      face([q,y,f],[q,y,j],[x,y+h,z],tile(true),true);
    }
  }
  function pine(x,z,base,h){
    const [u,v,d]=project(x,base,z);
    const rows=round(h*2.4);
    for(let i=0;i<rows;i++){
      const w=floor(i*.39*(.59+.42*((i%5)/4)));
      for(let j=-w;j<=w;j++){
        const rim=abs(j)===w;
        put(u+j,v-rows+i,d+(rows-i)/2.4+.25,j===0?'|':rim?(j<0?'/':'\\'):pick('v/:i\\'),rim&&j<0?12:r(3,8),LEAF);
      }
    }
    put(u,v,d+.1,'|',9,BARK);
  }
  function tower(x,z,base,w,h,top,flag=false){
    if(dark&&top>4){
      const gap=r(1.7,3.8);
      block(x,z,base,w,w,h*.46,'tower');
      base+=h*.46+gap;h*=.47;
      x+=r(-1.3,1.3);
      spires.push(project(x,base,z));
    }
    block(x,z,base,w,w,h,'tower');
    block(x,z,base+h-.65,w+.64,w+.64,.7,'rampart');
    roof(x,z,base+h+.05,w+1,w+1,top,false);
    const peak=base+h+top+.05;
    if(flag){
      const [u,v,d]=project(x,peak,z);
      const n=min(8,max(4,round(v)-4));
      for(let k=0;k<=n;k++)put(u,v-k,d+k/(2*V)+.25,'|',15,ICE);
      flags.push({u:round(u),v:round(v)-n,d:d+n/(2*V)+.25});
    }
    light(x,base+h*.7,z+w/2,5,.25);
  }
  function cottage(x,z,h){
    block(x,z,h,5,4,3.3,'house');
    roof(x,z,h+3.3,5.7,4.7,3.1,true);
    block(x+1.35,z-.85,h+4.3,.77,.8,1.95,'rampart');
    light(x-1,h+1.5,z+2,3,.46);
  }
  // Outer settlements, stepped masonry and a traversable raised causeway.
  for(const [x,z] of [[-32,-5],[30,-13],[30,12]]){
    const base=type===3?r(4,7):r(1,2.4);
    if(dark){
      // Fragments hover independently. Their undersides trail lost characters.
      for(let j=0;j<6;j++){
        const a=x+r(-7,7),b=z+r(-6,6),alt=r(2,7);
        block(a,b,alt,3.8,3.8,1.4,'rock');
        block(a,b,alt+1.4,1.6,1.6,r(1,7),'tower');
        spires.push(project(a,alt,b));
      }
      continue;
    }
    block(x,z,-.2,13,12,base+.2,'rock');
    if(type===3)spires.push(project(x,base,z));
    cottage(x-2,z+1,base);cottage(x+3,z-3,base);
    for(let i=0;i<5;i++)pine(x+r(-6,6),z+r(-5,5),base,r(3,8));
    if(type===2&&x>0)tower(x+4,z+3,base,3.8,6,5,true);
  }
  for(const p of map.features)pine(p.x,p.z,deck,p.h);
  if(type===2){
    for(let i=-49;i<=45;i+=7){
      block(i,-17,0,2,3,7,'rampart');
      block(i,-17,7,7,3,1.4,'rampart');
      if(i%2)tower(i,-17,8.4,3.4,4,4);
    }
  }
  block(0,-9,0,31,30,2,'rock');
  block(0,-9,2,30,29,.45,'rampart');
  for(const s of [-1,1]){
    block(s*14,-9,2.45,1.3,28,2.8,'rampart');
    block(s*9,4.7,2.45,11,1.35,2.8,'rampart');
    for(let j=0;j<5;j++)block(s*(5+2*j),4.7,5.25,1,1.35,.8,'rampart');
    for(let j=0;j<12;j++)block(s*14,3-j*2.15,5.25,1.3,1,.75,'rampart');
    tower(s*13.4,4,2.45,4.2,r(5.2,7.3),4.6,true);
    tower(s*13,-20,2.45,4.5,6.8,5.2);
    cottage(s*8.2,.3,2.45);
    if(type!==1)cottage(s*9,-13,2.45);
  }
  if(!dark){
    if(type===0){
      block(0,-9,2.45,14,13,6,'tower');
      tower(0,-12,8.45,7.2,7.3,6.7,true);
      for(const s of [-1,1])tower(s*6.7,-6,2.45,5.3,r(9,12),6);
      tower(0,-3.3,2.45,6.1,7.4,5.6);
    }else if(type===1){
      for(const s of [-1,1])tower(s*8,-11,2.45,7.5,10.6,5.6,true);
      block(0,-11,10,10,3,2.7,'tower');
      block(0,-3,2.45,7,5,4,'gate');
    }else if(type===2){
      tower(-6,-9,2.45,8.4,10,6.5,true);
      for(let j=0;j<3;j++)tower(5,-4-j*6,2.45,4.5,6+j*2.5,4);
    }else{
      for(const s of [-1,1]){
        block(s*7,-10,7,8,8,1.8,'rock');
        spires.push(project(s*7,7,-10));
        tower(s*7,-10,8.8,5,6,6,true);
      }
      tower(0,-3,2.45,5,4.7,4.3);
    }
  }else{
    // Fractured pylons surround the breach. The organism occupies the keep.
    for(const s of [-1,1]){
      tower(s*10,-8,2.45,4.4,8,4.8,true);
      for(let i=0;i<4;i++){
        const x=s*(4+i*2.4),z=-5+i;
        block(x,z,2.45,1.7,1.7,r(3,7),'rock');
      }
    }
  }
  block(0,4.2,2,7.5,3.6,5.7,'gate');
  roof(0,4.2,7.7,8.3,4.4,3.6,true);
  light(0,4.1,6.2,7,.82);
  block(0,17,1.27,5,22,.73,'wood');
  for(let z=7;z<=27;z+=4)for(const s of [-1,1]){
    const x=s*2.35;
    block(x,z,0,.52,.52,3.45,'wood');
    light(x,3.6,z,3.4,.63);
    put(...project(x,3.6,z),'*',15,GOLD);
  }
  // Fragment the inverted surface normals into horizontal glints.
  for(let i=0;i<wet.length;i++){
    if(!wet[i])continue;
    const u=i%W,v=floor(i/W);
    const ref=mirror[i+round(1.7*sin(v*1.72)+r(-1,1))];
    if(ref){
      const ink=ref>>12;
      cells[i]=style(pick('_~-=+'),((ref>>8)&15)*.85+r(-2,2),ink===GOLD?GOLD:LAKE);
    }
    if(r()<.027)spray.push([u,v,ref>>12===GOLD?GOLD:FOAM]);
  }
  for(let i=0;i<53;i++)embers.push([r(32,W-32),r(40,134),r(0,TAU)]);
  return {seed,type,dark,cells,wet,depth,flags,lights,stems,spray,embers,spires,voidEye,focus:round(voidEye[0])};
}
