"use strict";

function gifByteBlocks(bytes){
  const chunks=[];
  for(let i=0;i<bytes.length;i+=255){const b=bytes.subarray(i,i+255);chunks.push(Uint8Array.of(b.length),b);}
  chunks.push(Uint8Array.of(0));return chunks;
}
function gifLZW(indexes){
  const out=new Uint8Array(Math.ceil(indexes.length*1.51)+16),dict=new Map();
  let bit=0,word=0,n=0,width=9,next=258,prefix=indexes[0];
  const push=value=>{word|=value<<bit;bit+=width;while(bit>=8){out[n++]=word&255;word>>>=8;bit-=8;}};
  push(256);
  for(let i=1;i<indexes.length;i++){
    const byte=indexes[i],key=(prefix<<8)|byte,code=dict.get(key);
    if(code!==undefined){prefix=code;continue;}
    push(prefix);
    if(next<4096){
      dict.set(key,next++);
      // The decoder adds each dictionary entry one emitted code later.
      if(next===(1<<width)+1&&width<12)width++;
    }else{
      push(256);dict.clear();next=258;width=9;
    }
    prefix=byte;
  }
  push(prefix);
  if(next===(1<<width)&&width<12)width++;
  push(257);if(bit)out[n++]=word;return out.subarray(0,n);
}
function gifShort(x){return [x&255,(x>>>8)&255];}
async function vGIF(frames,{loops=0,signal,progress}={}){
  if(!frames.length)throw Error("Añade al menos un fotograma.");
  const {width:w,height:h}=frames[0].canvas,work=w*h*frames.length;
  if(work>64000000)throw Error("El GIF excede el límite de 64 millones de píxeles acumulados. Reduce el ancho, la cadencia o la duración.");
  const enc=new TextEncoder(),palette=new Uint8Array(768);
  for(let i=0;i<256;i++){
    palette[i*3]=Math.round(((i>>5)&7)*255/7);
    palette[i*3+1]=Math.round(((i>>2)&7)*255/7);
    palette[i*3+2]=(i&3)*85;
  }
  palette[3]=palette[4]=palette[5]=0;
  const chunks=[enc.encode("GIF89a"),Uint8Array.of(...gifShort(w),...gifShort(h),247,0,0),palette];
  if(loops!==1)chunks.push(Uint8Array.of(33,255,11),enc.encode("NETSCAPE2.0"),Uint8Array.of(3,1,...gifShort(loops?loops-1:0),0));
  for(const [i,{canvas,delay}] of frames.entries()){
    vCancel(signal);
    if(canvas.width!==w||canvas.height!==h)throw Error("Todos los fotogramas del GIF deben tener el mismo tamaño.");
    const rgba=vContext(canvas).getImageData(0,0,w,h).data,indexes=new Uint8Array(w*h);
    let transparent=false;
    for(let k=0,j=0;k<indexes.length;k++,j+=4){
      if(rgba[j+3]<128){transparent=true;continue;}
      const value=(rgba[j]&224)|((rgba[j+1]>>3)&28)|(rgba[j+2]>>6);
      indexes[k]=value||1;
    }
    const d=vClamp(Math.round(delay*100),2,65535);
    chunks.push(Uint8Array.of(33,249,4,8+(transparent?1:0),...gifShort(d),0,0),
      Uint8Array.of(44,0,0,0,0,...gifShort(w),...gifShort(h),0,8),...gifByteBlocks(gifLZW(indexes)));
    progress?.((i+1)/frames.length,"Codificando GIF…");
    if(i%4===0)await vDelay(0,signal);
  }
  chunks.push(Uint8Array.of(59));return new Blob(chunks,{type:"image/gif"});
}
function gifDecodeLZW(bytes,min,count){
  if(min<2||min>8)throw Error("Tabla de códigos GIF inválida.");
  const clear=1<<min,end=clear+1,dict=new Array(4096),out=new Uint8Array(count);
  for(let i=0;i<clear;i++)dict[i]=Uint8Array.of(i);
  let width=min+1,next=end+1,previous=null,bit=0,written=0;
  while(bit+width<=bytes.length*8&&written<count){
    const j=bit>>3,shift=bit&7,code=((bytes[j]|((bytes[j+1]||0)<<8)|((bytes[j+2]||0)<<16))>>shift)&((1<<width)-1);
    bit+=width;
    if(code===clear){width=min+1;next=end+1;previous=null;continue;}
    if(code===end)break;
    let line;
    if(code<next&&dict[code])line=dict[code];
    else if(code===next&&previous){line=new Uint8Array(previous.length+1);line.set(previous);line[previous.length]=previous[0];}
    else throw Error("Código GIF inválido.");
    const n=Math.min(line.length,count-written);out.set(line.subarray(0,n),written);written+=n;
    if(previous&&next<4096){
      const entry=new Uint8Array(previous.length+1);entry.set(previous);entry[previous.length]=line[0];dict[next++]=entry;
      if(next===(1<<width)&&width<12)width++;
    }
    previous=line;
  }
  if(written<count)throw Error("Un fotograma GIF está incompleto.");
  return out;
}
async function vReadGIF(file,signal,progress){
  if(file.size>45000000)throw Error("El GIF supera los 45 MB.");
  const a=new Uint8Array(await file.arrayBuffer());let p=0;
  function data(n){if(p+n>a.length)throw Error("El GIF está incompleto.");const b=a.subarray(p,p+n);p+=n;return b;}
  const byte=()=>data(1)[0],short=()=>{const [l,h]=data(2);return l+h*256;};
  function blocks(){
    const chunks=[];let length=0,n;
    while((n=byte())){const c=data(n);chunks.push(c);length+=n;}
    const out=new Uint8Array(length);let at=0;for(const c of chunks){out.set(c,at);at+=c.length;}return out;
  }
  if(!/^GIF8[79]a$/.test(new TextDecoder().decode(data(6))))throw Error("Selecciona un GIF válido.");
  const w=short(),h=short(),packed=byte(),bgIndex=byte();byte();
  if(!w||!h||w*h>6000000)throw Error("El tamaño de este GIF supera el límite.");
  const global=packed&128?data(3*(2**((packed&7)+1))):null;
  const work=vCanvas(w,h),ctx=vContext(work),frames=[];
  let gce={delay:.1,trans:-1,dispose:0},previous=null,first=true,loops=1;
  while(p<a.length){
    vCancel(signal);
    const cmd=byte();
    if(cmd===59)break;
    if(cmd===33){
      const label=byte(),b=blocks();
      if(label===249&&b.length===4)gce={dispose:(b[0]>>2)&7,delay:Math.max(.02,(b[1]+b[2]*256)/100||.1),trans:b[0]&1?b[3]:-1};
      if(label===255&&b.length>=14&&new TextDecoder().decode(b.slice(0,11))==="NETSCAPE2.0"){const n=b[12]+b[13]*256;loops=n?n+1:0;}
      continue;
    }
    if(cmd!==44)throw Error("El GIF contiene un bloque inesperado.");
    const x=short(),y=short(),fw=short(),fh=short(),opts=byte();
    if(!fw||!fh||fw*fh>6000000||x+fw>w||y+fh>h)throw Error("Un fotograma tiene dimensiones inválidas.");
    if(frames.length>=300||w*h*(frames.length+1)>64000000)throw Error("El GIF contiene demasiados fotogramas para editar. Usa una animación más corta.");
    const palette=opts&128?data(3*(2**((opts&7)+1))):global;
    if(!palette)throw Error("El GIF carece de una paleta.");
    const min=byte(),indexes=gifDecodeLZW(blocks(),min,fw*fh);
    function background(rx,ry,rw,rh,trans){
      if(trans>=0||!global||bgIndex*3+2>=global.length){ctx.clearRect(rx,ry,rw,rh);return;}
      const i=bgIndex*3;ctx.fillStyle=`rgb(${global[i]} ${global[i+1]} ${global[i+2]})`;ctx.fillRect(rx,ry,rw,rh);
    }
    if(first){background(0,0,w,h,gce.trans);first=false;}
    if(previous?.dispose===2)background(previous.x,previous.y,previous.w,previous.h,previous.trans);
    if(previous?.dispose===3&&previous.saved)ctx.putImageData(previous.saved,0,0);
    const saved=gce.dispose===3?ctx.getImageData(0,0,w,h):null,f=ctx.getImageData(x,y,fw,fh),d=f.data,order=[];
    if(opts&64){for(const [start,step] of [[0,8],[4,8],[2,4],[1,2]])for(let j=start;j<fh;j+=step)order.push(j);}
    for(let row=0;row<fh;row++)for(let col=0;col<fw;col++){
      const index=indexes[row*fw+col];if(index===gce.trans)continue;
      const j=((order[row]??row)*fw+col)*4,k=index*3;
      d[j]=palette[k];d[j+1]=palette[k+1];d[j+2]=palette[k+2];d[j+3]=255;
    }
    ctx.putImageData(f,x,y);
    const canvas=vCanvas(w,h);vContext(canvas).drawImage(work,0,0);
    frames.push({canvas,delay:gce.delay,name:"Fotograma "+(frames.length+1)});
    previous={x,y,w:fw,h:fh,saved,...gce};gce={delay:.1,trans:-1,dispose:0};
    progress?.(p/a.length,"Abriendo GIF…");
    if(frames.length%4===0)await vDelay(0,signal);
  }
  if(!frames.length)throw Error("El GIF no contiene fotogramas.");
  return {frames,loops};
}
async function vSample(file,{start,end,fps,interval,max=300,size,signal,progress}){
  const source=await vOpenVideo(file,signal),video=source.video,step=interval||1/fps;
  const count=Math.max(1,Math.ceil((end-start)/step-.00001)),frames=[];
  try{
    if(count>max||size[0]*size[1]*count>64000000)throw Error("Reduce el tramo, la resolución o la cantidad de fotogramas.");
    for(let i=0;i<count;i++){
      const t=Math.min(end-.0005,start+i*step);
      await vSeek(video,t,signal);vCancel(signal);
      const canvas=vCanvas(...size);vContext(canvas).drawImage(video,0,0,canvas.width,canvas.height);
      frames.push({canvas,delay:Math.min(step,end-t),name:"Fotograma "+(i+1),time:t});
      progress?.((i+1)/count,"Extrayendo fotogramas…");
    }
    return frames;
  }finally{source.close();}
}
function vFrameDrawer(frames,{
  size,fit="Contener",bg="#000000",fade=0
}={}){
  const bounds=[],total=frames.reduce((n,f)=>{bounds.push(n);return n+f.delay;},0);
  const layer=fade?vCanvas(...size):null,layerContext=layer?vContext(layer):null;
  return {duration:total,draw(ctx,t){
    let lo=0,hi=bounds.length;
    while(lo+1<hi){const mid=(lo+hi)>>1;if(bounds[mid]<=t)lo=mid;else hi=mid;}
    const f=frames[lo],next=frames[lo+1],w=size[0],h=size[1];
    ctx.globalAlpha=1;ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);vFit(ctx,f.canvas,0,0,w,h,fit);
    const transition=Math.min(f.delay/2,fade),remaining=f.delay-(t-bounds[lo]);
    if(next&&transition&&remaining<transition){
      ctx.globalAlpha=vClamp(1-remaining/transition,0,1);
      layerContext.fillStyle=bg;layerContext.fillRect(0,0,w,h);
      vFit(layerContext,next.canvas,0,0,w,h,fit);ctx.drawImage(layer,0,0);ctx.globalAlpha=1;
    }
  }};
}
async function vFramesVideo(frames,options){
  const {size,format,signal,progress,fps=30,sound}=options,canvas=vCanvas(...size),ctx=vContext(canvas);
  const work=vFrameDrawer(frames,options);
  let audio,dest,source;
  try{
    if(sound){
      audio=new AudioContext();await audio.resume();vCancel(signal);
      const samples=audio.createBuffer(sound.channels.length,sound.channels[0].length,sound.rate);
      sound.channels.forEach((s,i)=>samples.copyToChannel(s,i));
      source=audio.createBufferSource();source.buffer=samples;dest=audio.createMediaStreamDestination();source.connect(dest);
    }
    return await vRealtime({canvas,duration:work.duration,draw:t=>work.draw(ctx,t),type:vFormat(format),fps,signal,progress,
      start:()=>source?.start(),extraStream:dest?.stream});
  }finally{vStop(dest?.stream);if(audio)await audio.close();}
}
