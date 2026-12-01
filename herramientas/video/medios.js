"use strict";

const VI={};
const vClamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const vFmt=new Intl.NumberFormat("es-ES",{maximumFractionDigits:2});
const vVideo="video/*,.mp4,.mov,.webm,.m4v,.ogv,.mkv";
const vImages="image/png,image/jpeg,image/webp,image/avif,image/gif";
const vEl=(tag,text,css)=>{const node=document.createElement(tag);if(text!==undefined&&text!==null)node.textContent=text;if(css)node.className=css;return node;};
const vNumber=(key,label,value,min,max,step=1,type="number")=>({key,label,value,min,max,step,type});
const vRange=(key,label,value,min,max,step=1)=>vNumber(key,label,value,min,max,step,"range");
const vSelect=(key,label,options,value=options[0])=>({key,label,value,options,type:"select"});
const vCheck=(key,label,value=false)=>({key,label,value,type:"checkbox"});
const vText=(key,label,value="",type="text")=>({key,label,value,type});
const vArea=(key,label,value="")=>vText(key,label,value,"textarea");
const vColor=(key,label,value)=>vText(key,label,value,"color");
const vFile=(key,label,accept=vVideo,multiple=false)=>({key,label,accept,multiple,type:"file"});
const vButton=(label,run,options={})=>({label,run,...options});
const vSec=t=>vFmt.format(t)+" s";
const vBase=name=>name.replace(/\.[^./]+$/,"").replace(/[\\/:*?"<>|\u0000-\u001f]/g,"-").slice(0,95)||"video";
const vStop=stream=>stream?.getTracks().forEach(t=>t.stop());
const vCancel=signal=>signal?.throwIfAborted();
const vDelay=(ms,signal)=>new Promise((resolve,reject)=>{
  vCancel(signal);
  const timer=setTimeout(()=>{signal?.removeEventListener("abort",abort);resolve();},ms);
  function abort(){clearTimeout(timer);reject(signal.reason);}
  signal?.addEventListener("abort",abort,{once:true});
});
function vClock(seconds,millis=true,separator="."){
  const ms=Math.max(0,Math.round(seconds*1000)),part=x=>String(x).padStart(2,"0");
  const clock=[Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(part).join(":");
  return millis?clock+separator+String(ms%1000).padStart(3,"0"):clock;
}
function vCanvas(w,h){
  w=Math.max(1,Math.round(w));h=Math.max(1,Math.round(h));
  if(!Number.isFinite(w*h)||w>8192||h>8192||w*h>20000000)throw Error("El lienzo supera el tamaño de trabajo. Reduce la resolución.");
  const c=vEl("canvas");c.width=w;c.height=h;return c;
}
function vSize(w,h,limit){
  const scale=Math.min(1,limit/Math.max(w,h));
  return [Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale))];
}
const vContext=canvas=>canvas.getContext("2d",{willReadFrequently:true});
function vFit(ctx,img,x,y,w,h,mode="Contener"){
  const iw=img.videoWidth||img.displayWidth||img.naturalWidth||img.width,ih=img.videoHeight||img.displayHeight||img.naturalHeight||img.height;
  const scale=(mode==="Cubrir"?Math.max:Math.min)(w/iw,h/ih);
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  ctx.drawImage(img,x+(w-iw*scale)/2,y+(h-ih*scale)/2,iw*scale,ih*scale);
  ctx.restore();
}
function vSave(name,data,type="text/plain"){
  const blob=data instanceof Blob?data:new Blob([data],{type:type+";charset=utf-8"});
  const url=URL.createObjectURL(blob),a=vEl("a");a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function vBlob(canvas,format="image/png",quality=.9){
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob&&blob.type===format?resolve(blob):reject(Error("El navegador no puede generar ese formato de imagen.")),format,quality));
}
function vEvent(target,success,signal,timeout=15000){
  vCancel(signal);
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>finish(Error("El navegador no pudo leer el contenido a tiempo.")),timeout);
    function finish(e){
      clearTimeout(timer);target.removeEventListener(success,done);target.removeEventListener("error",fail);signal?.removeEventListener("abort",abort);
      e?reject(e):resolve();
    }
    const done=()=>finish(),fail=()=>finish(Error("El navegador no reconoce el formato o el archivo está incompleto.")),abort=()=>finish(signal.reason);
    target.addEventListener(success,done,{once:true});target.addEventListener("error",fail,{once:true});signal?.addEventListener("abort",abort,{once:true});
  });
}
function vDisposeMedia(media){
  media.pause();media.removeAttribute("src");media.srcObject=null;media.load();
}
async function vOpenVideo(blob,signal,muted=true){
  if(blob.size>300000000)throw Error("Selecciona un vídeo de hasta 300 MB.");
  const video=vEl("video"),url=URL.createObjectURL(blob);
  video.playsInline=true;video.preload="auto";video.muted=muted;
  try{
    const loaded=vEvent(video,"loadeddata",signal);
    video.src=url;await loaded;
    if(!Number.isFinite(video.duration)){
      const durationChanged=vEvent(video,"seeked",signal,8000);
      video.currentTime=1e10;await durationChanged;
      if(Number.isFinite(video.duration)){const reset=vEvent(video,"seeked",signal);video.currentTime=0;await reset;}
    }
    if(!(video.videoWidth>0&&video.videoHeight>0&&Number.isFinite(video.duration)&&video.duration>0))throw Error("No se pudo leer la duración o la imagen del vídeo.");
    return {video,close(){vDisposeMedia(video);URL.revokeObjectURL(url);}};
  }catch(e){vDisposeMedia(video);URL.revokeObjectURL(url);throw e;}
}
async function vSeek(video,t,signal){
  vCancel(signal);t=vClamp(t,0,Math.max(0,video.duration-.0005));
  if(Math.abs(t-video.currentTime)<.0003&&video.readyState>=2&&!video.seeking)return;
  const done=vEvent(video,"seeked",signal);
  video.currentTime=t;await done;
}
async function vOpenImage(file,signal){
  vCancel(signal);
  if(file.size>40000000)throw Error(file.name+" supera los 40 MB.");
  const u=URL.createObjectURL(file),img=new Image();
  try{
    img.src=u;await img.decode();vCancel(signal);
    const [w,h]=vSize(img.naturalWidth,img.naturalHeight,1920),c=vCanvas(w,h);
    vContext(c).drawImage(img,0,0,w,h);return c;
  }catch(e){if(signal?.aborted)throw e;throw Error("No se pudo abrir "+file.name+".");}
  finally{URL.revokeObjectURL(u);}
}
function vPart(video,values){
  const start=vClamp(values.start??0,0,video.duration);
  const end=vClamp(values.end??video.duration,0,video.duration);
  if(end-start<.02)throw Error("El fin debe quedar al menos 0,02 s después del inicio.");
  return [start,end];
}
function vParts(){return [vNumber("start","Inicio (segundos)",0,0,36000,.001),vNumber("end","Fin (segundos)",0,0,36000,.001)];}
function vLoadPart({media,set}){set("start",0);set("end",Number(media.duration.toFixed(3)));}
function vNow(key,label){return vButton(label,ctx=>{const m=ctx.require();ctx.set(key,Number(m.currentTime.toFixed(3)));ctx.changed(key);},{when:ctx=>ctx.isReady()});}
function vRecorderFormats(){
  if(!window.MediaRecorder)return [];
  return [
    ["WebM (VP9)","video/webm;codecs=vp9,opus"],["WebM (VP8)","video/webm;codecs=vp8,opus"],["WebM","video/webm"],["MP4","video/mp4"]
  ].filter(([,type])=>MediaRecorder.isTypeSupported(type));
}
function vFormatField(){return vSelect("format","Formato de vídeo",vRecorderFormats().map(([name])=>name).concat(vRecorderFormats().length?[]:["Grabación no disponible"]));}
function vFormat(label){
  const type=vRecorderFormats().find(([name])=>name===label)?.[1]||vRecorderFormats()[0]?.[1];
  if(!type)throw Error("Este navegador no ofrece un formato de grabación compatible.");
  return type;
}
function vExtension(blob){return blob.type.includes("mp4")?"mp4":"webm";}
function vRecorder(stream,type,signal){
  vCancel(signal);
  const mimeType=stream.getAudioTracks().length?type:type.replace(/,opus(?=$|;)/,"");
  const rec=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:4500000});
  const chunks=[];
  let fail;
  const result=new Promise((resolve,reject)=>{
    fail=reject;
    rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
    rec.onstop=()=>{
      signal?.removeEventListener("abort",abort);
      const blob=new Blob(chunks,{type:rec.mimeType||type});
      if(signal?.aborted)reject(signal.reason);
      else if(blob.size>0)resolve(blob);
      else reject(Error("La grabación está vacía."));
    };
    rec.onerror=e=>{signal?.removeEventListener("abort",abort);reject(e.error||Error("El navegador interrumpió la grabación."));};
  });
  result.catch(()=>{});
  function abort(){if(rec.state!=="inactive")rec.stop();else fail(signal.reason);}
  signal?.addEventListener("abort",abort,{once:true});
  return {rec,result};
}
async function vRealtime({canvas,draw,duration,fps=30,type,signal,progress,prepare,start,position,extraStream}){
  if(!canvas.captureStream)throw Error("Este navegador no puede exportar vídeo desde el lienzo.");
  if(duration<.05||duration>180)throw Error("La salida debe durar entre 0,05 y 180 segundos. Ajusta el tramo o la velocidad.");
  vCancel(signal);
  const output=canvas.captureStream(fps);
  if(extraStream)for(const track of extraStream.getAudioTracks())output.addTrack(track);
  let recorder;
  try{
    await prepare?.();vCancel(signal);draw(0);
    const recording=vRecorder(output,type,signal);recorder=recording.rec;
    recorder.start(250);const wall=performance.now();await start?.();
    let elapsed=0;
    while(elapsed<duration){
      vCancel(signal);
      elapsed=position?position():((performance.now()-wall)/1000);
      if(performance.now()-wall>(duration+12)*1000)throw Error("La reproducción se detuvo antes de completar la exportación.");
      draw(vClamp(elapsed,0,duration));
      progress?.(Math.min(elapsed/duration,.999),"Exportando vídeo…");
      if(elapsed>=duration)break;
      await vDelay(Math.max(8,Math.floor(750/fps)),signal);
      if(recorder.state==="inactive")return await recording.result;
    }
    if(recorder.state!=="inactive")recorder.stop();
    return await recording.result;
  }finally{
    if(recorder&&recorder.state!=="inactive")recorder.stop();
    vStop(output);
  }
}
async function vTranscode(file,{start,end,rate=1,sound=true,pitch=true,mute=[],size,draw,format,fps=30,signal,progress}){
  const opened=await vOpenVideo(file,signal,!sound);
  const video=opened.video,canvas=vCanvas(...size);
  let audio,source,volume,dest;
  try{
    if(sound){
      audio=new AudioContext();await audio.resume();vCancel(signal);
      source=audio.createMediaElementSource(video);
      volume=audio.createGain();dest=audio.createMediaStreamDestination();source.connect(volume);volume.connect(dest);
    }
    video.playbackRate=rate;video.preservesPitch=pitch;
    return await vRealtime({canvas,duration:(end-start)/rate,fps,type:vFormat(format),signal,progress,extraStream:dest?.stream,
      prepare:()=>vSeek(video,start,signal),start:()=>video.play(),
      position:()=>video.ended?(end-start)/rate:Math.max(0,(video.currentTime-start)/rate),
      draw(t){if(volume)volume.gain.value=mute.some(([a,b])=>video.currentTime>=a&&video.currentTime<b)?0:1;draw(vContext(canvas),video,canvas,t*rate+start);}
    });
  }finally{
    opened.close();source?.disconnect();volume?.disconnect();vStop(dest?.stream);
    if(audio)await audio.close();
  }
}
async function vZip(entries){
  const table=Uint32Array.from({length:256},(_,x)=>{for(let i=0;i<8;i++)x=(x>>>1)^((x&1)?0xedb88320:0);return x;});
  const body=[],central=[],encoder=new TextEncoder();let offset=0,cdSize=0;
  for(const [name,data] of entries){
    const b=data instanceof Blob?data:new Blob([data]);const bytes=new Uint8Array(await b.arrayBuffer()),filename=encoder.encode(name);
    let crc=0xffffffff;for(const n of bytes)crc=(crc>>>8)^table[(crc^n)&255];crc=(crc^0xffffffff)>>>0;
    const a=new DataView(new ArrayBuffer(30)),c=new DataView(new ArrayBuffer(46));
    a.setUint32(0,0x04034b50,true);a.setUint16(4,20,true);a.setUint16(6,0x800,true);a.setUint16(12,33,true);
    a.setUint32(14,crc,true);a.setUint32(18,bytes.length,true);a.setUint32(22,bytes.length,true);a.setUint16(26,filename.length,true);
    c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x800,true);c.setUint16(14,33,true);
    c.setUint32(16,crc,true);c.setUint32(20,bytes.length,true);c.setUint32(24,bytes.length,true);c.setUint16(28,filename.length,true);c.setUint32(42,offset,true);
    body.push(a.buffer,filename,bytes);central.push(c.buffer,filename);offset+=30+filename.length+bytes.length;cdSize+=46+filename.length;
    if(offset>250000000)throw Error("El ZIP supera los 250 MB.");
  }
  const e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);e.setUint32(12,cdSize,true);e.setUint32(16,offset,true);
  return new Blob([...body,...central,e.buffer],{type:"application/zip"});
}
function vWAV(channels,rate){
  const n=channels.length,frames=channels[0]?.length||0;
  if(!n||!frames)throw Error("No se detectó una pista de audio.");
  const bytes=frames*n*2,v=new DataView(new ArrayBuffer(44+bytes));
  for(const [i,text] of [[0,"RIFF"],[8,"WAVEfmt "],[36,"data"]])for(let j=0;j<text.length;j++)v.setUint8(i+j,text.charCodeAt(j));
  v.setUint32(4,bytes+36,true);v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,n,true);v.setUint32(24,rate,true);
  v.setUint32(28,rate*n*2,true);v.setUint16(32,n*2,true);v.setUint16(34,16,true);v.setUint32(40,bytes,true);
  for(let i=0,k=44;i<frames;i++)for(const c of channels){const s=vClamp(c[i],-1,1);v.setInt16(k,s*(s<0?32768:32767),true);k+=2;}
  return new Blob([v.buffer],{type:"audio/wav"});
}
async function vAudio(file,signal){
  const audio=new AudioContext();
  try{const decoded=await audio.decodeAudioData(await file.arrayBuffer());vCancel(signal);return decoded;}
  catch(e){vCancel(signal);throw Error("Este archivo no ofrece una pista de audio que el navegador pueda decodificar.");}
  finally{await audio.close();}
}
async function vAudioSlice(file,start,end,signal,reverse=false){
  const a=await vAudio(file,signal),rate=a.sampleRate,l=Math.max(0,Math.round(start*rate)),r=Math.min(a.length,Math.round(end*rate));
  if(r<=l)throw Error("El tramo elegido queda fuera de la pista de audio.");
  const channels=Array.from({length:Math.min(a.numberOfChannels,2)},(_,i)=>{
    const data=a.getChannelData(i).slice(l,r);return reverse?data.reverse():data;
  });
  return {channels,rate};
}
function vTrackPreview(file){return file.name+" · "+vFmt.format(file.size/1048576)+" MB";}
