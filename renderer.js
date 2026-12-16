"use strict";
const colors={
  stone:[177,204,238],roof:[123,170,219],rock:[88,124,159],pine:[77,134,144],
  mist:[104,153,202],air:[100,162,228],ice:[227,244,255],water:[95,178,239],
  bank:[160,219,192],grass:[79,196,153],wood:[201,182,154],gold:[255,200,97],
  scarlet:[255,52,49],aqua:[98,247,249],violet:[153,122,245]
};
const night={...colors,air:[143,105,222],mist:[131,131,208],water:[81,170,215],
  roof:[135,107,208],stone:[160,202,240],grass:[76,177,152],gold:[255,176,85]};
function paletteOf(swatches){
  return Object.fromEntries(Object.entries(swatches).map(([name,rgb])=>[name,
    Array.from({length:16},(_,i)=>'rgb('+rgb.map(v=>round(3+v*(i/15)**1.17)).join(',')+')')]));
}
const palettes=[paletteOf(colors),paletteOf(night)];
function cameraFor(g){
  const {width:w,height:h}=g.canvas;
  const sy=max(w/((W-2)*cell),h/H)*zoom,sx=sy*cell;
  const cx=clamp(C+panX,w/(2*sx),W-w/(2*sx));
  const cy=clamp(H/2+panY,h/(2*sy),H-h/(2*sy));
  return {w,h,sx,sy,ox:w/2-cx*sx,oy:h/2-cy*sy};
}
function brush(g,cam,red){
  const {w,h,sx,sy,ox,oy}=cam,pal=palettes[+red];
  let size=0;
  g.textAlign='center';g.textBaseline='middle';
  function glyph(ch,x,y,ink,v,k=1){
    const u=ox+sx*(x+.5),b=oy+sy*(y+.5);
    if(u< -sy||b< -sy||u>w+sy||b>h+sy)return;
    if(k!==size){
      size=k;g.font=(sy*1.15*k).toFixed(2)+'px "DejaVu Sans Mono",Consolas,monospace';
    }
    g.fillStyle=pal[ink][clamp(round(v),1,15)];
    g.fillText(ch,u,b);
  }
  function glow(x,y,r,alpha,ink){
    const u=ox+sx*(x+.5),b=oy+sy*(y+.5),R=r*sy;
    if(u< -R||u>w+R||b< -R||b>h+R)return;
    const gradient=g.createRadialGradient(u,b,0,u,b,R);
    const rgb=ink==='shade'?'2,5,12':(red?night:colors)[ink].join(',');
    gradient.addColorStop(0,'rgba('+rgb+','+alpha+')');
    gradient.addColorStop(.44,'rgba('+rgb+','+alpha*(ink==='shade'?.8:.33)+')');
    gradient.addColorStop(1,'rgba('+rgb+',0)');
    g.fillStyle=gradient;g.fillRect(u-R,b-R,2*R,2*R);
  }
  function shadow(x,y,r){glow(x,y,r,.98,'shade')}
  return {glyph,glow,shadow};
}
// Only cache the visible static glyphs at the current camera resolution.
// A change of zoom rebuilds the text, never enlarges a raster.
const buffers=new WeakMap();
function background(g,cam,s){
  const {w,h,sx,sy,ox,oy}=cam;
  let cache=buffers.get(g);
  if(!cache){cache=[];buffers.set(g,cache)}
  const idx=+s.red,key=[s.seed,w,h,sx,sy,ox,oy].join('/');
  if(cache[idx]?.key===key)return cache[idx];
  const canvas=cache[idx]?.canvas||document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d',{alpha:false});
  const {glyph,glow}=brush(ctx,cam,s.red),motions=[],visible=[];
  ctx.fillStyle='#030610';ctx.fillRect(0,0,w,h);
  const x0=max(0,floor(-ox/sx)-4),x1=min(W,Math.ceil((w-ox)/sx)+4);
  const y0=max(0,floor(-oy/sy)-4),y1=min(H,Math.ceil((h-oy)/sy)+4);
  ctx.save();
  ctx.beginPath();ctx.rect(0,0,w,max(0,oy+sy*lake));ctx.clip();
  glow(s.moonX,s.moonY,s.radius*3.1,.39,s.red?'violet':'air');
  glow(s.moonX,s.moonY,s.radius*1.32,s.red?.14:.47,s.red?'violet':'ice');
  glow(C,79,117,.24,s.red?'violet':'air');
  ctx.restore();
  // Light is occluded by roofs and walls. Merge consecutive blocked cells
  // so backlighting ends at the silhouette, including on fractional pixels.
  ctx.fillStyle='#050914';
  for(let y=y0;y<min(y1,lake);y++){
    let left=-1;
    for(let x=x0;x<=x1;x++){
      const ink=x<x1?s.cells[y*W+x]?.ink:null;
      const solid=ink==='stone'||ink==='roof'||ink==='gold'||ink==='scarlet'||ink==='rock'||ink==='pine';
      if(solid&&left<0)left=x;
      if(!solid&&left>=0){
        ctx.fillRect(floor(ox+sx*left),floor(oy+sy*y),Math.ceil(sx*(x-left))+1,Math.ceil(sy)+1);
        left=-1;
      }
    }
  }
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ox,oy+sy*lake);ctx.lineTo(ox+W*sx,oy+sy*lake);
  for(let x=W-1;x>=0;x--)ctx.lineTo(ox+sx*x,oy+sy*s.shore[x]);
  ctx.closePath();ctx.clip();
  glow(s.moonX,lake+15,67,.28,s.red?'violet':'air');
  glow(s.focus,lake+7,17,.19,'gold');
  ctx.restore();
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
    const p=s.cells[y*W+x];if(!p)continue;
    visible.push(p);
    if(p.mode)motions.push(p);
    else glyph(p.ch,x,y,p.ink,p.v);
    if(p.mode==='lamp'&&p.ink==='gold'&&p.ch==='#'&&y%2===0)glow(x,y,2.3,.51,'gold');
  }
  return cache[idx]={key,canvas,motions,visible};
}
function paint(g,cam,s,t){
  const {w,h,sx,sy,ox,oy}=cam;
  const {canvas,motions,visible}=background(g,cam,s);
  const pen=brush(g,cam,s.red),{glyph,glow}=pen;
  g.drawImage(canvas,0,0);
  const beat=pow(max(0,cos(t*3)),12);
  for(const p of motions){
    const {mode,a,ink}=p;
    let {x,y,v,ch}=p;
    switch(mode){
      case 'wave': {
        // No shared layer or motion with the meadow. Limit the wave at edges.
        const amp=ground(s,x-2,y)===WATER&&ground(s,x+2,y)===WATER?1.26:0;
        x+=amp*(sin(y*4.7+t*1.91+x*.037)*.65+sin(y*.47-t*2.1)*.35);
        v+=2.4*sin(x*.21-y*12+t*1.4);
        if(sin(y*73+x*.18+t*1.45)>.985){v+=5;ch='='}
        break;
      }
      case 'star':v+=3*sin(t*.96+a);break;
      case 'lamp':v+=1.8*sin(1.46*t+a);break;
      case 'grass':case 'bloom':
        x+=.36*sin(t*1.54+x*.13+y*.15);
        if(mode==='bloom')v+=1.4*sin(t+x*.22);
        break;
      case 'flag':y+=.69*sin(t*3+x*.51);break;
      case 'fall':ch=code[(p.x+p.y+floor(t*2))%code.length];v+=4*sin(t*2-y*.51+x*.97);break;
      case 'pulse':v+=3*beat-2;x+=(x-s.focus)*beat*.23;break;
      case 'orbit':v+=4*sin(t*1.63+x*.32+y*.3);break;
    }
    glyph(ch,x,y,ink,v);
  }
  for(const l of s.glows)glow(l.x,l.y,l.size,l.strength*(.87+.13*sin(t*2+l.x)),l.ink);
  for(const f of s.fireflies){
    const x=f.x+2.6*sin(t*.73+f.a),y=f.y+1.6*cos(t*.62+f.a);
    const v=.5+.5*sin(t*1.37+f.a);
    glow(x,y,3.3,v*.46,f.ink);glyph('+',x,y,f.ink,6+9*v,1.3);
  }
  if(s.red)for(let i=0;i<69;i++){
    const a=i/69*TAU+t*.4;
    glyph(code[i%code.length],s.focus+(21+beat)*cos(a),52+5*sin(a)+7*cos(a)*sin(t*.72),'aqua',10+5*cos(a));
  }
  // Three paired strokes per bird, receding towards the far ridge.
  for(let i=0;i<7;i++){
    const u=(t*4.4+W*.27+s.seed%23)% (W+62)-17;
    const x=u-abs(i-3)*6,y=40+(i-3)*2.1+sin(t*.72+i)*.76;
    if(s.cells[round(y)*W+round(x)]?.ink==='stone')continue;
    const wings=sin(t*4.7+i*.86)>.1?'\\/':'/\\';
    glyph(wings[0],x,y,'ice',11);glyph(wings[1],x+1,y,'ice',11);
  }
  // Travellers cross both versions of the same terrain.
  inhabitants(pen,actors,t,s.red);
  const burst=t*.79%1;
  if(burst<.13&&burst>0){
    const rng=randomStream(s.seed+floor(t*.79)*9001);
    const bx=round(rng(C-93,C+81)),by=round(rng(26,98));
    for(let i=0;i<4;i++){
      const row=by+floor(rng(-4,4)),k=sin(burst*23+i)*6;
      for(let j=0;j<20;j++){
        const p=s.cells[row*W+bx+j];
        if(p)glyph(j%6?p.ch:code[j%code.length],p.x+k,p.y,j%6?p.ink:'scarlet',p.v+2);
      }
    }
  }
  if(hand){
    const x=(hand.x*w-ox)/sx-.5,y=(hand.y*h-oy)/sy-.5;
    const lens=min(h*.19,w*.24)/sy;
    glow(x,y,lens*1.17,hand.power,'shade');
    for(const p of visible){
      const dx=(p.x-x)*cell,dy=p.y-y;
      if(abs(dx)>lens||abs(dy)>lens)continue;
      const d=hypot(dx,dy);if(d>=lens)continue;
      const k=(1-d/lens)*hand.power;
      const a=Math.atan2(dy,dx)+k*(2.5+sin(holdClock+p.a)*.76);
      const rad=d+k*lens*(.76+.13*sin(p.a+holdClock*3));
      glyph(p.ch,x+cos(a)*rad/cell,y+sin(a)*rad,k>.22?'aqua':p.ink,p.v+k*8);
    }
    for(let i=0;i<36;i++){
      const a=TAU*i/36+holdClock*.46;
      glyph(i%3?'.':'+',x+lens*hand.power*.93*cos(a)/cell,y+lens*hand.power*.93*sin(a),'aqua',13);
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
    const {glyph}=brush(g,cam,false);
    for(const [x,y] of edge)for(let j=-2;j<=2;j++)
      glyph(code[(y+floor(t*10)+j+2)%code.length],x+j+sin(y*73+t*7)*2,y,j?'aqua':'scarlet',15);
  }
  return cam;
}
