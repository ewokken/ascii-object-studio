"use strict";
// One address, one printable character. No image, texture or colour below it.
const W=288,H=90,C=W/2,cell=0.66,TAU=Math.PI*2;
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
function world(seed,red){
  const type=indexOfSeed(seed);
  const r=randomStream(seed),int=(a,b)=>floor(r(a,b+1));
  const pick=str=>str[floor(r()*str.length)];
  const cells=new Array(W*H).fill(null);
  const params=randomStream(seed*8147);
  const mirror=seed===7319?1:params()<.5?-1:1;
  const focus=C+mirror*[10,0,-13,15][type];
  const hero=C-13*mirror,foot=73;
  const moonX=C+mirror*[-32,0,29,-27][type]+round(params(-6,6));
  const moonY=[24,27,22,23][type],radius=[15,18,11,13][type];
  const az=moonX>C?1:-1;
  // Last surface wins, including apertures. Blank cells occlude distant surfaces.
  function put(x,y,ch,v,mode='',ink=0){
    x=round(x);y=round(y);
    if(x<0||x>=W||y<0||y>=H)return;
    const i=y*W+x;
    cells[i]=(!ch||ch===' ')?null:{x,y,ch,v:clamp(round(v),1,15),mode,ink,
      phase:((i*2654435761+seed*9781)>>>0)/4294967296*TAU};
  }
  function line(a,b,c,d,ch,v,mode='',ink=0){
    const steps=max(abs(round(a-c)),abs(round(b-d)),1);
    for(let i=0;i<=steps;i++)put(mix(a,c,i/steps),mix(b,d,i/steps),ch,v,mode,ink);
  }
  for(let i=0;i<630;i++){
    const x=int(0,W-1),y=int(0,51);
    put(x,y,pick('.......:.*+'),int(6,14),'star');
  }
  for(let j=0;j<20;j++){
    const x=int(0,W),y=int(5,42),length=int(16,54);
    for(let k=0;k<length;k++){
      if(r()<.7)put(x+k,y,pick('.:~_-'),int(3,6),'wind');
      if(r()<.36)put(x+k,y-1,pick('.-_'),int(2,5),'wind');
    }
  }
  // Lettered moon with a chipped edge, an orbit and a hollow eclipse.
  for(let j=-radius-5;j<=radius+5;j++){
    for(let i=-40;i<=40;i++){
      const d=hypot(i*cell,j);
      let a=Math.atan2(j,i*cell);
      const n=sin(i*.28+j*.46)+sin(j*.8-i*.11)+sin(i*.67+j*.29);
      if(d<radius+.16){
        const edge=d>radius-1.08;
        let v=edge?15:clamp(11-i*.125+2*n+r(-2,2),4,15);
        const symbol=v>12?pick('@#W%'):v>8?pick('80Oa*%'):pick(':-=+o');
        put(moonX+i,moonY+j,red&&!edge?(r()<.86?' ':'.'):symbol,red&&!edge?4:v,'moon',red?1:0);
      }else if(abs(d-radius-3)<.36&&sin(a*5)>.02){
        put(moonX+i,moonY+j,r()<.83?'.':'+',int(9,14),'star',red?1:0);
      }
    }
  }
  function pine(x,y,h,v){
    for(let j=0;j<h;j++){
      const w=floor(j*.32*(j%3===0?.73:1));
      for(let i=-w;i<=w;i++){
        const s=i===0?'|':abs(i)===w?(i<0?'/':'\\'):pick('/\\v:; ');
        put(x+i,y-h+j,s,v+(i*az>0?3:0)+int(-2,1),'wind');
      }
    }
    put(x,y,'|',v);put(x,y-h,'^',v+3);
  }
  // Folded crags. Width, frequency and contour depend on the valley.
  for(let band=0;band<2;band++){
    const phase=r(0,10),period=r(9,24),fall=band?11:0;
    for(let x=0;x<W;x++){
      const u=x-C;
      const amp=clamp((abs(u)-9)/73);
      const ridge=abs(sin(x/period+phase))*14+sin(x*.39+phase)*3+sin(x*.81);
      const y0=round(49+fall-amp*(14+ridge+type*2)+r(-1,1));
      for(let y=y0;y<=59;y++){
        const lit=sin(x/period*2+phase*2)*az;
        const v=clamp(8-band*2+lit*2.4-(y-y0)*.23+r(-1,1),2,11);
        let ch=y===y0?pick('^/\\'):r()>.55?pick(' .:-/\\'):' ';
        put(x,y,ch,v,'peak',4);
      }
      if(band&&amp>.35&&r()<.16)pine(x,y0+2,int(3,9),3);
    }
  }
  function rock(x,y,w,h){
    for(let u=-w;u<=w;u++){
      const b=1-abs(u/w);
      const base=round(y+2*b),length=round(h*(.08+.81*b)*r(.55,1.14));
      const v=int(5,11)+(u*az>0?1:0);
      for(let j=0;j<=length;j++){
        const ch=j===0?pick('=+#_'):pick('!|:l71/\\.: ');
        put(x+u,base+j,ch,v+int(-2,2)-j*.36,'rock');
      }
      if(red||type===3||r()<.19){
        for(let j=length+1;j<length+int(4,17);j++){
          if(r()<.43)put(x+u,base+j,pick('01|:.'),int(2,7),'fall',red?1:0);
        }
      }
    }
  }
  // The roof, lit masonry, shaded masonry, lintels and glass each have
  // a distinct alphabet. Two sloping edges meet at the nearest corner.
  function tower(x,y,w,h,roof,flag=false,glow=1){
    const tip=y-h,corner=round(w*.2),bend=floor(w*.31);
    const shift=red?int(-2,2):0;
    for(let u=-w;u<=w;u++){
      const dep=round(bend*abs(u-corner)/(w+corner));
      const light=u<corner?az<0:az>0;
      const edge=abs(u)===w||u===corner;
      for(let j=0;j<h;j++){
        let ch=pick(light?'#%::+=+':'i:;=+..'),v=(light?11:6)+int(-2,2),mode='wall',ink=0;
        if(edge){ch='|';v=light?14:8}
        else if(j===0||j===h-1||j%6===5){ch=pick('==-');v+=2}
        else if((u+w)%3===2&&j%6>=1&&j%6<=3){
          ch=j%6===1?'^':j%6===2?'#':'n';v=glow?int(11,15):4;
          mode='lamp';ink=glow?2:0;
        }
        put(x+u+shift,y-h+j-dep,ch,v,mode,ink);
      }
      const top=tip-roof+round((roof-bend)*abs(u)/w);
      for(let b=tip-dep-1;b>=top;b--){
        const border=b===top;
        const lit=u*az>0;
        const ch=border?(u<0?'/':'\\'):pick(lit?'/xX#=+':'..:^/\\');
        put(x+u+shift,b,ch,border?15:lit?int(9,14):int(4,8),'tile');
      }
      put(x+u+shift,tip-dep-1,'=',light?13:8);
    }
    put(x+shift,tip-roof,'A',15);
    if(flag){
      for(let j=1;j<=4;j++)put(x+shift,tip-roof-j,'|',12);
      for(let j=1;j<=6;j++)put(x+shift-j,tip-roof-4,pick('#%M='),int(12,15),'flag',1);
    }else put(x+shift,tip-roof-1,'+',14);
  }
  function aqueduct(a,b,y,h,pitch){
    for(let x=a;x<=b;x++){
      const u=((x-a)%pitch)/pitch;
      const arch=round(h*.75*sin(Math.PI*u)**.52);
      for(let j=0;j<h-arch;j++){
        put(x,y+j,j===0?'=':j===h-arch-1?(u<.5?'/':'\\'):pick('|.#+:'),j===0?14:int(6,10),'wall');
      }
      if((x-a)%pitch===0){
        put(x,y-1,'|',8);put(x,y-2,'*',15,'lamp',2);
      }
    }
  }
  // Different topologies, not four colour palettes.
  const gateY=type===3?48:51;
  if(type===0){
    aqueduct(C-133,C+131,45,13,16);
    rock(focus,48,41,12);
    for(let j=0;j<10;j++){
      const u=int(-30,30);
      tower(focus+u,44,int(2,5),int(7,18),int(5,11));
    }
    for(let s of [-1,1])tower(focus+s*14,40,5,int(12,18),int(8,10),true);
    tower(focus,41,8,19,12,true);
    for(let j=-3;j<=3;j++)tower(focus+j*9,48,4,int(5,11),int(4,7));
  }else if(type===1){
    aqueduct(C-50,C+51,38,19,25);
    for(let s of [-1,1]){
      const x=C+s*int(26,37);
      rock(x,46,22,17);
      tower(x,44,8,int(16,23),int(9,12),true);
      tower(x+s*12,43,5,int(8,15),7);
      tower(x-s*9,47,5,10,8);
      for(let i=0;i<4;i++)tower(x+int(-21,21),50,4,5,int(4,7));
    }
    rock(C,49,11,7);
  }else if(type===2){
    aqueduct(C-133,C+131,39,20,19);
    aqueduct(C-133,C+131,30,9,10);
    for(let j=-4;j<=4;j++){
      const x=C+j*19;
      if(r()<.6)tower(x,30,int(2,4),int(3,7),int(3,6),j%2===0);
    }
    rock(focus,50,21,10);
    tower(focus+mirror*6,49,6,14,9);
    tower(focus-mirror*9,48,8,22,11,true);
  }else{
    for(let j=0;j<6;j++){
      const x=C+[-68,-40,-13,18,41,72][j]*mirror+int(-5,5);
      const y=[33,46,31,42,26,38][j]+int(-3,4);
      const w=int(8,14);
      rock(x,y,w,int(8,17));
      tower(x,y+1,4,int(5,11),int(4,7),j%2===1);
      for(let s of [-1,1])pine(x+s*6,y+1,int(3,7),7);
    }
    rock(focus,46,22,9);
    tower(focus-5,46,6,18,12,true);
  }
  tower(focus,gateY,6,7,5);
  for(let i=-2;i<=2;i++){
    for(let j=0;j<=5-abs(i);j++){
      put(focus+i,gateY-j,j===5-abs(i)?(i<0?'/':'\\'):abs(i)===2?'|':pick('#MH%'),15,'lamp',2);
    }
  }
  // A rose window fitted into the central facade.
  if(type===0){
    const rows=['  .+.  ',' /o#o'+String.fromCharCode(92)+' ','+O*@*O+',' '+String.fromCharCode(92)+'o#o/ ','  +++  '];
    rows.forEach((s,j)=>[...s].forEach((ch,i)=>{
      if(ch!==' ')put(focus+i-3,26+j,ch,15,'lamp',i===3||j===2?2:0);
    }));
  }
  // In the second state the upper city breaks loose and hangs upside down.
  if(red){
    const copy=cells.slice();
    for(let y=0;y<45;y++){
      const gap=round(8+sin(y*.19)*4+y*.53),shift=int(0,3);
      for(let i=-50;i<=50;i++){
        const p=copy[y*W+focus+i];
        if(p&&['tile','lamp','wall','flag'].includes(p.mode))put(p.x,p.y,' ');
      }
      for(let i=-50;i<=50;i++){
        const p=copy[y*W+focus+i];
        if(!p||!['tile','lamp','wall','flag'].includes(p.mode))continue;
        put(focus+i+Math.sign(i||1)*(gap+shift),y,p.ch,p.v,p.mode,p.ink);
        if(y>11&&abs(i)<21)put(focus+i,round((43-y)*.77),p.ch,p.v,'tile');
      }
    }
    for(let u=-22;u<=22;u++)for(let v=-12;v<=12;v++){
      const d=hypot(u*cell,v);
      if(d<10.8)put(focus+u,31+v,abs(u)<1?'|':' ',7,'core',1);
      if(abs(d-11)<.55)put(focus+u,31+v,pick(code),13,'orbit',1);
      if(abs(u)*1.25+abs(v)<6)put(focus+u,31+v,pick('M0%#'),14,'pulse',2);
    }
  }
  // Light reflected from the actual columns above the waterline.
  for(let y=59;y<80;y++)for(let x=0;x<W;x++){
    if(type===3||r()<.09)continue;
    const source=cells[(57-2*(y-59))*W+x+int(-2,2)];
    const ink=source?.ink||((abs(x-focus)<int(4,17)&&r()<.26)?2:0);
    put(x,y,pick('._-~=~'),ink?int(9,14):int(5,11),'wave',ink);
  }
  const route=seed%2?1:-1;
  function path(y){
    const t=clamp((y-gateY)/(foot-gateY));
    return round(mix(focus,hero+5,t)+sin(t*Math.PI)*route*(type===0?8:16));
  }
  for(let y=gateY+1;y<=foot+1;y++){
    const x=path(y),w=round(2+(y-gateY)*.38);
    for(let i=-w;i<=w;i++){
      const side=abs(i)===w;
      put(x+i,y,side?'#':pick('=-_+.'),side?13:int(7,11),'wood');
      if(!side)continue;
      if(y%4===0){
        line(x+i,y-3,x+i,y-1,'|',10);
        put(x+i,y-4,'+',15,'lamp',2);
      }else put(x+i,y-2,'~',7);
    }
  }
  for(let x=0;x<W;x++){
    const u=x-hero;
    const y0=round(74-min(13,abs(u)*.133)+sin(u*.09)*2+r(-1,1));
    for(let y=y0;y<H;y++){
      if(abs(x-path(y))<10&&y<74)continue;
      if(abs(x-path(y))<10+(y-74)*.68){
        put(x,y,pick('.:~_- '),int(2,6),'wood');
      }else{
        put(x,y,pick('/\\|iVw. :;'),int(4,11),'grass');
        if(r()<.027){
          put(x,y-1,pick('@*o+'),int(9,15),'bloom',red?1:0);
          put(x,y,'Y',8,'grass');
        }
      }
    }
  }
  for(const s of [-1,1]){
    for(let i=0;i<9;i++){
      const dx=int(49,120);
      pine(C+s*dx,int(63,73),int(6,19)+(type===1?10:0),int(5,9));
    }
  }
  // Flowers are small glyph constellations with a common stem.
  for(let i=0;i<70;i++){
    const x=int(4,W-5),y=int(71,88);
    if(abs(x-hero)<25)continue;
    const h=int(2,5);
    for(let j=0;j<h;j++)put(x,y+j,'|',9,'grass');
    put(x-1,y+h-2,'\\',11,'grass');put(x+1,y+h-2,'/',8,'grass');
    const ink=red?1:0;
    put(x,y,'o',15,'bloom',2);
    if(i%2===0){
      put(x-1,y-1,'.',14,'bloom',ink);put(x+1,y-1,'.',14,'bloom',ink);
      put(x-1,y+1,'L',11,'bloom',ink);put(x+1,y+1,'J',11,'bloom',ink);
    }
    put(x-1,y,'*',15,'bloom',ink);put(x+1,y,'*',15,'bloom',ink);
    put(x,y-1,'*',15,'bloom',ink);put(x,y+1,'*',13,'bloom',ink);
  }
  for(let j=0;j<54;j++){
    const x=int(0,W-1),y=int(27,73);
    if(!cells[y*W+x]||cells[y*W+x].mode==='peak')put(x,y,'+',14,'spark',j%3===0?5:2);
  }
  // The traveller has an authored, readable silhouette and a moving scarf.
  const cloak=[
    '      _^_    ',
    '     /###\\   ',
    '     |@@@|   ',
    '    /%%%%%\\  ',
    '   /#M|M##\\  ',
    '   |#X|@M#|  ',
    '  /@M/|#X#|  ',
    ' /##//|@M#\\  ',
    '/%X///|#@M|  ',
    '~~/#/M|/#%\\  ',
    '   ^^| ^^^   ',
    '     |  |    ',
    '    /_  L_   '
  ];
  cloak.forEach((s,j)=>{
    for(let i=s.search(/\S/);i<s.trimEnd().length;i++){
      const ch=s[i];
      put(hero+i-6,foot-12+j,ch,clamp(10+i*.55+int(-3,2),6,15),'cloak',j<11?1:0);
    }
  });
  line(hero+7,foot-9,hero+6,foot,'|',13);
  put(hero+7,foot-10,'*',15,'lamp',2);
  for(let i=0;i<20;i++)put(hero-2-i,foot-9,pick('~=%#X'),int(12,15),'scarf',1);
  return {cells,red,type,hero,foot,focus,gateY,moonX,moonY};
}
