"use strict";
const $=id=>document.getElementById(id);
const view=$('view'), screenCtx=view.getContext('2d',{alpha:false});
let seed=Number(new URL(location.href).searchParams.get('seed'));
if(!Number.isInteger(seed)||seed<1||seed>999999)seed=7319;
let sides,side=0,time=0,playing=!matchMedia('(prefers-reduced-motion: reduce)').matches;
let zoom=1,panX=0,panY=0,busy=false,rift=null,hand=null,holdClock=0,drag=null;
let map,actors;
const keys=new Set();
function setup(){
  map=geography(seed);actors=population(map);
  sides=[world(map,false),world(map,true)];
  $('num').textContent=String(seed).padStart(4,'0');
}
function makeRift(x,y,start){
  return {x,y,t:start,radius:hypot(max(W-x,x)*cell,max(H-y,y))+5};
}
let camera,last=0;
function draw(){camera=render(screenCtx,time)}
function resize(){
  const ratio=clamp(max(devicePixelRatio||1,1400/innerHeight),1,min(2,sqrt(8500000/(innerWidth*innerHeight))));
  view.width=Math.round(innerWidth*ratio);view.height=Math.round(innerHeight*ratio);draw();
}
function keepInFrame(){
  if(!actors.hero.moving||!keys.size)return;
  const {w,h,sx,sy,ox,oy}=camera;
  const {x,y}=actors.hero;
  const u=(ox+x*sx)/w,v=(oy+(y-6)*sy)/h;
  const dx=C-w/(2*sx),dy=H/2-h/(2*sy);
  if(u<.11||u>.89)panX=clamp(x-C,-dx,dx);
  if(v<.18||v>.86)panY=clamp(y-6-H/2,-dy,dy);
}
function tick(now){
  if(!busy&&now-last>=27){
    const dt=clamp((now-last)/1000,0,.16);
    last=now;
    const touched=!!hand;
    if(hand){
      holdClock+=dt;
      hand.power=clamp(hand.power+dt*(hand.held?4:-2));
      if(hand.power===0&&!hand.held)hand=null;
    }
    if(playing){
      time+=dt;
      let left=dt;
      while(left>0){
        const step=min(left,1/60);
        advance(map,actors,keys,step);left-=step;
      }
      keepInFrame();
      if(rift&&time-rift.t>2.65){side=1-side;rift=null;statusUI()}
    }
    if(playing||touched)draw();
  }
  requestAnimationFrame(tick);
}
function statusUI(){
  $('phase').textContent=rift?'·· SIGNAL LOST':(side?'02 ECLIPSE':'01 MOONRISE')+' / '+districts[sides[side].type];
  $('tear').lastChild.textContent=side?'Return':'Rift';
  document.querySelector('aside').innerHTML=(side?'CLICK TO RETURN':'CLICK TO OPEN A RIFT')+'<br>HOLD TO UNRAVEL · SCROLL TO ZOOM<br>RIGHT DRAG TO PAN · WASD TO WALK';
  document.documentElement.style.setProperty('--lit',side?'#96f7eb':'#adf2ff');
  $('play').innerHTML=playing?'<svg viewBox="0 0 24 24"><path d="M9 5v14m6-14v14" stroke-width="3"/></svg>':'<svg viewBox="0 0 24 24"><path d="M6 4v16l13-8z" fill="currentColor"/></svg>';
  $('play').setAttribute('aria-label',playing?'Pause':'Play');
}
function fracture(x=sides[side].focus,y=52){
  if(rift||busy)return;
  last=performance.now();playing=true;
  rift=makeRift(x,y,time);statusUI();chime();
}
function next(){
  if(busy)return;
  const type=(indexOfSeed(seed)+1)%4;
  seed=1000+floor(Math.random()*2250)*4+(type+3)%4;
  zoom=1;panX=panY=0;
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
let holdTimer;
function grab(){
  if(!drag||busy||drag.pan||drag.held)return;
  drag.held=true;
  hand={x:drag.x/innerWidth,y:drag.y/innerHeight,power:.25,held:true};
  view.style.cursor='grabbing';draw();
}
function drop(){
  clearTimeout(holdTimer);
  if(hand)hand.held=false;
  view.style.cursor='';
  drag=null;
}
view.onpointerdown=e=>{
  if(busy||!e.isPrimary||drag)return;
  e.preventDefault();
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,a:panX,b:panY,
    pan:e.button!==0||e.shiftKey,held:false,start:performance.now()};
  view.setPointerCapture(e.pointerId);
  if(drag.pan)view.style.cursor='move';else holdTimer=setTimeout(grab,180);
};
view.onpointermove=e=>{
  if(!drag||e.pointerId!==drag.id||busy)return;
  drag.x=e.clientX;drag.y=e.clientY;
  if(drag.pan){
    const {w,h,sx,sy}=camera,dx=C-w/2/sx,dy=H/2-h/2/sy;
    panX=clamp(drag.a-(drag.x-drag.startX)/innerWidth*w/sx,-dx,dx);
    panY=clamp(drag.b-(drag.y-drag.startY)/innerHeight*h/sy,-dy,dy);
    if(!playing)draw();
  }else{
    if(hypot(drag.x-drag.startX,drag.y-drag.startY)>8)grab();
    if(drag.held){hand.x=drag.x/innerWidth;hand.y=drag.y/innerHeight}
  }
};
view.onpointercancel=view.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drop()};
view.oncontextmenu=e=>e.preventDefault();
window.addEventListener('blur',()=>{keys.clear();drop()});
view.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  if(!drag.held&&!drag.pan&&performance.now()-drag.start<180){
    fracture((e.clientX*view.width/innerWidth-camera.ox)/camera.sx,(e.clientY*view.height/innerHeight-camera.oy)/camera.sy);
  }
  drop();
};
view.onwheel=e=>{
  e.preventDefault();if(busy)return;
  const {w,h,sx,sy,ox,oy}=camera,x=e.clientX*w/innerWidth,y=e.clientY*h/innerHeight;
  const next=clamp(zoom*exp(-e.deltaY*.0011),1,6);
  const ax=sx*next/zoom,ay=sy*next/zoom;
  const dx=C-w/2/ax,dy=H/2-h/2/ay;
  panX=next===1?0:clamp((x-ox)/sx-C+(w/2-x)/ax,-dx,dx);
  panY=next===1?0:clamp((y-oy)/sy-H/2+(h/2-y)/ay,-dy,dy);
  zoom=next;draw();
};
window.addEventListener('keyup',e=>keys.delete(e.code));
window.onkeydown=e=>{
  if(!busy&&!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&/^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(e.code)){
    e.preventDefault();keys.add(e.code);
    if(!playing){playing=true;statusUI()}
    return;
  }
  if(busy||e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;
  const id=({Space:'play',KeyH:'hide',KeyF:'tear',KeyN:'next',KeyM:'sound'})[e.code];
  if(id){e.preventDefault();$(id).click()}
  if(e.key==='Escape'){
    if($('show').hidden===false)clean();
    zoom=1;panX=panY=0;drop();draw();
  }
};
window.onresize=resize;
setup();resize();statusUI();requestAnimationFrame(tick);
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
