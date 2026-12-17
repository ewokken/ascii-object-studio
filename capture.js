"use strict";

// GIF89a with one shared colour palette for every frame.
function gifWriter(width,height,palette) {
  const chunks = [];
  const word = n => [n & 255, n >> 8];
  const bytes = (...values) => chunks.push(Uint8Array.from(values));
  const ascii = text => chunks.push(new TextEncoder().encode(text));
  ascii("GIF89a");
  bytes(...word(width), ...word(height), 247, 16, 0);
  chunks.push(palette);
  bytes(33, 255, 11);
  ascii("NETSCAPE2.0");
  bytes(3, 1, 0, 0, 0);

  function frame(pixels, delay) {
    bytes(33, 249, 4, 4, ...word(delay), 0, 0);
    bytes(44, 0, 0, 0, 0, ...word(width), ...word(height), 0, 8);
    // Reset the LZW dictionary before a tenth bit is needed.
    const data = new Uint8Array(width * height * 2 + 16);
    let used = 0, bits = 0, buffer = 0;
    function write(code) {
      buffer |= code << bits;
      bits += 9;
      while (bits >= 8) {
        data[used++] = buffer & 255;
        buffer >>>= 8;
        bits -= 8;
      }
    }
    const dict = new Map();
    write(256);
    let prefix = pixels[0];
    for (let i = 1; i < pixels.length; i++) {
      const value = pixels[i];
      const key = prefix * 256 + value;
      const found = dict.get(key);
      if (found !== undefined) {
        prefix = found;
        continue;
      }
      write(prefix);
      if (dict.size === 250) {
        write(256);
        dict.clear();
      } else dict.set(key, 258 + dict.size);
      prefix = value;
    }
    write(prefix);
    write(257);
    if (bits) data[used++] = buffer;
    const blocks = new Uint8Array(used + Math.ceil(used / 255) + 1);
    let offset = 0;
    for (let i = 0; i < used; i += 255) {
      const count = Math.min(255, used - i);
      blocks[offset++] = count;
      blocks.set(data.subarray(i, i + count), offset);
      offset += count;
    }
    chunks.push(blocks);
  }
  return { frame, finish: () => new Blob([...chunks, Uint8Array.of(59)], {type:"image/gif"}) };
}

// Median cut with equal weight per occupied colour bin, to protect small
// highlights in a dark image. A single lookup table prevents palette flicker.
function indexColors(samples){
  const rgb=i=>[(i>>10)*8+4,((i>>5)&31)*8+4,(i&31)*8+4];
  const key=(a,i)=>((a[i]>>3)<<10)|((a[i+1]>>3)<<5)|(a[i+2]>>3);
  const bins=new Set();
  for(const a of samples)for(let i=0;i<a.length;i+=4)bins.add(key(a,i));
  const palette=new Uint8Array(768);
  let count=0;
  function cut(part,depth){
    if(depth===8||part.length<2){
      for(let j=0;j<3;j++)palette[3*count+j]=Math.round(part.reduce((s,p)=>s+p[j],0)/part.length);
      count++;return;
    }
    const ranges=[0,1,2].map(j=>{
      let lo=256,hi=0;
      for(const p of part){lo=min(lo,p[j]);hi=max(hi,p[j])}
      return hi-lo;
    });
    const axis=ranges.indexOf(max(...ranges));part.sort((a,b)=>a[axis]-b[axis]);
    const n=part.length>>1;
    cut(part.slice(0,n),depth+1);cut(part.slice(n),depth+1);
  }
  cut(Array.from(bins,rgb),0);
  const table=new Int16Array(32768).fill(-1);
  const pixels=new Uint8Array(samples[0].length/4);
  function convert(a){
    for(let i=0;i<a.length;i+=4){
      const code=key(a,i);
      if(table[code]===-1){
        const [r,g,b]=rgb(code);
        let best=Infinity;
        for(let j=0;j<count;j++){
          const d=(palette[j*3]-r)**2+(palette[j*3+1]-g)**2+(palette[j*3+2]-b)**2;
          if(d<best){best=d;table[code]=j}
        }
      }
      pixels[i>>2]=table[code];
    }
    return pixels;
  }
  return {palette,convert};
}
function download(blob,ext){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);
  link.download='Crossing-'+seed+'-'+Date.now()+'.'+ext;
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
const menu=$('exports'),notice=document.querySelector('output');
function toggleMenu(show){
  menu.hidden=!show;
  $('save').setAttribute('aria-expanded',String(show));
}
$('save').onclick=()=>toggleMenu(menu.hidden);
document.addEventListener('pointerdown',e=>{
  if(!menu.contains(e.target)&&!$('save').contains(e.target))toggleMenu(false);
});
$('png').onclick=()=>{
  toggleMenu(false);
  view.toBlob(b=>download(b,'png'));
};
async function capture(change){
  if(busy||generating)return;
  toggleMenu(false);busy=true;
  const before={side,rift,actors},point=cursorPoint();
  const fps=12,frames=5*fps;
  const scale=min(1,900/max(view.width,view.height));
  const w=Math.round(view.width*scale),h=Math.round(view.height*scale);
  const g=layer(w,h);
  const targets=document.querySelectorAll('header,footer,#show');
  targets.forEach(el=>el.inert=true);
  notice.hidden=false;notice.textContent='GIF 0%';
  try{
    await new Promise(resolve=>setTimeout(resolve,35));
    if(change){
      sides[1]??=world(map,true);
      rift=makeRift(sides[side].focus,52,time+.65);
    }
    let elapsed=0;
    function rewind(){
      elapsed=0;actors=structuredClone(before.actors);
    }
    rewind();
    function sample(offset){
      while(elapsed<offset){
        const dt=min(1/60,offset-elapsed);
        advance(map,actors,point,dt,weather,!!side,time+elapsed);elapsed+=dt;
      }
      const t=time+offset;
      if(rift&&t-rift.t>=2.65){side=1-side;rift=null}
      render(g,t);
      return g.getImageData(0,0,w,h).data;
    }
    const event=rift;
    const colors=indexColors([sample(0),sample(1.7),sample(4.5)]);
    side=before.side;rift=event;rewind();
    const gif=gifWriter(w,h,colors.palette);
    for(let i=0;i<frames;i++){
      const delay=Math.round((i+1)*100/fps)-Math.round(i*100/fps);
      gif.frame(colors.convert(sample(i/fps)),delay);
      notice.textContent='GIF '+Math.round(100*(i+1)/frames)+'%';
      await new Promise(resolve=>setTimeout(resolve,1));
    }
    download(gif.finish(),'gif');
    notice.hidden=true;
  }catch(error){
    console.error(error);notice.textContent='GIF failed · Try PNG';
    setTimeout(()=>notice.hidden=true,3200);
  }finally{
    side=before.side;rift=before.rift;actors=before.actors;busy=false;
    targets.forEach(el=>el.inert=false);draw();
  }
}
$('gif').onclick=()=>capture(false);
$('event').onclick=()=>capture(true);
