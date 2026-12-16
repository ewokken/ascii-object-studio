"use strict";
const $=id=>document.getElementById(id);
const view=$('view'), screenCtx=view.getContext('2d',{alpha:false});
let seed=Number(new URL(location.href).searchParams.get('seed'));
if(!Number.isInteger(seed)||seed<1||seed>999999)seed=7319;
let sides,side=0,time=0,playing=!matchMedia('(prefers-reduced-motion: reduce)').matches;
let zoom=1,panX=0,panY=0,busy=false,rift=null,hand=null,holdClock=0,drag=null;
const palette=[[217,232,248],[255,64,52],[255,205,121],[87,185,158],[129,189,237],[123,238,255],[240,72,49]].map(rgb=>
  Array.from({length:16},(_,i)=>'rgb('+rgb.map(v=>round(4+v*(i/15)**.99)).join(',')+')'));
function setup(){
  sides=[world(seed,false),world(seed,true)];
  $('num').textContent=String(seed).padStart(4,'0');
}
function makeRift(x,y,start){
  return {x,y,t:start,radius:hypot(max(W-x,x)*cell,max(H-y,y))+5};
}
function cameraFor(g){
  const {width:w,height:h}=g.canvas;
  const sy=max(w/((W-2)*cell),h/H)*zoom,sx=sy*cell;
  const cx=clamp(C+panX,w/(2*sx),W-w/(2*sx));
  const cy=clamp(H/2+panY,h/(2*sy),H-h/(2*sy));
  return {w,h,sx,sy,ox:w/2-cx*sx,oy:h/2-cy*sy};
}
// Every zoom level requests a fresh native font size. Screen and GIF
// share the same world coordinates and the same character renderer.
function render(g,t){
  const cam=cameraFor(g),{sx,sy,ox,oy,w,h}=cam;
  g.fillStyle='#04070d';g.fillRect(0,0,w,h);
  g.font=Math.max(5,round(sy*1.11))+'px "DejaVu Sans Mono",Consolas,monospace';
  g.textAlign='center';g.textBaseline='middle';
  const base=sides[side],alt=sides[1-side];
  const progress=rift?clamp((t-rift.t)/2.65):0;
  const reach=rift?rift.radius*(.5-.5*cos(progress*Math.PI)):-1;
  const x0=max(0,floor(-ox/sx)-4),x1=min(W,Math.ceil((w-ox)/sx)+4);
  const y0=max(0,floor(-oy/sy)-3),y1=min(H,Math.ceil((h-oy)/sy)+3);
  const beat=pow(max(0,cos(t*3)),12);
  const lens=hand?min(h*.19,w*.24):0;
  const cycle=t*.65,burst=cycle%1,rand=randomStream(seed+floor(cycle)*9001);
  const bx=round(rand(C-47,C+45)),by=round(rand(18,65));
  const lights=[];
  let lastColor;
  function stamp(ch,x,y,col){
    if(lastColor!==col){g.fillStyle=lastColor=col}
    g.fillText(ch,round(x),round(y));
  }
  for(let row=y0;row<y1;row++){
    const shear=sin(73*row+floor(t*10));
    for(let col=x0;col<x1;col++){
      const index=row*W+col;
      let active=base,edge=false;
      if(progress>0){
        const d=hypot((col-rift.x)*cell,row-rift.y)-reach+shear*1.2;
        if(d<=0)active=alt;
        edge=abs(d)<1.9;
      }
      const p=active.cells[index];
      if(!p&&!edge)continue;
      let x=col+.5,y=row+.5,ch=p?.ch||'+',v=p?.v||12,ink=p?.ink||0;
      const a=p?.phase||0,red=active.red;
      switch(p?.mode){
        case 'star': v+=3*sin(t*.96+a);break;
        case 'spark':
          x+=1.35*sin(t*.73+a);y+=.72*cos(t*.62+a);
          v=9+6*sin(1.37*t+a);break;
        case 'moon':if(!red&&v<13)ink=4;break;
        case 'wind':x+=.25*sin(t*1.08+row*.34+col*.15);break;
        case 'wave':
          x+=.68*sin(row*5.7+t*1.85+col*.16);
          v+=2.6*sin(col*.32-row*12+t*1.4);
          if(!ink)ink=4;
          break;
        case 'lamp':v+=2*sin(1.46*t+a);break;
        case 'grass':case 'bloom':
          x+=.36*sin(t*1.6+col*.18+row*.08);
          if(p.mode==='grass')ink=3;
          else v+=2*sin(t+col*.2);
          break;
        case 'flag':y+=.37*sin(t*3+col*.83);break;
        case 'scarf': {
          const u=(active.hero-col)/21;
          y+=u*(1.7*sin(u*7-t*2.7)+1.2);break;
        }
        case 'cloak':if(red)ink=5;break;
        case 'fall':
          v+=5*sin(t*2-row*.51+col*.97);
          ch=code[(index+floor(t*2))%code.length];break;
        case 'pulse':v+=3*beat-2; x+=(col-active.focus)*beat*.23;break;
        case 'orbit':v+=4*sin(t*1.63+col*.32+row*.3);break;
        case 'tile':case 'wall':case 'rock':
          if(sin(a+t*.71)>.994)ch=code[(index+floor(t*1.25))%code.length];
          if(sin(t*1.35-row*.32+col*.12)>.984)v+=3;
          break;
      }
      if(red&&(ink===0||ink===4||ink===3)&&p?.mode!=='star'){ink=6;v+=2}
      if(edge){
        x+=shear*3.1;ch=code[(index+floor(t*9))%code.length];ink=col%3?5:1;v=15;
      }else if(burst<.15&&abs(row-by)<3&&abs(col-bx)<10){
        x+=shear*3*sin(burst*20);
        if(col%7===0){ch=pickCode(index,t);ink=red?5:1;v=14}
      }
      let u=ox+sx*x,b=oy+sy*y;
      // Displace the very same letters that form the surface; restore on release.
      if(hand){
        const dx=u-hand.x*w,dy=b-hand.y*h,d=hypot(dx,dy);
        if(d<lens){
          const k=(1-d/lens)*hand.power;
          const ang=Math.atan2(dy,dx)+k*(2.5+sin(holdClock+a)*.76);
          const rad=d+k*lens*(.76+.13*sin(a+holdClock*3));
          u=hand.x*w+cos(ang)*rad;b=hand.y*h+sin(ang)*rad;
          v+=k*9;if(k>.2)ink=red?5:1;
        }
      }
      if(p?.mode==='spark'&&v>8||ink===2&&v>12&&((index%4===0)||p?.mode==='lamp'&&ch==='*'))lights.push([u,b,p?.mode==='spark',ink]);
      stamp(ch,u,b,palette[ink][clamp(round(v),1,15)]);
    }
  }
  if(side&&!rift){
    const x=ox+(base.focus+.5)*sx,y=oy+31.5*sy;
    for(let i=0;i<42;i++){
      const a=i/42*TAU+t*.4;
      stamp(code[i%code.length],x+sy*(7.7+beat)*cos(a),y+sy*(2.5*sin(a)+3*cos(a)*sin(t*.72)),palette[1][round(10+5*cos(a))]);
    }
  }
  // Restrained light only on the luminous characters.
  g.save();
  for(const [x,y,spark,ink] of lights){
    const R=sy*(spark?1.95:1.55);
    const glow=g.createRadialGradient(x,y,0,x,y,R);
    glow.addColorStop(0,ink===5?'#5fdfff69':spark?'#ffc15740':'#ffb44748');glow.addColorStop(1,'#ff9b1800');
    g.fillStyle=glow;g.fillRect(x-R,y-R,2*R,2*R);
  }
  g.restore();
  if(hand){
    for(let i=0;i<27;i++){
      const a=TAU*i/27+holdClock*.46;
      stamp(i%3?'.':'+',hand.x*w+lens*hand.power*.93*cos(a),hand.y*h+lens*hand.power*.93*sin(a),palette[5][10]);
    }
  }
  return cam;
}
function pickCode(index,t){return code[(index+floor(t*11))%code.length]}
let camera,last=0;
function draw(){camera=render(screenCtx,time)}
function resize(){
  const ratio=min(devicePixelRatio||1,3);
  view.width=Math.round(innerWidth*ratio);view.height=Math.round(innerHeight*ratio);draw();
}
function tick(now){
  if(!busy&&now-last>=30){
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
      if(rift&&time-rift.t>2.65){side=1-side;rift=null;statusUI()}
    }
    if(playing||touched)draw();
  }
  requestAnimationFrame(tick);
}
function statusUI(){
  $('phase').textContent=rift?'·· SIGNAL LOST':(side?'02 ECLIPSE':'01 MOONRISE')+' / '+districts[sides[side].type];
  $('tear').lastChild.textContent=side?'Return':'Rift';
  document.querySelector('aside').innerHTML=(side?'CLICK TO RETURN':'CLICK TO OPEN A RIFT')+'<br>HOLD TO UNRAVEL · SCROLL TO ZOOM<br>RIGHT DRAG TO PAN';
  document.documentElement.style.setProperty('--lit',side?'#ff765e':'#adf2ff');
  $('play').innerHTML=playing?'<svg viewBox="0 0 24 24"><path d="M9 5v14m6-14v14" stroke-width="3"/></svg>':'<svg viewBox="0 0 24 24"><path d="M6 4v16l13-8z" fill="currentColor"/></svg>';
  $('play').setAttribute('aria-label',playing?'Pause':'Play');
}
function fracture(x=sides[side].focus,y=31){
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
window.addEventListener('blur',drop);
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
window.onkeydown=e=>{
  if(busy||e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;
  const id=({' ':'play',h:'hide',f:'tear',n:'next',m:'sound'})[e.key.toLowerCase()];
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
