"use strict";
const $=id=>document.getElementById(id);
const view=$('view'), screenCtx=view.getContext('2d',{alpha:false});
let seed=Number(new URL(location.href).searchParams.get('seed'));
if(!Number.isInteger(seed)||seed<1||seed>999999)seed=7319;
let sides,side=0,time=0,playing=!matchMedia('(prefers-reduced-motion: reduce)').matches;
let zoom=1,panX=0,panY=0,busy=false,rift=null,hand=null,holdClock=0,drag=null;
let map,actors,weather=0;
let dirty=false,settleTimer;
function cameraChanged(){
  refineAfter=performance.now()+140;dirty=true;
  clearTimeout(settleTimer);
  settleTimer=setTimeout(()=>{dirty=true},165);
}
function changeWeather(){
  if(busy)return;
  weather=(weather+1)%climates.length;
  $('weatherName').textContent=climates[weather];
  $('weather').dataset.mode=weather;
  $('weather').querySelector('svg').innerHTML=[
    '<circle cx="12" cy="12" r="4"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4M4 4l3 3m10 10 3 3M4 20l3-3M17 7l3-3"/>',
    '<path d="M6 14a4 4 0 0 1 0-8 6 6 0 0 1 11 1 3.5 3.5 0 1 1 1 7M7 16l-2 4m8-5-3 7m9-6-2 4"/>',
    '<path d="M3 8h11a3 3 0 1 0-3-3m-9 7h17a3 3 0 1 0-3-3M4 16h10a3 3 0 1 1-3 3"/>',
    '<path d="M12 21V3m-5 5 5-5 5 5M3 15l3-3 3 3m6 0 3-3 3 3"/>'
  ][weather];
  dirty=true;
}
$('weather').onclick=changeWeather;
const keys=new Set();
function setup(){
  map=geography(seed);actors=population(map);
  sides=[world(map,false),world(map,true)];
  texture(sides[1-side]);
  $('num').textContent=String(seed).padStart(4,'0');
}
function makeRift(x,y,start){
  return {x,y,t:start,radius:hypot(max(W-x,x)*cell,max(H-y,y))+5};
}
let camera,last=0;
function draw(){camera=render(screenCtx,time)}
function resize(){
  const ratio=min(max(1,devicePixelRatio||1),2,max(1,sqrt(3800000/(innerWidth*innerHeight))));
  view.width=Math.round(innerWidth*ratio);view.height=Math.round(innerHeight*ratio);draw();
}
function keepInFrame(){
  if(!actors.hero.moving||!keys.size)return;
  const {w,h,sx,sy,ox,oy}=camera;
  const [x,y]=project(actors.hero.x,deck,actors.hero.z);
  const u=(ox+x*sx)/w,v=(oy+(y-6)*sy)/h;
  const dx=C-w/(2*sx),dy=H/2-h/(2*sy);
  if(u<.11||u>.89)panX=clamp(x-C,-dx,dx);
  if(v<.18||v>.86)panY=clamp(y-6-H/2,-dy,dy);
}
function tick(now){
  if(!busy&&(now-last>=15||dirty)){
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
        advance(map,actors,keys,step,weather,!!side,time-left);left-=step;
      }
      keepInFrame();
      if(rift&&time-rift.t>2.65){side=1-side;rift=null;statusUI()}
    }
    if(playing||touched||dirty){dirty=false;draw()}
  }
  requestAnimationFrame(tick);
}
function statusUI(){
  $('phase').textContent=rift?'·· SIGNAL LOST':(side?'02 THE ABYSS':'01 MOONRISE')+' / '+districts[sides[side].type];
  $('tear').lastChild.textContent=side?'Return':'Rift';
  document.querySelector('aside').innerHTML=(side?'CLICK TO RETURN':'CLICK TO OPEN A RIFT')+'<br>HOLD TO UNRAVEL · SCROLL TO ZOOM<br>WASD TO WALK · P FOR WEATHER';
  document.documentElement.style.setProperty('--lit',side?'#c0ff71':'#adf2ff');
  $('play').innerHTML=playing?'<svg viewBox="0 0 24 24"><path d="M9 5v14m6-14v14" stroke-width="3"/></svg>':'<svg viewBox="0 0 24 24"><path d="M6 4v16l13-8z" fill="currentColor"/></svg>';
  $('play').setAttribute('aria-label',playing?'Pause':'Play');
}
function fracture(x=sides[side].focus,y=52){
  if(rift||busy)return;
  last=performance.now();playing=true;
  rift=makeRift(x,y,time);statusUI();chime();
}
// Build the next map off-thread, including both expensive static text layers.
// The source version imports the same modules as this page. The standalone
// build carries their inline text so it also works without a web server.
let generating=false;
function prepareSeed(value){
  if(typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined')return Promise.resolve(null);
  return new Promise(resolve=>{
    const source=['landscape','renderer'].map(name=>{
      const module=$(name+'-module');
      return module.src?'importScripts('+JSON.stringify(module.src)+');':module.textContent;
    }).join('\n')+`
      self.onmessage=({data})=>{
        const map=geography(data),sides=[world(map,false),world(map,true)];
        const images=sides.map(s=>texture(s).base.transferToImageBitmap());
        self.postMessage({sides,map,images},images);
      };
    `;
    const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
    let worker,timer;
    const finish=out=>{
      clearTimeout(timer);worker?.terminate();URL.revokeObjectURL(url);resolve(out);
    };
    try{
      worker=new Worker(url);
      timer=setTimeout(()=>finish(null),8000);
      worker.onerror=e=>{e.preventDefault();finish(null)};
      worker.onmessage=e=>finish(e.data);
      worker.postMessage(value);
    }catch{finish(null)}
  });
}
async function next(){
  if(busy||generating)return;
  generating=true;$('next').disabled=true;$('num').textContent='····';
  const type=(indexOfSeed(seed)+1)%4;
  const value=1000+floor(Math.random()*2250)*4+(type+3)%4;
  try{
    const built=await prepareSeed(value).catch(()=>null);
    drop();hand=null;rift=null;time=0;zoom=1;panX=panY=0;
    for(const s of sides)layers.get(s)?.base.close?.();
    seed=value;
    if(built){
      map=built.map;sides=built.sides;actors=population(map);
      sides.forEach((s,i)=>layers.set(s,{base:built.images[i]}));
    }else setup();
    const url=new URL(location.href);url.searchParams.set('seed',seed);
    if(location.protocol!=='file:')history.replaceState(null,'',url);
    draw();statusUI();
  }finally{
    generating=false;$('next').disabled=false;
    $('num').textContent=String(seed).padStart(4,'0');
  }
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
  if(drag?.pan)cameraChanged();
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
    cameraChanged();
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
  const {w,h,sx,sy,ox,oy}=cameraFor(screenCtx),x=e.clientX*w/innerWidth,y=e.clientY*h/innerHeight;
  const next=clamp(zoom*exp(-e.deltaY*.0011),1,6);
  const ax=sx*next/zoom,ay=sy*next/zoom;
  const dx=C-w/2/ax,dy=H/2-h/2/ay;
  panX=next===1?0:clamp((x-ox)/sx-C+(w/2-x)/ax,-dx,dx);
  panY=next===1?0:clamp((y-oy)/sy-H/2+(h/2-y)/ay,-dy,dy);
  zoom=next;cameraChanged();
};
window.addEventListener('keyup',e=>keys.delete(e.code));
window.onkeydown=e=>{
  if(!busy&&!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&/^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(e.code)){
    e.preventDefault();keys.add(e.code);
    if(!playing){playing=true;statusUI()}
    return;
  }
  if(busy||e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;
  const id=({Space:'play',KeyP:'weather',KeyH:'hide',KeyF:'tear',KeyN:'next',KeyM:'sound'})[e.code];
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
