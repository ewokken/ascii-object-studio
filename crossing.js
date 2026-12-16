"use strict";
const $=id=>document.getElementById(id);
const view=$('view'), screenCtx=view.getContext('2d',{alpha:false});
let seed=Number(new URL(location.href).searchParams.get('seed'))||7319;
let sides,side=0,time=0,playing=!matchMedia('(prefers-reduced-motion: reduce)').matches;
let zoom=1,panX=0,panY=0,mx=0,my=0,px=0,py=0,busy=false,rift=null;
const stage=layer(),other=layer(),composite=layer();
function setup(){
  sides=[world(seed,false),null];
  $('num').textContent=String(seed).padStart(4,'0');
  if(side) sides[1]=world(seed,true);
}
function atmosphere(g,w,t){
  const red=w.red;
  for(let i=0;i<w.sparks.length;i++){
    const [x,y,z,p]=w.sparks[i];
    let a=sin(t*z*1.6+p+sin(t*.49+x)*2);
    let u=x+z*28*sin(p+t*.56)+px*z*19;
    let v=y+z*17*cos(t*.38+p);
    if(y<410){
      g.globalAlpha=clamp(.24+a*.46);
      glyph(g,'+',x,y,w.bright,10);g.globalAlpha=1;
    }else if(a>-.36){
      const c=red?'#ff3e1a':(i%3?'#ffe386':'#7cfaff');
      if(z>.63)glow(g,u,v,19*z,c,.36*(a+.36));
      g.globalAlpha=clamp((a+.36)*.9);
      glyph(g,i%4?'*':'+',u,v,c,floor(6+z*6));g.globalAlpha=1;
    }
  }
  for(const [x,y,h,speed] of w.drips){
    const len=(t*speed+x)%h;
    for(let i=0;i<len;i+=9){
      g.globalAlpha=.12+.62*i/h;
      glyph(g,code[(floor(t*3+i+x))%code.length],x,y+i,'#ff553a',10);
    }
    g.globalAlpha=1;
  }
}
function paint(g,w,t){
  const {bright,red}=w;
  g.drawImage(w.sky,0,0);
  g.drawImage(w.cloud,px*3+sin(t*.073)*53,py*2);
  // A flock crosses the moon.
  for(let j=0;j<13;j++){
    const u=((t*28+850-j*13)%2450)-70;
    const v=282+sin(j*3.1)*34+cos(t*.7+j)*6+sin(u*.005)*46;
    const wing=sin(t*5+j*3)*3;
    glyph(g,wing>0?'\\/':'/\\',u,v,w.dark,8+j%4);
  }
  g.save();g.translate(px*7,0);
  g.drawImage(w.city,0,0);
  if(red)singularity(g,t);
  for(const [x,y,s,c,p] of w.windows){
    const d=sin(t*1.5+p+sin(x*.01+t)*2);
    if(d>.59)glow(g,x,y,s*2.05,c,(d-.59)*.91);
    if(s>3&&sin(y*.08-t*1.6+x*.014)>.992)glyph(g,'+',x,y,bright,11);
  }
  for(let y=0;y<180;y+=3){
    const d=sin(y*11+t*2)*3+sin(y*.22-t*2.3)*5;
    g.drawImage(w.sea,0,y,W,3,d,627+y,W,3);
  }
  for(let j=0;j<125;j++){
    let x=C+sin(j*13.53)*500+12*sin(t+j),y=631+j%110;
    g.globalAlpha=clamp(.65*sin(t*2+j));rect(g,x,y,4+12*sin(j),1,j%2?w.hot:bright);
  }
  g.globalAlpha=1;
  g.restore();
  g.save();g.translate(px*19,py*6);
  meadow(g,w,t);wanderer(g,w,t);g.restore();
  atmosphere(g,w,t);
  // Local dropped packets are sparse and short. Most of the scene stays anchored.
  const rate=red?1.15:.57;
  for(let i=0;i<(red?6:3);i++){
    const q=t*rate+i*.322,life=q%1;
    if(life>.18)continue;
    const r=randomStream(seed+i*1063+floor(q)*7087);
    const x=r(C-440,C+405),y=r(220,780),a=sin(life*17);
    for(let k=0;k<6;k++){
      const len=r(12,117),v=y+r(-22,22),h=floor(r(1,8));
      g.drawImage(g.canvas,x,v,len,h,x+r(-20,21)*a,v,len,h);
      if(k%2)rect(g,x,v,len,1,red?'#ff221273':'#86f9ff55');
      glyph(g,pick(r,code),x+r(4,len),v,bright,9);
    }
  }
}
function render(g,t){
  paint(stage,sides[side],t);
  const a=stage.canvas;
  let frame=a;
  if(rift&&t>=rift.t){
    const u=clamp((t-rift.t)/2.65);
    const reach=rift.radius*(.5-.5*cos(u*Math.PI));
    paint(other,sides[1-side],t);
    const b=other.canvas,ctx=composite;
    ctx.drawImage(a,0,0);
    // Expand a pair of damaged read heads from the selected point. Regions
    // on opposite sides have their own geometry, weather and light sources.
    for(let y=0;y<H;y+=5){
      const r=randomStream(seed+y*301+floor(t*12));
      const dy=(y-rift.y)*.71;
      const wobble=(sin(y*.04+t*2)*24+sin(y*.107)*9+r(-12,12))*sin(u*Math.PI);
      const d=reach+wobble;
      if(d<abs(dy))continue;
      const h=sqrt(d*d-dy*dy);
      const x0=max(0,floor(rift.x-h)),x1=min(W,Math.ceil(rift.x+h));
      if(x0<x1)ctx.drawImage(b,x0,y,x1-x0,5,x0,y,x1-x0,5);
      for(const s of [-1,1]){
        const x=rift.x+s*h;
        if(x<0||x>W)continue;
        const len=r(8,80);
        ctx.drawImage(r()<.6?a:b,x-len*.5+r(-76,76),y,len,5,x-len*.5,y,len,5);
        if(r()<.65)rect(ctx,x-len*.4,y,len,1,r()>.46?'#fb381b':'#9bffff');
        for(let j=0;j<5;j++)glyph(ctx,pick(r,code),x+r(-50,50),y,r()<.5?'#ff5124':'#afffff',10);
      }
    }
    frame=ctx.canvas;
  }
  const {width,height}=g.canvas;
  const scale=max(width/(W-70),height/H)*zoom;
  const ox=clamp(width/2-(C+panX)*scale,width-W*scale,0);
  const oy=clamp(height/2-(H*.5+panY)*scale,height-H*scale,0);
  g.drawImage(frame,ox,oy,W*scale,H*scale);
  const vignette=g.createRadialGradient(width/2,height*.48,min(width,height)*.24,width/2,height*.48,Math.hypot(width,height)*.525);
  vignette.addColorStop(0,'#00020700');vignette.addColorStop(1,'#00030bc9');
  rect(g,0,0,width,height,vignette);
  if(hand)unthread(g);
  return {scale,ox,oy};
}
let camera,last=0;
let hand=null,holdTimer,holdClock=0;
function grab(x,y){
  hand={x,y,power:0,held:true};
  view.style.cursor='grabbing';
}
function drop(){
  clearTimeout(holdTimer);
  if(hand)hand.held=false;
  view.style.cursor='';
  drag=null;
}
// Pressing into the scene unthreads a patch into a circulating alphabet.
// Only this temporary lens is redrawn over the frame, leaving the seed intact.
function unthread(g){
  const k=hand.power;
  const x=hand.x*g.canvas.width,y=hand.y*g.canvas.height;
  const scale=min(g.canvas.width/760,g.canvas.height/825);
  const c=side?'#ff643a':'#96eaff';
  const r=randomStream(seed+28);
  g.save();g.translate(x,y);g.scale(scale,scale);
  const radius=136*sqrt(k);
  for(let j=-floor(radius/6);j<=radius/6;j++){
    const y0=j*6;
    const dx=sqrt(radius**2-y0**2);
    const shift=k*(9*sin(j*77+holdClock*4)+r(-4,4));
    rect(g,-dx+shift,y0,2*dx,6,'#02040ce8');
    if(r()<.4)rect(g,shift+(j%2?dx:-dx)-11,y0,21,1,c);
  }
  for(let i=0;i<580;i++){
    const a=r(0,TAU),v=r(.05,1);
    const u=a+holdClock*(.19+v*.54);
    const distance=radius*(.21+v*.92+.095*cos(5*u+holdClock*2));
    const dx=cos(u)*distance;
    const y0=sin(u)*distance;
    g.globalAlpha=k*(.28+v*.68);
    glyph(g,code[(i+floor(holdClock*2.7))%code.length],dx,y0,
      i%8===0?(side?'#74edff':'#ff6238'):c,i%7?10:15);
  }
  g.globalAlpha=k;
  glyph(g,'{ + }',0,0,'#ffffff',14);
  g.restore();
}
function draw(){camera=render(screenCtx,time)}
function resize(){
  let ratio=min(devicePixelRatio,2,2160/innerWidth,1500/innerHeight);
  view.width=Math.round(innerWidth*ratio);view.height=Math.round(innerHeight*ratio);draw();
}
function tick(now){
  if(!busy&&now-last>=30){
    let dt=min(.16,(now-last)/1000);
    last=now;
    const touched=!!hand;
    if(hand){
      holdClock+=dt;
      hand.power=clamp(hand.power+dt*(hand.held?2.3:-1.55));
      if(hand.power===0&&!hand.held)hand=null;
    }
    if(playing){
      time+=dt;
      px=mix(px,mx,.09);py=mix(py,my,.09);
      if(rift&&time-rift.t>2.65){side=1-side;rift=null;statusUI()}
    }
    if(playing||touched)draw();
  }
  requestAnimationFrame(tick);
}
function statusUI(){
  $('phase').textContent=rift?'··  SIGNAL LOST':side?'02  BLACK SUN':'01  MOONRISE';
  $('tear').lastChild.textContent=side?'Return':'Rift';
  document.querySelector('aside').innerHTML=(side?'CLICK TO RETURN':'CLICK TO OPEN A RIFT')+'<br>HOLD TO UNRAVEL · SCROLL TO ZOOM';
  document.documentElement.style.setProperty('--lit',side?'#ff765e':'#adf2ff');
  $('play').innerHTML=playing?'<svg viewBox="0 0 24 24"><path d="M9 5v14m6-14v14" stroke-width="3"/></svg>':'<svg viewBox="0 0 24 24"><path d="M6 4v16l13-8z" fill="currentColor"/></svg>';
  $('play').setAttribute('aria-label',playing?'Pause':'Play');
}
function fracture(x=C+39,y=379){
  if(rift||busy)return;
  sides[1]??=world(seed,true);
  last=performance.now();playing=true;
  rift={x,y,t:time,radius:Math.hypot(max(W-x,x),max(H-y,y))+15};
  statusUI();chime();
}
function next(){
  if(busy)return;
  seed=Math.floor(Math.random()*9000+1000);
  rift=null;time=0;setup();
  let url=new URL(location.href);url.searchParams.set('seed',seed);
  if(location.protocol!=='file:')history.replaceState(null,'',url);
  draw();statusUI();
}
$('tear').onclick=()=>fracture();
$('next').onclick=next;
$('play').onclick=()=>{playing=!playing;statusUI()};
function clean(){
  for(const el of document.querySelectorAll('header,footer,#show'))el.hidden=!el.hidden;
  $('exports').hidden=true;$('save').setAttribute('aria-expanded','false');
}
$('hide').onclick=$('show').onclick=clean;
let drag;
view.onpointerdown=e=>{
  if(busy||!e.isPrimary||e.button!==0)return;
  drag={x:e.clientX,y:e.clientY,a:panX,b:panY};
  holdTimer=setTimeout(()=>{
    if(!drag||busy)return;
    drag.held=true;
    grab(drag.x/innerWidth,drag.y/innerHeight);
  },270);
  view.setPointerCapture(e.pointerId);
};
view.onpointermove=e=>{
  if(busy)return;
  mx=1-2*e.clientX/innerWidth;my=1-2*e.clientY/innerHeight;
  if(drag?.held){
    hand.x=e.clientX/innerWidth;hand.y=e.clientY/innerHeight;return;
  }
  if(drag){
    if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;
    clearTimeout(holdTimer);
    const k=view.width/innerWidth/camera.scale;
    panX=clamp(drag.a-(e.clientX-drag.x)*k,-C+innerWidth*k/2,C-innerWidth*k/2);
    panY=clamp(drag.b-(e.clientY-drag.y)*k,-500+innerHeight*k/2,500-innerHeight*k/2);
    if(!playing)draw();
  }
};
view.onpointercancel=drop;
view.oncontextmenu=e=>e.preventDefault();
window.addEventListener('blur',drop);
view.onpointerup=e=>{
  if(drag&&!drag.held&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6){
    fracture((e.clientX*view.width/innerWidth-camera.ox)/camera.scale,(e.clientY*view.height/innerHeight-camera.oy)/camera.scale);
  }
  drop();
};
view.onwheel=e=>{
  e.preventDefault();if(busy)return;
  const x=e.clientX*view.width/innerWidth,y=e.clientY*view.height/innerHeight;
  const next=clamp(zoom*exp(-e.deltaY*.0011),1,3.8);
  const scale=camera.scale*next/zoom;
  const dx=C-view.width/2/scale,dy=500-view.height/2/scale;
  panX=next===1?0:clamp((x-camera.ox)/camera.scale-C+(view.width/2-x)/scale,-dx,dx);
  panY=next===1?0:clamp((y-camera.oy)/camera.scale-500+(view.height/2-y)/scale,-dy,dy);
  zoom=next;draw();
};
window.onkeydown=e=>{
  if(busy||e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;
  const id=({' ':'play',h:'hide',f:'tear',n:'next',m:'sound'})[e.key.toLowerCase()];
  if(id){e.preventDefault();$(id).click()}
  if(e.key==='Escape'){
    if($('show').hidden===false)clean();
    zoom=1;panX=panY=0;draw();
  }
};
window.onresize=resize;
setup();resize();statusUI();requestAnimationFrame(tick);


// A rotating cage of orbital glyphs. Depth controls size and luminance.
function singularity(g,t){
  const pulse=pow(max(0,cos(t*3.05)),14)+.46*pow(max(0,cos(t*3.05-.89)),24);
  const x=C+39,y=291;
  glow(g,x,y,110+pulse*33,'#fa1705',.44+pulse*.26);
  for(let j=0;j<3;j++){
    const angle=t*.32+TAU*j/3;
    for(let i=0;i<68;i++){
      const a=i/68*TAU+t*.51;
      const z=sin(a)*.89;
      const u=cos(a)*(72+pulse*8),v=sin(a)*29;
      glyph(g,code[(i+j*3)%code.length],x+u*cos(angle)-v*sin(angle),y+u*sin(angle)+v*cos(angle),
        color([104,13,16],[255,155,83],.51+z*.55),floor(9+z*2));
    }
  }
  for(let j=-52;j<56;j++){
    const d=j*4;
    glyph(g,abs(d)<37?'#':'|',x,y+d,j%5===0?'#ffe9b7':'#ff6238',10);
    if(abs(d)<41){
      const a=(41-abs(d))*(.46+.12*pulse);
      for(let k=-a;k<=a;k+=4)glyph(g,abs(k)>a-4?'@':'+',x+k,y+d,k>0?'#fff5b9':'#ff9b52',9);
    }
  }
  glow(g,x,y,33+pulse*21,'#ffb541',.58);
}

// Original ambient score. No samples or network requests.
let audio,master,voices=[],bellTimer;
function chime(){
  if(!audio||audio.state!=='running')return;
  const now=audio.currentTime;
  const dark=rift?1-side:side;
  voices.forEach(([o,f],i)=>{
    o.frequency.setTargetAtTime(f*(dark?[.75,.75,.794,.75,.708][i]:1),now,.54);
  });
  const series=dark?[146.83,155.56,220,293.66]:[293.66,440,587.33,659.26,880];
  const base=series[floor(Math.random()*series.length)];
  [1,2.005,3.012].forEach((ratio,i)=>{
    const o=audio.createOscillator(),gain=audio.createGain();
    const start=now+i*.042;
    o.frequency.value=base*ratio;
    gain.gain.setValueAtTime(0,start);
    gain.gain.linearRampToValueAtTime(.055/(i+1),start+.09);
    gain.gain.exponentialRampToValueAtTime(.0001,start+5.8);
    o.connect(gain).connect(master);o.start(start);o.stop(start+6);
  });
  if(rift){
    const o=audio.createOscillator(),gain=audio.createGain();
    o.frequency.setValueAtTime(dark?145:48,now);o.frequency.exponentialRampToValueAtTime(dark?38:164,now+2.6);
    gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.21,now+.68);
    gain.gain.exponentialRampToValueAtTime(.001,now+2.8);
    o.connect(gain).connect(master);o.start();o.stop(now+3);
  }
}
$('sound').onclick=async()=>{
  if(!audio){
    audio=new AudioContext();master=audio.createGain();master.gain.value=.45;master.connect(audio.destination);
    [73.416,110.12,146.83,147.2,220.12].forEach((f,i)=>{
      const o=audio.createOscillator(),gain=audio.createGain();
      const lfo=audio.createOscillator(),depth=audio.createGain();
      lfo.frequency.value=.043+i*.013;depth.gain.value=.023;gain.gain.value=.051;
      lfo.connect(depth).connect(gain.gain);lfo.start();
      o.frequency.value=f;o.connect(gain).connect(master);o.start();voices.push([o,f]);
    });
  }
  if($('sound').getAttribute('aria-pressed')==='true'){
    clearInterval(bellTimer);await audio.suspend();
  }else{
    await audio.resume();chime();
    bellTimer=setInterval(()=>{if(playing&&!document.hidden)chime()},5300);
  }
  $('sound').setAttribute('aria-pressed',String(audio.state==='running'));
};
