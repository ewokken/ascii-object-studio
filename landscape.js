"use strict";
// Logical coordinates. Distant planes extend past the edges for camera motion.
const W=2160,H=1000,C=W/2,TAU=Math.PI*2;
const {sin,cos,abs,min,max,floor,pow,sqrt,exp}=Math;
const clamp=(v,l=0,h=1)=>max(l,min(h,v)),mix=(a,b,k)=>a+(b-a)*k;
function randomStream(n){
  return (a=0,b=1)=>{
    n=(Math.imul(1664525,n)+1013904223)>>>0;
    return mix(a,b,n/4294967296);
  };
}
function layer(w=W,h=H){
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  const g=c.getContext('2d');g.textBaseline='middle';g.textAlign='center';
  return g;
}
function color(a,b,q){
  q=clamp(q);
  return 'rgb('+floor(mix(a[0],b[0],q))+','+floor(mix(a[1],b[1],q))+','+floor(mix(a[2],b[2],q))+')';
}
function glow(g,x,y,r,c,a=1){
  const v=g.createRadialGradient(x,y,0,x,y,r);
  v.addColorStop(0,c);v.addColorStop(1,c.slice(0,7)+'00');
  g.globalAlpha=a;g.fillStyle=v;g.fillRect(x-r,y-r,2*r,2*r);g.globalAlpha=1;
}
function rect(g,x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h)}
function poly(g,p,c){
  g.beginPath();for(let i=0;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);
  g.closePath();g.fillStyle=c;g.fill();
}
function gradient(g,y,h,...colors){
  const a=g.createLinearGradient(0,y,0,y+h);
  colors.forEach((v,i)=>a.addColorStop(i/(colors.length-1),v));
  rect(g,0,y,W,h,a);
}
function glyph(g,s,x,y,c,size=8){
  const f=size+'px monospace';
  if(g.font!==f)g.font=f;
  g.fillStyle=c;g.fillText(s,x,y);
}
function noiseField(seed){
  const r=randomStream(seed),v=Float32Array.from({length:65536},()=>r());
  const at=(i,j)=>v[(i&255)+((j&255)<<8)];
  return (x,y)=>{
    const i=floor(x),j=floor(y);x-=i;y-=j;
    x=x*x*(3-2*x);y=y*y*(3-2*y);
    return mix(mix(at(i,j),at(i+1,j),x),mix(at(i,j+1),at(i+1,j+1),x),y);
  };
}
const stars='.:+*',code='01#@;|/\\><%{}',stone='.+:=#%*M';
function pick(r,s){return s[floor(r()*s.length)]}
function world(seed,red){
  const noise=noiseField(seed),r=randomStream(seed);
  const dark=red?'#0c050c':'#030814',mid=red?'#67152b':'#244675',bright=red?'#ff3b19':'#a2e8ff',hot=red?'#ffd59a':'#fff4c4';
  const blue=red?[247,52,36]:[130,202,255],black=red?[20,3,11]:[4,10,26],white=red?[255,192,132]:[225,249,255];
  const tint=k=>color(black,blue,k);
  const sky=layer(W,650),cloud=layer(W,630),land=layer(W,430);
  let city=layer(W,640);
  const windows=[],drips=[],flowers=[];
  const mx=red?C+39:C+75,my=red?291:312,rad=173;
  gradient(sky,0,625,dark,red?'#340b21':'#0a1c49',red?'#aa2322':'#3165a2',red?'#fa6d38':'#94d7ef');
  glow(sky,mx,my,600,bright,.53);
  glow(sky,mx,my,310,red?'#ff280c':'#bcf4ff',.85);
  // A sky of pinpricks and sparse larger navigation stars.
  for(let i=0;i<3200;i++){
    let x=r(0,W),y=r(0,530),k=r();
    sky.globalAlpha=r(.1,.75);
    if(k<.82)rect(sky,x,y,r(.5,2),1.2,'#e1eeff');
    else glyph(sky,pick(r,stars),x,y,'#ffffff',floor(r(6,14)));
    if(k>.992){
      glow(sky,x,y,15,bright,.45);
      rect(sky,x-7,y,14,1,'#ffffffa0');rect(sky,x,y-9,1,18,'#ffffffa0');
    }
  }
  sky.globalAlpha=1;
  for(const size of [rad+17,rad+46,rad+48,rad+86]){
    for(let i=0;i<430;i++){
      const a=i/430*TAU;
      if(size>rad+46&&sin(a*7)<.52)continue;
      glyph(sky,i%5?'·':'+',mx+size*cos(a),my+size*sin(a),'#fff9e264',i%5?7:10);
    }
  }
  // Lunar surface. Characters follow the limb, with missing scanlines in eclipse.
  sky.beginPath();sky.arc(mx,my,rad,0,TAU);sky.fillStyle=red?'#220614':'#bde7f5';sky.fill();
  for(let y=-rad;y<=rad;y+=6){
    let shift=red&&r()<.12?r(-36,36):0;
    for(let x=-rad;x<=rad;x+=4){
      const d=Math.hypot(x,y)/rad;
      if(d>1.015)continue;
      const n=noise(x/49,y/42)*.65+noise(x/17,y/14)*.35;
      let c=red?color([9,0,8],[255,51,10],.18*n+pow(d,20)):color([83,142,191],[255,255,247],n*1.3+.16);
      glyph(sky,pick(r,'MW%#*+'),mx+x+shift,my+y,c,8);
      if(d>.974)glyph(sky,'@',mx+x+shift,my+y,red?'#ffac4a':'#ffffff',9);
    }
  }
  if(red){
    for(let i=0;i<95;i++){
      const x=r(-rad,rad),y=my-sqrt(rad*rad-x*x);
      if(abs(x)<77)continue;
      drips.push([mx+x,y,r(20,210),r(5,35)]);
    }
  }
  // Wind-sheared cloud banks, built directly from layered noise fields.
  for(let y=0;y<590;y+=6){
    for(let x=0;x<W;x+=4){
      let u=x+y*.7,v=y+28*sin(x*.006)+20*noise(x/150,y/120);
      const n=.49*noise(u/315,v/94)+.29*noise(u/115,v/33)+.15*noise(u/48,v/14)+.07*r();
      const f=clamp((abs(x-mx)-100)/350);
      const density=clamp((n-.51+.08*f)*5)*(0.28+.72*f);
      if(density<.05)continue;
      let a=clamp((n-.46)*2.5);
      cloud.globalAlpha=density*.83;
      rect(cloud,x-2,y-3,4,6,tint(.1+a*.46));
      glyph(cloud,pick(r,'-=~+*#%'),x,y,tint(.46+a*.64),8);
    }
  }
  cloud.globalAlpha=1;
  const rock=(g,x,y,w,h,fog)=>{
    const cols=floor(w/4);
    for(let i=0;i<cols;i++){
      let u=i/cols,x0=x+i*4;
      const top=y-h*(1-.98*pow(abs(2*u-1),3))*(.82+.25*noise(i/9,x));
      const b=fog+noise(i/4,y)*.17;
      rect(g,x0,top,4,y-top+1,tint(b*.65));
      for(let j=top;j<y;j+=7){
        glyph(g,pick(r,'|!1V#M:'),x0+2,j,tint(b*(.75+noise(i/6,j/30)*1.6)*r(.45,1.3)),9);
      }
    }
  };
  function pine(g,x,y,h,c){
    rect(g,x,y-h,1,h,c);
    for(let k=0;k<h;k+=3.8){
      const w=k*r(.085,.245);
      rect(g,x-w,y-h+k,2*w,4,c);
      glyph(g,'/',x-w,y-h+k,c,9);glyph(g,'\\',x+w,y-h+k,c,9);
    }
  }
  // Successive ridgelines with receding aerial perspective.
  for(let k=0;k<4;k++){
    for(let x=0;x<W;x+=4){
      let m=clamp(abs(x-C)/780),h=595+k*9-m*(364-70*k);
      for(let z=0;z<6;z++)h+=(noise(x/(220>>z),k*17+2)-.5)*(270>>z)*(.42+m);
      const base=.59-.145*k;
      rect(city,x,h,4,638-h,tint(base));
      for(let y=h;y<630;y+=7){
        const e=noise(x/44+y/72,y/90)*.55+noise(x/16,y/24)*.22+r()*.22;
        if(e>.34)glyph(city,pick(r,'/;:+=M%'),x+2,y,tint(base+(e-.37)*(.62-.1*k)),9);
      }
      if(k>=2&&r()<.56)pine(city,x,h+3,r(6,k===2?26:64)*(.35+m),tint(base*.85));
    }
  }
  // The viaduct enters the cliffs on both shores.
  for(let s of [-1,1]){
    for(let i=0;i<560;i+=4){
      const x=C+s*(516+i),h=594-min(120,i*.83)-48*noise(i/54,s);
      rect(city,x,h,4,638-h,tint(.038));
      if(i%8===0)pine(city,x,h+3,(12+62*noise(i/48,3))*(.55+noise(i/6,1)),dark);
    }
  }
  function lancet(x,y,w,h,c){
    poly(city,[x-w/2,y,x-w/2,y-h*.74,x,y-h,x+w/2,y-h*.74,x+w/2,y],c);
  }
  function light(x,y,w,h,on){
    lancet(x,y,w,h,dark);
    if(!on)return;
    const c=r()<.82?(red?'#ff3617':'#ffc675'):hot;
    lancet(x,y-1,w*.62,h*.87,c);
    if(h>12){
      rect(city,x-.6,y-h*.7,1.3,h*.69,mid);
      rect(city,x-w*.45,y-h*.38,w*.9,1.2,mid);
    }
    glow(city,x,y-h*.4,w*2.7,c,.28);
    windows.push([x,y-h*.4,w,c,r(0,TAU)]);
  }
  function tower(x,y,w,h,tip,lit,flag=false){
    const t=y-h,side=x-w/2;
    const shade=r(.03,.16);
    if(red&&h>72)drips.push([x,t-tip-r(30,140),tip+70,r(10,44)]);
    rect(city,side,t,w,h,tint(shade));
    for(let a=side;a<side+w;a+=4){
      const f=(a-side)/w;
      for(let b=t+4;b<y;b+=7){
        let e=(f<.22?.48:f<.62?.2:.05)+shade;
        glyph(city,pick(r,'|1:I#+.'),a+2,b,tint(e*r(.45,1.15)),9);
      }
    }
    for(let j=0;j<3;j++){
      const a=side+j*w*.49;
      rect(city,a-1,t,2,h,tint(.34-j*.09));
      if(w>28)rect(city,a-2,t+3,4,4,dark);
    }
    if(tip>0){
      poly(city,[side-w*.12,t,x,t-tip,side+w*1.12,t],dark);
      for(let b=t;b>t-tip;b-=6){
        const l=(b-t+tip)/tip*w*.61;
        for(let a=-l;a<l;a+=4)glyph(city,a<0?'/':'\\',x+a,b,tint((a<0?.42:.16)*r(.35,1.24)),8);
        if(w>30&&b<t-tip*.25&&floor((t-b)/6)%5===0)rect(city,x-l-2,b,2*l+4,2,mid);
      }
      rect(city,x-.8,t-tip-12,1.6,17,dark);
      glyph(city,'+',x,t-tip-7,dark,14);
      if(flag){
        poly(city,[x,t-tip-11,x-13,t-tip-13,x-32,t-tip-6,x-17,t-tip-6,x,t-tip],red?'#f82713':'#9f213c');
      }
    }else{
      for(let a=side;a<side+w;a+=6)rect(city,a,t-5,3.8,6,dark);
    }
    rect(city,side-3,t,w+6,3,dark);
    const step=clamp(w*.56,13,35);
    for(let b=t+step*.82;b<y;b+=step){
      rect(city,side-2,b+3,w+4,2,dark);
      const cols=max(1,floor(w/10));
      for(let j=0;j<cols;j++){
        light(side+w*(j+.5)/cols,b,min(w/cols*.53,7),step*r(.34,.7),r()<lit);
      }
    }
  }
  // Aqueduct and lamplit road to the gates.
  for(let x=C-534;x<C+515;x+=81){
    rect(city,x,553,82,16,dark);
    rect(city,x-2,547,84,3,mid);
    for(let j=0;j<82;j+=4){
      let h=60-sqrt(max(0,34*34-(j-40)**2))*1.6;
      rect(city,x+j,568,4,h,dark);
      for(let k=0;k<h+12;k+=7)glyph(city,pick(r,stone),x+j,556+k,tint(r(.04,.31)),8);
    }
    rect(city,x,535,2,19,dark);light(x,540,5,8,true);
  }
  const cx=C+39;
  rock(city,cx-282,633,589,125,.065);
  rock(city,cx-194,574,367,186,.14);
  const foothills=city;
  city=layer(W,636);
  for(let j=0;j<33;j++){
    const dx=r(-194,203),y=488+abs(dx)*.24;
    tower(cx+dx,y,r(14,32),r(29,128),r(23,105),.33);
  }
  const spire=(dx,top,w,tip,flag)=>tower(cx+dx,470,w,470-top,tip,.61,flag);
  spire(-93,337,36,89,true);spire(102,312,34,106,false);
  spire(-48,294,43,123,false);spire(47,286,38,100,true);
  spire(0,247,51,144,true);
  tower(cx,468,113,126,69,.15);
  for(let s of [-1,1]){
    spire(s*54,319,19,66,false);
    spire(s*77,389,25,57,false);
    for(let j=0;j<3;j++)light(cx+s*(11+12*j),445,10,36,true);
  }
  // Rose window with radial lettering.
  glow(city,cx,369,56,red?'#ff1000':'#ff9224',.58);
  for(let rad=3;rad<=29;rad+=4){
    for(let j=0;j<rad*1.6;j++){
      const a=j*TAU/floor(rad*1.6);
      glyph(city,rad>26?'#':'*',cx+rad*cos(a),369+rad*sin(a),rad>26?dark:(cos(a*9+rad*.28)>0?hot:'#eb6221'),8);
    }
  }
  const keep=city.canvas;
  city=foothills;
  if(!red)city.drawImage(keep,0,0);
  else{
    // An inverted citadel above, the two wings remaining on the island.
    city.save();city.translate(cx,257);city.scale(1.18,-.59);city.drawImage(keep,-cx,0);city.restore();
    for(let s of [-1,1]){
      city.drawImage(keep,cx+(s<0?-250:31),0,219,480,cx+(s<0?-321:102),151,219,355);
    }
    for(let j=0;j<90;j++){
      const x=cx+r(-280,280),y=r(10,151);
      if(r()<.7)rect(city,x,y,1,r(6,72),tint(r(.1,.84)));
    }
  }
  for(let i=0;i<85;i++){
    let dx=r(-260,259),y=468+abs(dx)*.32+i*.53;
    tower(cx+dx,y,r(12,39),r(13,44),r(10,48),.43);
  }
  for(let s of [-1,1])tower(cx+40*s,543,32,63,54,.56,true);
  tower(cx,545,53,60,0,.68);
  light(cx,546,26,52,true);
  glow(city,cx,535,63,'#ff912a',.6);
  for(let j=0;j<85;j++){
    let s=r()<.5?-1:1,x=cx+s*r(89,308);
    pine(city,x,625-34*sin((x-cx)*.011)**2,r(20,107),dark);
  }
  // Detached fragments hang above the broken keep.
  if(red){
    for(let j=0;j<101;j++){
      const x=r(C-320,C+329),y=r(48,413),w=r(3,24);
      if(abs(x-cx)<60)continue;
      rect(city,x,y,w,r(1,8),dark);
      if(j%3===0)drips.push([x,y,r(20,124),r(12,58)]);
    }
    for(let i=0;i<22;i++){
      const y=floor(r(39,469)),h=floor(r(2,8)),d=r(-39,38);
      city.drawImage(city.canvas,cx-210,y,420,h,cx-210+d,y,420,h);
      city.clearRect(cx-230,y,460,1);
    }
  }
  // Water carries an inverted, fragmented copy of the actual skyline.
  const sea=layer(W,180);
  gradient(sea,0,180,tint(.62),mid,dark);
  for(let y=0;y<180;y++){
    sea.globalAlpha=.76-y*.002;
    sea.drawImage(city.canvas,0,628-y*2.7,W,3,r(-5,5)*(1+y/55),y,W,1);
  }
  for(let j=0;j<6200;j++){
    const x=r(0,W),y=r(0,177);
    sea.globalAlpha=r(.1,.75);
    if(abs(x-(cx-30+y*.33))<r(6,84))rect(sea,x,y,r(2,27),1.6,r()<.52?hot:bright);
    else glyph(sea,pick(r,'~-=.'),x,y,bright,9);
  }
  sea.globalAlpha=1;
  const hill=x=>744-112*pow(clamp(abs(x-C)/765),1.2)+19*sin(x/131)+12*noise(x/95,10);
  const trail=y=>C-98+72*sin((y-676)/55)+max(0,y-805)*.46;
  const grass=red?[252,34,32]:[56,172,166];
  land.translate(0,-570);
  for(let x=0;x<W;x+=4){
    const y=hill(x);
    rect(land,x,y,4,1010-y,dark);
    if(abs(x-C)>340&&r()<.32)pine(land,x,y+14,r(19,98)*(abs(x-C)/480),dark);
    for(let b=y;b<1010;b+=7){
      const f=clamp((b-y)/245),d=abs(x-trail(b));
      const k=noise(x/66,b/21)*.51+noise(x/11,b/8)*.21+r()*.28;
      const path=d<(b-734)*.52+12*k;
      if(path){
        glyph(land,pick(r,'-.+=:%'),x,b,tint((1-f*.78)*k*1.6),10);
      }else{
        const h=floor(7+7*f);
        glyph(land,pick(r,'/i;v!|1\\'),x,b,color(black,grass,k*k*(1.6-f*.85)),h);
      }
    }
  }
  for(let i=0;i<8500;i++){
    const x=r(0,W),y=hill(x)+r(-3,270),f=clamp((y-hill(x))/254);
    if(abs(x-trail(y))<max(0,y-734)*.47+r(-5,10))continue;
    const h=floor(r(6,15)*(1.1+f));
    glyph(land,pick(r,'/|!1\\'),x,y-h*.45,color(black,grass,r(.07,.58)*(1-f*.6)),h);
  }
  for(let i=0;i<2350;i++){
    const x=r(0,W),y=hill(x)+pow(r(),1.7)*355;
    const f=clamp((y-hill(x))/300);
    if(abs(x-trail(y))<max(0,y-741)*.62+26||abs(x-(C-132))<49&&y<853)continue;
    if(noise(x/97,y/64)<.27)continue;
    let size=(.95+pow(f,1.58)*15)*r(.46,1.42);
    const h=size*r(3.2,7.5)+r(1,14);
    if(size<2.8){
      glyph(land,pick(r,'+*.:x'),x,y-h,red?'#ff3e32':tint(r(.38,1.12)),floor(4+size*2));
    }else flowers.push({x,y,h,size,phase:r(0,TAU),type:floor(r(0,6))});
  }
  flowers.sort((a,b)=>a.y-b.y);
  const petals=Array.from({length:6},(_,i)=>{
    const g=layer(72,162);
    for(let j=0;j<8;j++){
      glyph(g,j<4?'|':'/',36-(j>3?(j-3)*2:0),42+j*14,red?'#bb142e':'#418074',18);
    }
    const count=i%2?9:12;
    for(let j=0;j<count;j++){
      let a=j/count*TAU+i;
      g.save();g.translate(36,34);g.scale(1,.54+.2*(i%3));g.rotate(a);
      let c=red?color([150,0,27],[255,76,45],r()):color([90,144,236],[244,255,255],r(.54,1));
      glyph(g,'@',0,12,c,20);glyph(g,pick(r,'WM%'),0,22,c,15);
      g.restore();
    }
    glyph(g,'@',36,34,red?'#21030b':'#ffd77b',20);glyph(g,'*',35,33,hot,11);
    return g.canvas;
  });
  const sparks=Array.from({length:360},()=>[r(0,W),r(64,990),r(.3,1),r(0,TAU)]);
  // Discard lights behind foreground buildings and trees.
  const data=city.getImageData(0,0,W,640).data;
  const visible=windows.filter(([x,y])=>data[(floor(y)*W+floor(x))*4]>174);
  return {sky:sky.canvas,cloud:cloud.canvas,city:city.canvas,sea:sea.canvas,land:land.canvas,
    red,dark,mid,hot,bright,tint,windows:visible,drips,flowers,petals,sparks,seed};
}

// Wind has a traveling front. Stems stay rooted as the flowers lean.
function meadow(g,w,t){
  g.drawImage(w.land,0,570);
  for(const p of w.flowers){
    const wind=sin(t*1.3+p.x*.008+p.y*.02)+.52*sin(t*2.4+p.x*.026+p.phase*.4);
    const shear=.16+.18*wind;
    const h=p.h;
    g.save();
    g.transform(1,0,shear,1,p.x,p.y);
    g.globalAlpha=.76+.24*sin(.018*p.x+p.phase*.22-t*1.43);
    g.drawImage(w.petals[p.type],-p.size*1.55,-h*1.267,p.size*3.1,h*1.267);
    g.restore();
  }
}
function wanderer(g,w,t){
  const r=randomStream(142),red=w.red;
  const fabric=red?[161,251,255]:[255,50,43],shadow=red?[3,30,51]:[65,2,23];
  const ink='#050514';
  g.save();g.translate(C-132,809);
  // Boots and staff.
  for(let s of [-1,1]){
    poly(g,[s*7-7,-50,s*7+6,-50,s*11+4,0,s*11-6,0],ink);
    glyph(g,'L',s*11,-4,ink,18);
  }
  for(let i=0;i<17;i++)glyph(g,'|',33+i*.58,-i*6,ink,13);
  glyph(g,'+',42,-100,w.hot,13);glow(g,42,-100,16,'#ffb62f',.7);
  poly(g,[0,-126,-12,-117,-14,-102,-21,-92,-25,-57,-39,-24,23,-23,27,-58,17,-96,12,-100,13,-115],ink);
  for(let j=0;j<22;j++){
    const y=-125+j*4.8;
    let width=j<6?6+sin(j*.55)*8:19+(j-6)*.73;
    const dx=j<6?2:-pow(j/21,2)*(10+4*sin(2*t));
    for(let x=-width;x<=width;x+=3.5){
      let f=(x+width)/(2*width);
      let v=j<6?.14+.48*abs(f*2-1):.28+.3*sin(f*19+j*.12)+r(0,.27);
      if(f>.9||j===6)v=1;
      glyph(g,pick(r,'M#@%/|'),dx+x,y+r(-1,1),color(shadow,fabric,v),8);
    }
  }
  for(let q=0;q<2;q++){
    for(let i=0;i<(q?32:47);i++){
      let a=i/46,y=-96+sin(a*9-t*3+q*.5)*(1+a*8)+a*(q?26:6);
      glyph(g,pick(r,'+~%#M'),-7-i*3,y,color(shadow,fabric,r(.62,1)),q?7:10);
      if(i<30&&!q)glyph(g,'#',-7-i*3,y+4,color(shadow,fabric,.65),8);
    }
  }
  g.restore();
}
