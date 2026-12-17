"use strict";
// Palette order follows the surface ids in landscape.js.
const swatches=[
 ['cbd9ef','72a6df','e7f6ff','ffcc73','67c7a6','4b98e3','ff5747','a99281','78efff','97dfff','769dd1','d89768','02050d','9fe5cf'],
 ['c278f7','7e40c3','ff80de','d9ff4f','9765c7','9343de','ff2696','9254b3','9fff70','fa50b9','a141b7','cc4c94','090315','ffe97d']
];
const rgb=swatches.map(s=>s.map(c=>c.match(/../g).map(k=>parseInt(k,16))));
const tables=rgb.map(s=>s.flatMap(c=>Array.from({length:16},(_,i)=>
  'rgb('+c.map(v=>min(255,round(3+v*(i/15)**1.11))).join(',')+')')));
const backdrop=['#040812','#090311'];
function cameraFor(g){
  const {width:w,height:h}=g.canvas;
  const sy=max(w/((W-2)*cell),h/H)*zoom,sx=sy*cell;
  const cx=clamp(C+panX,w/(2*sx),W-w/(2*sx));
  const cy=clamp(H/2+panY,h/(2*sy),H-h/(2*sy));
  return {w,h,sx,sy,ox:w/2-cx*sx,oy:h/2-cy*sy};
}
const lightMaps=new Map();
function canvasFor(w,h){
  if(typeof document==='undefined')return new OffscreenCanvas(w,h);
  const c=document.createElement('canvas');c.width=w;c.height=h;return c;
}
function halo(dark,ink){
  const id=dark*32+ink;
  if(!lightMaps.has(id)){
    const c=canvasFor(96,96);
    const g=c.getContext('2d'),a=g.createRadialGradient(48,48,0,48,48,48);
    const color=rgb[+dark][ink].join(',');
    for(const [k,v] of [[0,1],[.4,ink===INK?.9:.34],[1,0]])a.addColorStop(k,'rgba('+color+','+v+')');
    g.fillStyle=a;g.fillRect(0,0,96,96);lightMaps.set(id,c);
  }
  return lightMaps.get(id);
}
function brush(g,cam,s){
  const {w,h,sx,sy,ox,oy}=cam,pal=tables[+s.dark];
  let size=0;
  g.textAlign='center';g.textBaseline='middle';
  function glyph(ch,x,y,ink,v,k=1){
    const u=ox+sx*(x+.5),b=oy+sy*(y+.5);
    if(u< -sy||b< -sy||u>w+sy||b>h+sy)return;
    if(k!==size){
      size=k;g.font=(sy*1.14*k).toFixed(2)+'px "DejaVu Sans Mono",Consolas,monospace';
    }
    g.fillStyle=pal[ink*16+clamp(round(v),1,15)];
    g.fillText(ch,u,b);
  }
  function glow(x,y,r,alpha,ink){
    const u=ox+sx*(x+.5),b=oy+sy*(y+.5),R=r*sy;
    if(u< -R||u>w+R||b< -R||b>h+R)return;
    g.globalAlpha=clamp(alpha);g.drawImage(halo(s.dark,ink),u-R,b-R,2*R,2*R);g.globalAlpha=1;
  }
  function visible(x,y,d){
    return x>=0&&y>=0&&x<W&&y<H&&s.depth[round(y)*W+round(x)]<=d+.01;
  }
  function cloth(ch,x,y,v){
    g.fillStyle=backdrop[+s.dark];
    g.fillRect(ox+x*sx,oy+y*sy,sx+.3,sy+.3);
    glyph(ch,x,y,FLAG,v);
  }
  return {glyph,glow,visible,cloth};
}
// Pre-render the complete world independently of the camera. Moving the
// camera samples a rectangle. Rebuild only the visible close-up after input.
const layers=new WeakMap();
function bake(s,cam){
  const {w,h,sx,sy,ox,oy}=cam;
  const c=canvasFor(w,h);
  const g=c.getContext('2d',{alpha:false}),pal=tables[+s.dark];
  g.fillStyle=backdrop[+s.dark];g.fillRect(0,0,w,h);
  const x0=max(0,floor(-ox/sx)-2),x1=min(W,Math.ceil((w-ox)/sx)+2);
  const y0=max(0,floor(-oy/sy)-2),y1=min(H,Math.ceil((h-oy)/sy)+2);
  const {glow}=brush(g,cam,s);
  glow(s.type===1?371:105,31,38,.22,SKY);
  glow(260,104,55,.16,LAKE);
  glow(235,96,19,.18,GOLD);
  g.font=(sy*1.135).toFixed(2)+'px "DejaVu Sans Mono",Consolas,monospace';
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
    const p=s.cells[y*W+x];if(!p)continue;
    g.fillStyle=pal[p>>>8];
    g.fillText(String.fromCharCode(p&255),ox+(x+.5)*sx,oy+(y+.5)*sy);
    if(p>>12===GOLD&&(p&255)===35&&y%2===0)glow(x,y,2.1,.45,GOLD);
  }
  return c;
}
function texture(s){
  if(!layers.has(s)){
    const sy=10,sx=sy*cell;
    layers.set(s,{base:bake(s,{w:Math.ceil(W*sx),h:H*sy,sx,sy,ox:0,oy:0})});
  }
  return layers.get(s);
}
let refineAfter=0;
function terrain(g,cam,s){
  const {w,h,sx,sy,ox,oy}=cam,cache=texture(s);
  if(sy>11&&performance.now()>=refineAfter&&g===screenCtx&&!drag?.pan){
    const key=[w,h,ox,oy,sy].join(',');
    if(cache.key!==key){cache.detail=bake(s,cam);cache.key=key}
    g.drawImage(cache.detail,0,0);
  }else{
    const k=10/sy;g.drawImage(cache.base,-ox*k,-oy*k,w*k,h*k,0,0,w,h);
  }
}
function banners(pen,s,t,weather){
  const {visible,cloth}=pen;
  const force=weather===2?gust(t):0;
  for(const p of s.flags){
    const n=round(11+force*5);
    for(let i=1;i<=n;i++){
      const a=(i-1)/n;
      const dy=a*(1.15*sin(i*.57-t*(3+force*7))+(weather===1?3:1.1)-2.4*force);
      // Top edge stays attached even in a gale. Test the displaced letter,
      // not its original row, against the same depth field as the masonry.
      for(let j=0;j<4;j++){
        if(i>n-3&&(j===1||j===2))continue;
        const u=p.u-i,v=p.v+dy+j;
        if(visible(u,v,p.d-j/(2*V)+.45))
          cloth((s.dark?'!?0#':'%#M=')[(i+j)&3],u,v,15-j*.42);
      }
    }
  }
}
function corruption(pen,s,t){
  const {glyph,glow}=pen,[x,y]=s.voidEye;
  const breath=1+.07*sin(t*1.8);
  // Articulated tendrils grow from the broken keep and drag loose code.
  for(let k=0;k<10;k++){
    const dir=k%2?-1:1,a=floor(k/2);
    for(let i=0;i<64;i++){
      const q=i/64;
      const u=x+dir*(10+q*(40+a*15)+sin(t*.72+q*7+k)*q*13);
      const v=y+5+q*(a*15-21)+sin(t*.87+i*.135+k)*q*11;
      const width=round(3*(1-q));
      for(let j=-width;j<=width;j++){
        const rim=abs(j)===width;
        glyph(rim?(i%4?'#':'o'):code[(i+k+j+5)%code.length],u,v+j,rim?(i%4?ICE:MAGIC):ROOF,rim?15:10);
      }
    }
  }
  glow(x,y,33,.98,INK);glow(x,y,22,.58,FLAG);
  const blink=max(.08,1-pow(max(0,cos(t*1.28+2)),90));
  const gaze=sin(t*.92)*2+clamp((project(actors.hero.x,deck,actors.hero.z)[0]-x)*.045,-5,5);
  for(let i=-34;i<=34;i++){
    const outer=round(13*(1-(i/34)**2)*blink*breath);
    for(let j=-outer;j<=outer;j++){
      const d=hypot((i-gaze)*cell,j);
      const pupil=abs(i-gaze)<3*(1-abs(j)/13);
      if(abs(j)===outer)glyph('#',x+i,y+j,ICE,15);
      else if(d<11)glyph(pupil?'|':d>9?'@':'+',x+i,y+j,pupil?INK:MAGIC,15);
      else glyph(code[(i+j+64)%code.length],x+i,y+j,FLAG,10);
    }
    if(i%3===0)glyph('!',x+i,y-outer-2-sin(i*42)*2,GOLD,14);
  }
  for(let i=0;i<93;i++){
    const a=TAU*i/93+t*.15;
    glyph(code[i%code.length],x+40*cos(a),y+22*sin(a),i%7?ICE:MAGIC,i%7?9:15);
  }
}
function climate(pen,s,t,weather){
  const {glyph,glow}=pen,force=weather===2?gust(t):0;
  const rng=randomStream(s.seed+421);
  for(const p of s.stems){
    const x=p.u+(.39+force*1.45)*sin(t*1.7+p.u*.1)-force*2;
    if(pen.visible(x,p.v,p.d+1.4)){
      glyph(p.flower?'*':'/',x,p.v-.7,p.flower?ICE:LEAF,p.flower?15:p.l+3);
      if(weather===3&&p.flower)glyph('+',x,p.v-2-sin(t*3+p.u),MAGIC,15);
    }
  }
  for(const [u,v,ink] of s.spray){
    const a=t*(1.8+force*3)+v*.42+u*.14;
    if(sin(a)>.12)glyph(weather===2?'=':'~',u+.7*cos(a),v,ink,8+6*sin(a));
    if(weather===2&&sin(a)>.6&&s.wet[v*W+u-1])glyph('-',u-1,v,ICE,13);
  }
  if(weather===1){
    for(let j=0;j<670;j++){
      const a=(rng()+t*.77)%1;
      const u=(rng(0,W)-a*36+W)%W,v=a*H;
      glyph('/',u,v,FOAM,rng(7,15),1.25);
      const x=floor(rng(0,W)),y=floor(rng(0,H)),p=(rng()+t*1.95)%1;
      if(s.wet[x+y*W]&&p<.65){
        glyph('(',x-3*p,y,ICE,15-15*p);glyph(')',x+3*p,y,ICE,15-15*p);
      }
    }
  }else if(weather===2){
    for(let j=0;j<121;j++){
      const u=((rng()-t*.41)%1+1)%1*W,v=rng(0,H)+sin(t*3+j)*2;
      glyph(j%3?'~':'*',u,v,j%2?LEAF:ICE,12);
      if(j%3===0)for(let k=1;k<7;k++)glyph('-',u+k,v,ICE,10-k);
    }
  }else if(weather===3){
    for(let i=0;i<280&&s.spray.length;i++){
      const [x,y]=s.spray[floor(rng()*s.spray.length)];
      const a=(rng()+t*.29)%1,u=x+4*sin(6*a+i),v=y-49*a;
      glyph(i%2?'^':code[i%code.length],u,v,MAGIC,15-8*a);
      if(i%8===0)glow(u,v,3,.44,MAGIC);
      if(a<.3)glyph('O',x,y,FOAM,14);
    }
  }
}
function paint(g,cam,s,t){
  terrain(g,cam,s);
  const pen=brush(g,cam,s),{glyph,glow}=pen;
  for(const l of s.lights){
    if(!pen.visible(l.u,l.v,l.d+1.2))continue;
    const pulse=weather===3?.67+.32*cos(t*4):.88+.12*sin(t*2+l.u);
    glow(l.u,l.v,l.size,l.strength*pulse,weather===3?MAGIC:l.ink);
  }
  for(const [x,y,a] of s.embers){
    const u=x+2.6*sin(t*.73+a),v=y+1.6*cos(t*.62+a);
    const k=.5+.5*sin(t*1.37+a);
    if(weather!==1){glow(u,v,3.3,k*.46,MAGIC);glyph('+',u,v,MAGIC,6+9*k,1.3)}
  }
  for(const [x,y] of s.spires)for(let j=0;j<13;j++){
    const a=(t*6+j*7.31)%16;
    glyph(code[(floor(t*3)+j)%code.length],x+sin(j*3.1)*9,y+a,s.dark?MAGIC:FOAM,15-a*.77);
  }
  banners(pen,s,t,weather);
  if(s.dark)corruption(pen,s,t);
  else for(let i=0;i<7;i++){
    const u=(t*(weather===2?13:4.4)+W*.27+s.seed%23)%(W+62)-17;
    const x=u-abs(i-3)*6,y=25+(i-3)*2.1+sin(t*.72+i)*.76;
    const wings=sin(t*4.7+i*.86)>.1?'\\/':'/\\';
    glyph(wings[0],x,y,ICE,11);glyph(wings[1],x+1,y,ICE,11);
  }
  climate(pen,s,t,weather);
  inhabitants(pen,actors,t,s.dark,weather);
  const {sx,sy,ox,oy,w,h}=cam;
  if(s.dark||t*1.2%1<.1){
    const rand=randomStream(s.seed+floor(t*9));
    for(let j=0;j<(s.dark?9:1);j++){
      const x=floor(rand(65,412)),y=floor(rand(22,126));
      const shift=rand(-7,7);
      for(let i=0;i<24;i++){
        const p=s.cells[y*W+x+i];
        if(p)glyph(i%4?String.fromCharCode(p&255):code[i%code.length],x+i+shift,y,i%4?p>>12:MAGIC,13);
      }
    }
  }
  if(hand){
    const x=(hand.x*w-ox)/sx-.5,y=(hand.y*h-oy)/sy-.5;
    const lens=min(h*.19,w*.24)/sy;
    glow(x,y,lens*1.17,hand.power,INK);
    for(let j=max(0,floor(y-lens));j<min(H,y+lens);j++)
    for(let i=max(0,floor(x-lens/cell));i<min(W,x+lens/cell);i++){
      const p=s.cells[j*W+i];if(!p)continue;
      const dx=(i-x)*cell,dy=j-y,d=hypot(dx,dy);if(d>=lens)continue;
      const k=(1-d/lens)*hand.power,a=Math.atan2(dy,dx)+k*(2.5+sin(holdClock+i)*.76);
      const rad=d+k*lens*(.76+.13*sin(i+holdClock*3));
      glyph(String.fromCharCode(p&255),x+cos(a)*rad/cell,y+sin(a)*rad,k>.22?MAGIC:p>>12,((p>>8)&15)+k*8);
    }
  }
}

function render(g,t){
  const cam=cameraFor(g),{sx,sy,ox,oy}=cam;
  paint(g,cam,sides[side],t);
  if(rift&&t>rift.t){
    const progress=clamp((t-rift.t)/2.65);
    const reach=rift.radius*(.5-.5*cos(progress*Math.PI));
    g.save();g.beginPath();
    const edge=[];
    for(let y=0;y<H;y++){
      const rad=reach+sin(progress*Math.PI)*sin(y*73+floor(t*10))*2.4;
      const dy=y-rift.y;if(abs(dy)>rad)continue;
      const half=sqrt(rad*rad-dy*dy)/cell;
      const left=floor(ox+sx*(rift.x-half)),right=Math.ceil(ox+sx*(rift.x+half));
      g.rect(left,floor(oy+y*sy),right-left,Math.ceil(sy)+1);
      edge.push([rift.x-half,y],[rift.x+half,y]);
    }
    g.clip();paint(g,cam,sides[1-side],t);g.restore();
    const {glyph}=brush(g,cam,sides[side]);
    for(const [x,y] of edge)for(let j=-2;j<=2;j++)
      glyph(code[(y+floor(t*10)+j+2)%code.length],x+j+sin(y*73+t*7)*2,y,j?MAGIC:FLAG,15);
  }
  return cam;
}
