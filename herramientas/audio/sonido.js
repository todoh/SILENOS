"use strict";

const AU={};
const limit=(x,min,max)=>Math.max(min,Math.min(max,x));
const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;return node;};
const numeric=(key,label,value,min,max,step=1,type="number")=>({key,label,value,min,max,step,type});
const slide=(key,label,value,min,max,step=1)=>numeric(key,label,value,min,max,step,"range");
const choice=(key,label,options,value=options[0])=>({key,label,value,options,type:"select"});
const tick=(key,label,value=false)=>({key,label,value,type:"checkbox"});
const cmd=(label,run)=>({label,run});
const audioAccept="audio/*,.wav,.mp3,.ogg,.opus,.m4a,.aac,.flac,.webm";
const MAX_FRAMES=16000000;
const MAX_SAMPLES=24000000;
const midiHz=n=>440*2**((n-69)/12);
const NOTES=["Do","Do♯","Re","Re♯","Mi","Fa","Fa♯","Sol","Sol♯","La","La♯","Si"];
const noteName=n=>NOTES[((n%12)+12)%12]+(Math.floor(n/12)-1);
const time=x=>Number(x.toFixed(3))+" s";
const dbToGain=db=>10**(db/20);
let sharedAudio;
function audioContext(){
  if(!sharedAudio)sharedAudio=new AudioContext();
  return sharedAudio;
}
const nameStem=name=>name.replace(/\.[^.]+$/,"").replace(/[\\/:*?"<>|\u0000-\u001f]/g,"-").slice(0,95)||"audio";
function buffer(channels,frames,rate){
  frames=Math.max(1,Math.round(frames));
  if(frames>MAX_FRAMES||frames*channels>MAX_SAMPLES)throw Error("El audio supera el límite de procesamiento. Reduce la duración o usa una frecuencia de muestreo menor.");
  return new AudioBuffer({numberOfChannels:channels,length:frames,sampleRate:rate});
}
async function readAudio(file){
  if(file.size>80000000)throw Error(file.name+" supera los 80 MB.");
  try{
    const raw=await file.arrayBuffer(),rate=encodedSampleRate(raw);
    const decoder=rate>=8000&&rate<=192000?new OfflineAudioContext(1,1,rate):audioContext();
    const data=await decoder.decodeAudioData(raw);
    if(data.length>MAX_FRAMES||data.length*data.numberOfChannels>MAX_SAMPLES)throw Error("límite de duración o canales");
    return {data,nativeRate:rate||null,name:nameStem(file.name),file};
  }catch(e){
    throw Error(file.name+": "+(e.message==="límite de duración o canales"?"el audio supera el límite de procesamiento.":"el navegador no pudo decodificar este formato."));
  }
}
function encodedSampleRate(raw){
  const a=new Uint8Array(raw),v=new DataView(raw);
  const is=(at,s)=>Array.from(s).every((c,i)=>a[at+i]===c.charCodeAt(0));
  if(is(0,"RIFF")&&is(8,"WAVE")){
    for(let at=12;at+16<=a.length;){
      if(is(at,"fmt "))return v.getUint32(at+12,true);
      const n=v.getUint32(at+4,true);at+=8+n+(n%2);
    }
  }
  if(is(0,"fLaC")&&a.length>20)return a[18]*4096+a[19]*16+(a[20]>>>4);
  if(is(0,"OggS")&&a.length>27){
    const at=27+a[26];
    if(is(at,"OpusHead"))return 48000;
    if(a[at]===1&&is(at+1,"vorbis")&&at+16<=a.length)return v.getUint32(at+12,true);
  }
  const at=is(0,"ID3")&&a.length>=10?10+((a[6]&127)*2097152+(a[7]&127)*16384+(a[8]&127)*128+(a[9]&127)):0;
  if(at+4<=a.length&&a[at]===255&&(a[at+1]&224)===224&&(a[at+1]&6)){
    const version=(a[at+1]>>>3)&3,index=(a[at+2]>>>2)&3,bitrate=a[at+2]>>>4;
    if(version!==1&&index!==3&&bitrate>0&&bitrate<15)return [44100,48000,32000][index]/(version===3?1:version===2?2:4);
  }
  return 0;
}
function waveBlob(audio){
  const n=audio.numberOfChannels,length=audio.length,bytes=length*n*2,ab=new ArrayBuffer(44+bytes),v=new DataView(ab);
  const ascii=(i,s)=>{for(const c of s)v.setUint8(i++,c.charCodeAt(0));};
  ascii(0,"RIFF");v.setUint32(4,bytes+36,true);ascii(8,"WAVEfmt ");
  v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,n,true);v.setUint32(24,audio.sampleRate,true);
  v.setUint32(28,audio.sampleRate*n*2,true);v.setUint16(32,n*2,true);v.setUint16(34,16,true);ascii(36,"data");v.setUint32(40,bytes,true);
  const tracks=Array.from({length:n},(_,i)=>audio.getChannelData(i));
  for(let i=0,offset=44;i<length;i++)for(const samples of tracks){
    const sample=limit(samples[i],-1,1);v.setInt16(offset,sample<0?sample*32768:sample*32767,true);offset+=2;
  }
  return new Blob([ab],{type:"audio/wav"});
}
function saveAudioFile(name,blob){
  const url=URL.createObjectURL(blob),link=el("a");
  link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function sliceAudio(src,start,end,ch=null){
  const a=limit(Math.round(start*src.sampleRate),0,src.length-1);
  const b=limit(Math.round(end*src.sampleRate),a+1,src.length);
  const out=buffer(ch===null?src.numberOfChannels:1,b-a,src.sampleRate);
  for(let i=0;i<out.numberOfChannels;i++)out.copyToChannel(src.getChannelData(ch??i).subarray(a,b),i);
  return out;
}
function editAudio(src,fn,channels=src.numberOfChannels){
  const result=buffer(channels,src.length,src.sampleRate);
  for(let c=0;c<channels;c++){
    const data=result.getChannelData(c),origin=src.getChannelData(Math.min(c,src.numberOfChannels-1));
    for(let i=0;i<src.length;i++)data[i]=fn(origin[i],i,c);
  }
  return result;
}
function gainPeak(src){
  let peak=0;
  for(let c=0;c<src.numberOfChannels;c++)for(const n of src.getChannelData(c))peak=Math.max(peak,Math.abs(n));
  return peak;
}
const peakText=peak=>peak?(20*Math.log10(peak)).toFixed(1)+" dBFS":"−∞ dBFS";
function normalizeClip(src){
  const peak=gainPeak(src);
  return peak>1?editAudio(src,x=>x/peak):src;
}
async function resample(src,rate,channels){
  if(rate===src.sampleRate&&channels===src.numberOfChannels)return src;
  const frames=Math.max(1,Math.round(src.duration*rate));
  if(frames>MAX_FRAMES||frames*channels>MAX_SAMPLES)throw Error("La conversión supera el límite de tamaño.");
  const ctx=new OfflineAudioContext(channels,frames,rate),node=ctx.createBufferSource();
  node.buffer=src;node.connect(ctx.destination);node.start();
  return ctx.startRendering();
}
function bandedCanvas(w=840,h=240){
  const canvas=el("canvas");canvas.width=w;canvas.height=h;return canvas;
}
const waveCache=new WeakMap();
function waveEnvelope(audio,width){
  const cached=waveCache.get(audio);
  if(cached?.width===width)return cached.channels;
  const channels=Array.from({length:Math.min(audio.numberOfChannels,2)},(_,c)=>{
    const samples=audio.getChannelData(c),envelope=new Float32Array(width*2);
    for(let x=0;x<width;x++){
      const a=Math.floor(x*samples.length/width),b=Math.min(samples.length,Math.max(a+1,Math.floor((x+1)*samples.length/width)));
      let low=Infinity,high=-Infinity;
      for(let i=a;i<b;i++){low=Math.min(low,samples[i]);high=Math.max(high,samples[i]);}
      envelope[x*2]=low;envelope[x*2+1]=high;
    }
    return envelope;
  });
  waveCache.set(audio,{width,channels});return channels;
}
function wavePaint(canvas,audio,selections=[]){
  const ctx=canvas.getContext("2d"),w=canvas.width,h=canvas.height;
  ctx.fillStyle="#f5f6f9";ctx.fillRect(0,0,w,h);
  if(!audio)return;
  for(const [start,end] of selections){
    ctx.fillStyle="#b3232d30";ctx.fillRect(start/audio.duration*w,0,(end-start)/audio.duration*w,h);
  }
  const channels=waveEnvelope(audio,w),height=h/channels.length;
  for(let c=0;c<channels.length;c++){
    const data=channels[c],mid=(c+.5)*height;
    ctx.strokeStyle="#c4cbd6";ctx.beginPath();ctx.moveTo(0,mid);ctx.lineTo(w,mid);ctx.stroke();
    ctx.strokeStyle=c?"#8b2854":"#b3232d";ctx.beginPath();
    for(let x=0;x<w;x++){
      const low=data[x*2],high=data[x*2+1];
      ctx.moveTo(x,mid-high*height*.45);ctx.lineTo(x,mid-low*height*.45+.5);
    }
    ctx.stroke();
  }
}
function oscTone(type,phase){
  if(type==="Cuadrada")return Math.sin(phase)>=0?1:-1;
  if(type==="Triangular")return 2/Math.PI*Math.asin(Math.sin(phase));
  if(type==="Diente de sierra"){const q=phase/(2*Math.PI);return 2*(q-Math.floor(q+.5));}
  return Math.sin(phase);
}
function edgeFade(x,n,fadeIn,fadeOut){
  return Math.min(1,fadeIn?x/fadeIn:1,fadeOut?(n-1-x)/fadeOut:1);
}
function audioPortion(src,v){
  const start=limit(v.start||0,0,Math.max(0,src.duration-1/src.sampleRate));
  const end=limit(v.end??src.duration,start+1/src.sampleRate,src.duration);
  return [start,end];
}
function rangeFields(){
  return [numeric("start","Inicio (segundos)",0,0,1000,.001),numeric("end","Fin (segundos)",1,0,1000,.001)];
}
function rangeLoaded({state,set}){
  const a=state.files[0]?.data;if(!a)return;
  set("start",0);set("end",a.duration);
  state.rangeStart=null;
}
function drawRange(phase,fraction,{state,set}){
  const a=state.files[0]?.data;if(!a)return;
  const pos=fraction*a.duration;
  if(phase==="down"){state.rangeStart=pos;return;}
  if(phase==="cancel"){state.rangeStart=null;return;}
  if(state.rangeStart===null||state.rangeStart===undefined)return;
  if(Math.abs(pos-state.rangeStart)>.002){
    set("start",Number(Math.min(pos,state.rangeStart).toFixed(3)));
    set("end",Number(Math.max(pos,state.rangeStart).toFixed(3)));
  }
  if(phase==="up")state.rangeStart=null;
}
async function micStream(){
  if(!navigator.mediaDevices?.getUserMedia)throw Error("Abre SILENOS desde HTTPS o localhost para usar el micrófono.");
  try{return await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});}
  catch(e){
    if(e.name==="NotAllowedError")throw Error("Concede acceso al micrófono en el navegador.");
    if(e.name==="NotFoundError")throw Error("No se encontró un micrófono disponible.");
    throw Error("No se pudo abrir el micrófono.");
  }
}
const stopStream=stream=>stream?.getTracks().forEach(t=>t.stop());
