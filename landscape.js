"use strict";
// World units are glyph cells. Cells store visible surfaces, terrain stores gameplay.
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
const BLOCK=0, WATER=1, MEADOW=2, TRAIL=3, BRIDGE=4;
const lake=93,gateY=89,foot=126;
function geography(seed){
  const type=indexOfSeed(seed),r=randomStream(seed*8147);
  const sign=seed===7319?1:r()<.5?-1:1;
  const focus=C+round(([11,0,-29,22][type]+r(-5,5))*sign);
  const hero=C-34*sign;
  const phase=r(0,6),bend=r(18,30);
  const moonX=focus+round(sign*[-21,0,66,-61][type]+r(-6,6));
  const moonY=[42,44,35,37][type],radius=[31,33,23,26][type];
  const shore=[],route=[],width=[],terrain=new Uint8Array(W*H);
  for(let x=0;x<W;x++){
    const u=x-C;
    shore[x]=round(125-min(24,pow(abs(u)/14,1.14))+sin(u*.039+phase)*2.1+sin(u*.109+phase)*.7);
  }
  for(let y=gateY;y<H;y++){
    const k=clamp((y-gateY)/(foot-gateY));
    route[y]=round(mix(focus,hero,k)-sign*bend*sin(k*Math.PI)+sign*max(0,y-foot)*.93);
    width[y]=round(3+8*k**2+max(0,y-foot)*.72);
    for(let x=0;x<W;x++){
      const road=abs(x-route[y])<=width[y];
      terrain[y*W+x]=y>=shore[x]?(road?TRAIL:MEADOW):road?BRIDGE:y>=lake?WATER:BLOCK;
    }
  }
  return {seed,type,sign,focus,hero,moonX,moonY,radius,shore,route,width,terrain};
}
function world(map,red){
  const {seed,type,sign,focus,hero,moonX,moonY,radius,shore,route,width,terrain}=map;
  let r=randomStream(seed);
  const int=(a,b)=>floor(r(a,b+1)),pick=str=>str[floor(r()*str.length)];
  const cells=new Array(W*H).fill(null),glows=[];
  function put(x,y,ch,v,ink='stone',mode=''){
    x=round(x);y=round(y);
    if(x<0||x>=W||y<0||y>=H)return;
    const i=y*W+x;
    cells[i]=(!ch||ch===' ')?null:{x,y,ch,v:clamp(round(v),1,15),ink,mode,
      a:((i*2654435761+seed*9781)>>>0)/4294967296*TAU};
  }
  function light(x,y,size,strength,ink='gold'){glows.push({x,y,size,strength,ink})}
  // Moonlit air: changing glyph density in bands, atmospheric perspective.
  for(let y=0;y<lake;y++)for(let x=0;x<W;x++){
    const d=hypot((x-moonX)*cell,y-moonY);
    const streak=sin(.043*x+y*.24)+.75*sin(x*.016-y*.61)+.4*sin(y*1.1+x*.025);
    const back=exp(-max(0,d-radius)/23);
    let v=back*8+streak*1.6+y*.04+r(-1,1);
    if(r()<.022&&d>radius){
      put(x,y,pick('.......:.*+'),int(8,15),'ice','star');
    }else if(v>1.3){
      put(x,y,pick(v>7?'.:~-=+':v>4?'..:-~ ':'.  .- '),v,'air');
    }
    const a=Math.atan2(y-moonY,(x-moonX)*cell);
    if(abs(d-radius-4)<.33&&sin(7*a)>.23)put(x,y,r()<.1?'+':'.',11,'ice');
    if(d>radius)continue;
    const n=sin(x*.14+y*.29)+sin(y*.42-x*.09)+sin(x*.37+y*.17)+r(-1,1);
    const edge=d>radius-1.25;
    if(red){
      put(x,y,edge?pick('#@+*'):pick('   :.'),edge?15:3,edge?'gold':'violet');
    }else{
      const k=clamp(12.8+n-(x-moonX)*.037,7,15);
      put(x,y,edge?'@':pick(k>13?'@#%MW':k>11?'80O@&%':'=:o+*%'),edge?15:k,'ice');
    }
  }
  function pine(x,y,h,v,snow=false){
    for(let j=0;j<h;j++){
      const w=floor(j*.29*(.7+.3*((j%5)/4)));
      for(let u=-w;u<=w;u++){
        const rim=abs(u)===w,lit=(moonX-x)*u>0;
        const s=u===0?'|':rim?(u<0?'/':'\\'):pick('/\\v:;i ');
        put(x+u,y-h+j,s,v+(lit&&rim?(snow?5:3):0)+r(-1,1)-j/h*1.6,snow?'pine':'rock');
      }
    }
    put(x,y,'|',v,'rock');put(x,y-h,'^',v+3,'air');
  }
  for(let band=0;band<3;band++){
    const phase=r(0,10),period=r(18,41);
    for(let x=0;x<W;x++){
      const amp=clamp((abs(x-C)-30)/166);
      const ridge=abs(sin(x/period+phase))*23+sin(x*.17+phase)*4+sin(x*.51);
      const y0=round(76+band*14-amp*(29+ridge+type*2)+r(-.8,.8));
      const lit=sin(x/period*2+phase*2)*(x<moonX?1:-1);
      for(let y=y0;y<lake;y++){
        const v=clamp(10-band*2.7+lit*2.7-(y-y0)*.17+r(-1,1),2,14);
        const ch=y===y0?pick('^/\\'):pick(lit>.2?'/%:|#;+=./':' .:/\\;  ');
        put(x,y,ch,v,band===0?'mist':band===1?'air':'rock');
      }
      if(band&&amp>.28&&r()<.19)pine(x,y0+2,int(5,14),7-band*1.5);
    }
  }
  function rock(x,y,w,h){
    for(let u=-w;u<=w;u++){
      const b=1-abs(u/w);
      const base=round(y+3*b),length=round(h*(.16+.78*b)*r(.74,1.14));
      const v=int(3,8)+sin(u*.6)*2;
      for(let j=0;j<=length;j++){
        put(x+u,base+j,j===0?pick('=+#_'):pick('!|:l71/\\.: '),v+r(-1,1)-j*.22,'rock');
      }
      if((red||type===3)&&r()<.45){
        const tail=int(3,18);
        for(let j=1;j<tail;j++)if(r()<.65)put(x+u,base+length+j,'1',9-j*.42,'aqua','fall');
      }
    }
  }
  // Polygonal towers. Facets are shaded independently, with masonry courses,
  // staggered mortar, recessed windows, eaves, edge light and tiled spires.
  function tower(x,y,w,h,roof,flag=false,depth=1){
    const tip=y-h,corner=round(w*.31),bend=round(w*.27),dir=x>moonX?-1:1;
    const pitch=w>=8?5:3,storey=w>=8?9:7;
    for(let u=-w;u<=w;u++){
      const dep=round(bend*abs(u-corner)/(w+corner));
      const face=u<corner?-1:1,edge=abs(u)===w||u===corner;
      const base=(face===dir?12.8:5.8)+sin(u/w*3)*dir*.9;
      for(let j=0;j<h;j++){
        const row=j%storey,mortar=(u+w+floor(j/2)%2*2)%5;
        let v=base+r(-1.3,1.3)-j/h*2.1,ink='stone',mode='';
        let ch=j%2===0?pick('=-_+'):mortar===0?'|':pick(':#%+;');
        if(edge){ch='|';v=(u*dir>0?14:7)}
        else if(row===0||row===storey-1){ch=row?'_':'=';v+=row?-2:2}
        else if(abs(u-corner)>1&&abs(u)<w){
          const k=(u+w-2)%pitch;
          if(k===0&&row>=2&&row<=storey-3){
            const lit=(x*3+u+floor(j/storey)*11)%7!==0;
            ch=row===2?'^':row===storey-3?'U':'#';
            v=lit?int(14,15):2;
            if(lit){ink='gold';mode='lamp'}
          }else if(k===1||k===pitch-1){v-=2;ch=row===2?(k===1?'\\':'/'):'|'}
        }
        put(x+u,tip+j-dep,ch,v*depth,ink,mode);
      }
      const top=tip-roof+round((roof-bend-1)*abs(u)/w);
      for(let b=tip-dep-1;b>=top;b--){
        const border=b===top,lit=u*dir>0,band=(tip-b-dep)%6===1;
        const ch=border?(u<0?'/':'\\'):band?'=':pick(lit?'/X#x%':'..:^/\\');
        put(x+u,b,ch,(border?14:band?9:lit?int(8,12):int(2,5))*depth,'roof');
      }
      put(x+u,tip-dep-1,'=',12*depth,'stone');
    }
    if(flag){
      for(let j=1;j<=6;j++)put(x,tip-roof-j,'|',14);
      for(let j=1;j<=10;j++)for(let k=0;k<2;k++)
        put(x-j,tip-roof-6+k,pick('#%M='),int(11,15),'scarlet','flag');
    }else put(x,tip-roof-1,'+',14);
  }
  function aqueduct(a,b,y,h,pitch){
    for(let x=a;x<=b;x++){
      const u=((x-a)%pitch)/pitch;
      const arch=round(h*.75*sin(Math.PI*u)**.52);
      for(let j=0;j<h-arch;j++){
        put(x,y+j,j===0?'=':j===h-arch-1?(u<.5?'/':'\\'):pick('|.#+:'),j===0?11:int(4,8),'stone');
      }
      if((x-a)%pitch===0){
        put(x,y-1,'|',10);put(x,y-2,'*',15,'gold','lamp');
      }
    }
  }
  r=randomStream(seed*91);
  // A solid foot for the keep, with a tier of smaller silhouettes.
  if(type!==3){
    for(let x=focus-76;x<=focus+76;x++){
      const u=abs(x-focus);
      const top=floor(76+u*.16+sin(x*.36)*1.5);
      const value=4.5+sin(x*.6)*1.7+r(-1,1);
      for(let y=top;y<lake;y++)put(x,y,pick('/|:!l+=.'),value+r(-1,1),'rock');
    }
    r=randomStream(seed*91);
  }
  if(type===0){
    aqueduct(0,W-1,77,16,25);
    rock(focus,82,80,11);
    for(let j=0;j<20;j++){
      const u=int(-62,62);
      tower(focus+u,78,int(3,8),int(12,29)-floor(abs(u)*.14),int(7,18),false,.61);
    }
    for(const s of [-1,1]){
      tower(focus+s*31,71,8,int(23,29),int(16,21),true,.8);
      tower(focus+s*16,70,8,int(29,35),int(15,22),false,.91);
    }
    tower(focus,65,11,31,20,true);
    tower(focus,76,16,23,14);
    for(const s of [-1,1]){
      tower(focus+s*17,76,4,22,12);
      for(let j=0;j<6;j++)tower(focus+s*(24+j*8),81,5,int(8,15),int(7,13),j===0,.83);
    }
    for(let y=-7;y<=7;y++)for(let x=-11;x<=11;x++){
      const d=hypot(x*cell,y),a=Math.atan2(y,x*cell);
      if(d>7)continue;
      const ray=cos(a*10+d*.33);
      put(focus+x,60+y,d>6?'O':d<1.6?'@':ray>0?'*':'.',d>6?12:ray>0||d<1.6?15:4,d>6?'stone':'gold','lamp');
    }
  }else if(type===1){
    aqueduct(C-83,C+83,64,28,33);
    for(const s of [-1,1]){
      const x=C+s*int(44,63);
      rock(x,81,39,13);
      tower(x,74,15,int(30,40),int(17,24),true);
      tower(x+s*20,77,9,int(18,26),14);
      tower(x-s*16,78,8,18,14);
      for(let i=0;i<6;i++)tower(x+int(-36,36),84,6,9,int(7,12));
    }
    rock(focus,84,22,10);
  }else if(type===2){
    aqueduct(0,W-1,61,32,34);
    aqueduct(0,W-1,47,14,17);
    for(let j=-6;j<=6;j++){
      const x=C+j*31;
      if(r()<.76)tower(x,47,int(4,7),int(6,12),int(6,12),j%2===0);
    }
    rock(focus,84,41,9);
    tower(focus+sign*11,83,12,25,16);
    tower(focus-sign*14,81,13,39,21,true);
  }else{
    for(let j=0;j<7;j++){
      const x=C+[-144,-99,-60,-25,38,86,142][j]*sign+int(-7,7);
      const y=[58,47,68,46,68,42,61][j]+int(-5,5);
      rock(x,y,20,int(11,20));
      tower(x,y+1,7,int(9,18),int(6,12),j%2===1);
      for(const s of [-1,1])pine(x+s*11,y+1,int(6,13),9);
    }
    rock(focus,81,39,13);
    tower(focus-8,80,11,31,18,true);
  }
  if(red){
    // Split the city into suspended wings and invert the central keep.
    const copy=cells.slice();
    const building=p=>p&&['stone','roof','gold','scarlet'].includes(p.ink);
    for(let y=0;y<76;y++)for(let u=-80;u<=80;u++)
      if(building(copy[y*W+focus+u]))put(focus+u,y,' ');
    for(let y=0;y<76;y++){
      const gap=round(11+sin(y*.19)*6+y*.42)+int(0,3);
      for(let u=-80;u<=80;u++){
        const p=copy[y*W+focus+u];if(!building(p))continue;
        put(focus+u+Math.sign(u||1)*gap,y,p.ch,p.v,p.ink,p.mode);
        if(y>21&&abs(u)<36)put(focus+u,round((76-y)*.57),p.ch,p.v,'stone');
      }
    }
    for(let u=-42;u<=42;u++)for(let v=-21;v<=21;v++){
      const d=hypot(u*cell,v);
      if(d<18)put(focus+u,52+v,abs(u)<1?'|':' ',7,'aqua');
      if(abs(d-18)<.56)put(focus+u,52+v,pick(code),13,'aqua','orbit');
      if(abs(u)*1.1+abs(v)<10)put(focus+u,52+v,pick('M0%#'),14,'gold','pulse');
    }
    light(focus,52,22,.58,'aqua');
  }else if(type===0)light(focus,60,12,.46);
  if(type!==3){
    const old=r;r=randomStream(seed*76);
    for(const dir of [-1,1])for(let i=0;i<23;i++){
      const dx=int(22,79),x=focus+dir*dx;
      pine(x,int(89,92),int(7,15)+floor(dx*.055),int(5,9),true);
    }
    r=old;
  }
  tower(focus,gateY,11,11,8);
  for(const s of [-1,1])tower(focus+s*12,gateY,4,13,9);
  for(let i=-4;i<=4;i++)for(let j=0;j<=10-abs(i);j++){
    put(focus+i,gateY-j,j===10-abs(i)?(i<0?'/':'\\'):abs(i)===4?'|':pick('#MH%'),15,'gold','lamp');
  }
  light(focus,gateY-4,15,.74);
  // Reflections sample the completed skyline in reverse. Each row has its own
  // ripple phase. Keep the point projected below the gate visible beside the path.
  r=randomStream(seed*17);
  for(let y=lake;y<=max(...shore);y++)for(let x=0;x<W;x++){
    if(terrain[y*W+x]!==WATER)continue;
    const j=y-lake,dx=round(sin(j*2.7)*1.6+r(-1,1)*(1+j*.085));
    const sy=round(lake-1-j*2.63),sx=clamp(x+dx,0,W-1);
    const src=cells[sy*W+sx];
    const gate=abs(sx-focus)<r(3,14+j*.4)&&r()<.65-j*.011;
    const lit=src?.ink==='gold'||gate;
    const ink=lit?'gold':src?.ink==='ice'?'ice':src?.ink==='aqua'?'aqua':'water';
    const v=lit?int(10,15):src?src.v*.96+r(-1,4):int(4,8);
    put(x,y,lit?pick('==~+#+'):pick('~_-==-~'),v,ink,'wave');
  }
  // Bank is reserved land, even below moving reeds and along the bridge.
  r=randomStream(seed*31);
  for(let x=0;x<W;x++)for(let y=shore[x];y<H;y++){
    if(terrain[y*W+x]!==MEADOW)continue;
    const edge=y-shore[x],m=sin(x*.075+y*.24)+cos(x*.19-y*.46);
    const v=clamp(9+2.6*m+r(-3,3)-(y-128)*.12,2,14);
    if(edge<3)put(x,y,edge===0?pick('~=-_'):pick('..:~'),edge===0?13:4,'bank');
    else put(x,y,pick('/\\|iVw. :;'),v,'grass',r()<.24?'grass':'');
  }
  for(const s of [-1,1]){
    for(let i=0;i<28;i++){
      const x=C+s*int(91,238),base=shore[x]-4;
      pine(x,base,round(abs(x-C)*r(.075,.29)),int(4,9),true);
    }
  }
  for(let i=0;i<191;i++){
    const x=int(4,W-5),y=int(110,149);
    if(y<shore[x]+6||abs(x-route[y])<width[y]+7)continue;
    const h=int(2,5);
    for(let j=0;j<h;j++)put(x,y+j,'|',9,'grass');
    put(x-1,y+h-2,'\\',11,'grass');put(x+1,y+h-2,'/',8,'grass');
    put(x,y,'o',15,'gold','bloom');
    if(i%2===0)for(const [u,v] of [[-1,0],[1,0],[0,-1],[0,1]])put(x+u,y+v,'*',int(11,15),'ice','bloom');
  }
  // Last visible deck and its lights, using the exact same road as navigation.
  for(let y=gateY+1;y<H;y++){
    const x=route[y],w=width[y];
    for(let i=-w;i<=w;i++){
      const rail=abs(i)===w,deck=terrain[y*W+x+i]===BRIDGE;
      if(deck){
        put(x+i,y,rail?'#':pick(y%2?'=-_+':'..~-'),rail?15:int(8,13),'wood');
        if(rail&&y%6===0){
          for(let j=1;j<=4;j++)put(x+i,y-j,'|',12,'wood');
          put(x+i,y-5,'*',15,'gold','lamp');light(x+i,y-5,3.4,.42);
        }
      }else put(x+i,y,pick('.:~_- '),int(6,12)+(rail?3:0),'wood');
    }
  }
  const fireflies=[];
  for(let j=0;j<49;j++){
    const x=int(0,W-1),y=int(55,135);
    if(!['stone','gold','roof'].includes(cells[y*W+x]?.ink))
      fireflies.push({x,y,a:r(0,TAU),ink:j%5?'gold':'aqua'});
  }
  return {...map,cells,red,glows,fireflies};
}
