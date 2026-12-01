"use strict";

function fftDb(samples){
  const n=samples.length,re=new Float64Array(n),im=new Float64Array(n);
  for(let i=0,j=0;i<n;i++){
    re[j]=samples[i]*(.5-.5*Math.cos(2*Math.PI*i/(n-1)));
    let bit=n>>1;
    for(;j&bit;bit>>=1)j^=bit;
    j^=bit;
  }
  for(let width=2;width<=n;width*=2){
    const half=width/2;
    for(let k=0;k<half;k++){
      const angle=-2*Math.PI*k/width,cos=Math.cos(angle),sin=Math.sin(angle);
      for(let a=k;a<n;a+=width){
        const b=a+half,x=re[b]*cos-im[b]*sin,y=re[b]*sin+im[b]*cos;
        re[b]=re[a]-x;im[b]=im[a]-y;re[a]+=x;im[a]+=y;
      }
    }
  }
  return Array.from({length:n/2},(_,i)=>20*Math.log10(Math.max(1e-8,4*Math.hypot(re[i],im[i])/n)));
}
function extractWindow(audio,offset,n){
  const out=new Float32Array(n),tracks=Array.from({length:audio.numberOfChannels},(_,i)=>audio.getChannelData(i));
  for(const track of tracks)for(let i=0;i<n;i++)out[i]+=(track[offset+i]||0)/tracks.length;
  return out;
}
function frequencyPeaks(levels,rate,threshold=-70){
  let peaks=[];
  for(let i=1;i<levels.length-1;i++)if(levels[i]>threshold&&levels[i]>=levels[i-1]&&levels[i]>levels[i+1]){
    const a=levels[i-1],b=levels[i],c=levels[i+1],shift=.5*(a-c)/Math.min(-.0001,a-2*b+c);
    peaks.push({hz:(i+limit(shift,-.5,.5))*rate/(2*levels.length),db:b});
  }
  return peaks.sort((a,b)=>b.db-a.db).slice(0,5);
}
function spectrumPlot(canvas,levels,rate,axis){
  const ctx=canvas.getContext("2d"),w=canvas.width,h=canvas.height,x0=51,y0=12,x1=w-16,y1=h-33;
  const nyquist=rate/2,log=axis==="Logarítmica",min=20;
  const x=hz=>x0+(x1-x0)*(log?Math.log(Math.max(min,hz)/min)/Math.log(nyquist/min):hz/nyquist);
  const y=db=>y1-(limit(db,-100,0)+100)/100*(y1-y0);
  ctx.fillStyle="#f5f6f9";ctx.fillRect(0,0,w,h);ctx.font="13px system-ui";
  ctx.strokeStyle="#d0d6e2";ctx.fillStyle="#41506a";
  for(let db=-100;db<=0;db+=20){
    const at=y(db);ctx.beginPath();ctx.moveTo(x0,at);ctx.lineTo(x1,at);ctx.stroke();ctx.fillText(db,11,at+4);
  }
  for(const f of log?[20,100,500,2000,10000]:[0,.25,.5,.75,1].map(x=>Math.round(nyquist*x))){
    if(f>nyquist)continue;
    const at=x(f);ctx.beginPath();ctx.moveTo(at,y0);ctx.lineTo(at,y1);ctx.stroke();
    ctx.textAlign=f===nyquist?"right":"center";ctx.fillText(f>=1000?(f/1000)+"k":String(f),at,y1+20);
  }
  ctx.textAlign="left";ctx.fillText("Hz",w-28,h-2);
  ctx.strokeStyle="#b3232d";ctx.lineWidth=2;ctx.beginPath();
  levels.forEach((db,i)=>{const hz=i*nyquist/levels.length;if(log&&hz<min)return;const xx=x(hz),yy=y(db);ctx.lineTo(xx,yy);});
  ctx.stroke();
}
function mountMic(ctx,add,onFrame){
  const {state,say}=ctx;
  let starting=false,analyser=null,source=null;
  function stop(){
    cancelAnimationFrame(state.micFrame);state.micFrame=0;
    source?.disconnect();source=null;analyser?.disconnect();analyser=null;
    stopStream(state.mic);state.mic=null;toggle.disabled=false;toggle.textContent="Activar micrófono";
  }
  const toggle=add("Activar micrófono",async()=>{
    if(starting)return;
    if(state.mic){stop();say("Micrófono detenido.");ctx.schedule();return;}
    starting=true;toggle.disabled=true;
    let stream;
    try{
      const a=audioContext();await a.resume();stream=await micStream();
      if(state.closed){stopStream(stream);return;}
      source=a.createMediaStreamSource(stream);analyser=a.createAnalyser();analyser.fftSize=8192;analyser.smoothingTimeConstant=.55;
      source.connect(analyser);state.mic=stream;toggle.textContent="Detener micrófono";say("Micrófono activo.");
      function loop(){if(!state.mic)return;onFrame(analyser,a.sampleRate,ctx);state.micFrame=requestAnimationFrame(loop);}
      loop();
    }catch(e){stopStream(stream);stop();throw e;}
    finally{starting=false;toggle.disabled=false;}
  });
  state.closeMic=()=>{state.closed=true;stop();};
  state.stopMic=stop;
}
AU.espectro={
  source:true,export:false,help:"Carga un audio y mueve el instante de análisis, o activa el micrófono para ver el espectro en directo.",
  empty:"Selecciona un archivo o activa el micrófono.",
  fields:[slide("offset","Posición en el archivo (%)",0,0,100),choice("resolution","Tamaño FFT",["2048","4096","8192"],"8192"),choice("axis","Escala de frecuencias",["Logarítmica","Lineal"])],
  loaded({state,set}){state.stopMic?.();set("offset",0);},
  render([{data:a}],v,{state}){
    if(state.mic)return {message:"Micrófono activo."};
    const n=Number(v.resolution),offset=Math.round((v.offset/100)*Math.max(0,a.length-n));
    const levels=fftDb(extractWindow(a,offset,n)),peaks=frequencyPeaks(levels,a.sampleRate);
    return {listen:a,draw:canvas=>spectrumPlot(canvas,levels,a.sampleRate,v.axis),message:`Análisis desde ${time(offset/a.sampleRate)}.`,info:peaks.map(p=>`${p.hz.toFixed(1)} Hz · ${p.db.toFixed(1)} dBFS`)};
  },
  mount(ctx,add){
    let last=0,levels;
    mountMic(ctx,add,(analyser,rate,{canvas,info,values,player})=>{
      if(performance.now()-last<85)return;
      last=performance.now();if(!player.paused)player.pause();
      if(analyser.fftSize!==Number(values.resolution))analyser.fftSize=Number(values.resolution);
      if(!levels||levels.length!==analyser.frequencyBinCount)levels=new Float32Array(analyser.frequencyBinCount);
      analyser.getFloatFrequencyData(levels);canvas.hidden=false;spectrumPlot(canvas,levels,rate,values.axis);
      const peaks=frequencyPeaks(levels,rate).slice(0,3);
      info.textContent=peaks.map(p=>p.hz.toFixed(1)+" Hz").join(" · ");
    });
  },
  suspend({state}){state.stopMic?.();},
  close({state}){state.closeMic?.();}
};
function pitchOf(data,rate){
  const stride=4,n=Math.floor(data.length/stride),x=new Float32Array(n);
  let avg=0,power=0;
  for(let i=0;i<n;i++){const p=i*stride;x[i]=(data[p]+data[p+1]+data[p+2]+data[p+3])/4;avg+=x[i];}
  avg/=n;for(let i=0;i<n;i++){x[i]-=avg;power+=x[i]*x[i];}
  if(Math.sqrt(power/n)<.006)return 0;
  const r=rate/stride,min=Math.max(2,Math.floor(r/1600)),max=Math.min(n/2,Math.ceil(r/42)),scores=new Float32Array(max+2);
  let sum=0;
  for(let lag=1;lag<=max+1;lag++){
    let diff=0;
    for(let i=0;i<n-max-1;i++){const d=x[i]-x[i+lag];diff+=d*d;}
    sum+=diff;scores[lag]=sum?diff*lag/sum:1;
  }
  let best=-1;
  for(let lag=min;lag<=max;lag++)if(scores[lag]<.22&&scores[lag]<=scores[lag-1]&&scores[lag]<scores[lag+1]){best=lag;break;}
  if(best<0)return 0;
  const a=scores[best-1],b=scores[best],c=scores[best+1],shift=.5*(a-c)/Math.max(.00001,a-2*b+c);
  return r/(best+limit(shift,-.5,.5));
}
AU.afinador={
  help:"Activa el micrófono y toca una nota sostenida cerca de él. La frecuencia de La4 se puede cambiar.",
  heading:"Nota detectada",
  fields:[numeric("a4","Referencia La4 (Hz)",440,400,480)],
  mount(ctx,add){
    const display=el("div","—","au-meter"),detail=el("p","Esperando señal.");
    ctx.stage.append(display,detail);
    let last=0,data;
    mountMic(ctx,add,(analyser,rate,{values})=>{
      if(performance.now()-last<100)return;
      last=performance.now();if(!data)data=new Float32Array(analyser.fftSize);
      analyser.getFloatTimeDomainData(data);
      const hz=pitchOf(data,rate);
      if(!hz){display.textContent="—";detail.textContent="Toca una nota sostenida.";return;}
      const note=69+12*Math.log2(hz/values.a4),closest=Math.round(note),cents=Math.round((note-closest)*100);
      display.textContent=noteName(closest);
      detail.textContent=`${hz.toFixed(1)} Hz · ${cents>0?"+":""}${cents} cents · ${Math.abs(cents)<=4?"Afinada":cents<0?"Baja":"Alta"}.`;
    });
  },
  suspend({state}){state.stopMic?.();},
  close({state}){state.closeMic?.();}
};
function spectrogram(a,v){
  const w=680,h=280,n=Number(v.size),plot=bandedCanvas(w+69,h+45),ctx=plot.getContext("2d");
  const max=Math.min(Number(v.max),a.sampleRate/2),frame=ctx.createImageData(w,h);
  for(let x=0;x<w;x++){
    const offset=Math.round(x/(w-1)*Math.max(0,a.length-n));
    const levels=fftDb(extractWindow(a,offset,n));
    for(let y=0;y<h;y++){
      const hz=(h-1-y)/(h-1)*max;
      const db=levels[Math.min(levels.length-1,Math.round(hz*n/a.sampleRate))],g=limit((db-v.floor)/-v.floor,0,1);
      const i=(y*w+x)*4;
      frame.data[i]=18+237*g;frame.data[i+1]=18+182*g*g;frame.data[i+2]=39+138*g*(1-g);frame.data[i+3]=255;
    }
  }
  ctx.fillStyle="#f5f6f9";ctx.fillRect(0,0,plot.width,plot.height);ctx.putImageData(frame,52,6);
  ctx.fillStyle="#33415b";ctx.font="12px system-ui";
  for(let i=0;i<=4;i++){const f=max*i/4;ctx.fillText(f>=1000?Number((f/1000).toFixed(2))+" kHz":Math.round(f)+" Hz",3,13+h*(1-i/4));}
  for(let i=0;i<=5;i++){const x=52+w*i/5;ctx.textAlign=i===5?"right":i===0?"left":"center";ctx.fillText(time(a.duration*i/5),x,h+28);}
  return plot;
}
AU.espectrograma={
  source:true,help:"Las zonas más claras representan más energía. Ajusta el intervalo de frecuencias y el rango visible.",
  fields:[choice("size","Tamaño FFT",["512","1024","2048","4096"],"1024"),choice("max","Frecuencia máxima (Hz)",["2000","5000","10000","20000"],"10000"),slide("floor","Nivel mínimo (dBFS)",-78,-110,-30)],
  downloadLabel:"Descargar gráfico PNG",
  render([{data:a}],v,{state}){
    const key=v.size+"/"+v.max+"/"+v.floor;
    if(state.analysisSource!==a||state.analysisKey!==key){state.analysisSource=a;state.analysisKey=key;state.graph=spectrogram(a,v);}
    const graph=state.graph;
    return {listen:a,graph,message:`${time(a.duration)} · ${Math.min(Number(v.max),a.sampleRate/2)} Hz visibles.`,draw(canvas){
      canvas.width=graph.width;canvas.height=graph.height;canvas.getContext("2d").drawImage(graph,0,0);
    }};
  },
  async save(r){
    const blob=await new Promise(resolve=>r.graph.toBlob(resolve));
    if(!blob)throw Error("No se pudo exportar la imagen.");
    saveAudioFile("espectrograma.png",blob);
  }
};
async function readMidi(file){
  if(file.size<14||file.size>5000000)throw Error("Selecciona un MIDI de hasta 5 MB.");
  const bytes=new Uint8Array(await file.arrayBuffer()),view=new DataView(bytes.buffer);
  const name=offset=>String.fromCharCode(...bytes.slice(offset,offset+4));
  if(name(0)!=="MThd"||view.getUint32(4)<6)throw Error("El archivo no tiene una cabecera MIDI válida.");
  const format=view.getUint16(8),count=view.getUint16(10),division=view.getUint16(12);
  if(format>2||!count||count>256||!division)throw Error("El formato o número de pistas MIDI no es compatible.");
  const tracks=[],tempos=[];let offset=8+view.getUint32(4),totalNotes=0;
  for(let t=0;t<count;t++){
    if(offset+8>bytes.length||name(offset)!=="MTrk")throw Error("Falta una pista MIDI válida.");
    const end=offset+8+view.getUint32(offset+4);
    if(end>bytes.length)throw Error("El archivo MIDI está incompleto.");
    let p=offset+8,tick=0,running=0,title="Pista "+(t+1);
    const active=new Map(),notes=[];
    const ascii=new TextDecoder();
    function byte(){if(p>=end)throw Error("Evento MIDI incompleto.");return bytes[p++];}
    function variable(){
      let n=0;
      for(let j=0;j<4;j++){const b=byte();n=n*128+(b&127);if(!(b&128))return n;}
      throw Error("Valor MIDI de longitud variable inválido.");
    }
    function add(n){
      if(++totalNotes>120000)throw Error("El archivo contiene más de 120 000 notas.");
      notes.push(n);
    }
    while(p<end){
      tick+=variable();
      if(tick>10000000000)throw Error("La duración del archivo MIDI supera el límite.");
      let status=byte();
      if(status<128){if(!running)throw Error("El archivo contiene un estado MIDI inválido.");p--;status=running;}
      if(status===255){
        const type=byte(),n=variable();
        if(p+n>end)throw Error("Evento MIDI incompleto.");
        if(type===3)title=ascii.decode(bytes.subarray(p,p+Math.min(n,160)))||title;
        if(type===81&&n===3){
          const us=bytes[p]*65536+bytes[p+1]*256+bytes[p+2];if(us&&tempos.length<20000)tempos.push({tick,us,track:t});
        }
        p+=n;if(type===47)break;
      }else if(status===240||status===247){
        running=0;const n=variable();p+=n;if(p>end)throw Error("Evento MIDI incompleto.");
      }else{
        if(status<128||status>=240)throw Error("El archivo contiene un evento MIDI incompatible.");
        running=status;const type=status>>4,ch=status&15,n=byte(),v=(type===12||type===13)?0:byte();
        if(n>127||v>127)throw Error("Evento de canal MIDI inválido.");
        if(type===8||type===9){
          const k=ch*128+n;
          if(type===9&&v){if(!active.has(k))active.set(k,[]);active.get(k).push({note:n,start:tick,velocity:v,channel:ch});}
          else if(active.get(k)?.length){const queue=active.get(k);add({...queue.shift(),end:tick});if(!queue.length)active.delete(k);}
        }
      }
    }
    for(const queue of active.values())for(const note of queue)add({...note,end:tick});
    tracks.push({title,notes,ticks:tick});offset=end;
  }
  return {name:nameStem(file.name),format,division,tracks,tempos:tempos.sort((a,b)=>a.tick-b.tick)};
}
function midiScale(m){
  if(m.division&0x8000){const f=256-(m.division>>8),fps=f===29?29.97:f,steps=m.division&255;if(!steps||!fps)throw Error("División SMPTE inválida.");return {unit:"segundos",step:fps*steps};}
  return {unit:"pulsos",step:m.division};
}
function midiGraph(canvas,notes,from,to,scale){
  const ctx=canvas.getContext("2d"),w=canvas.width,h=canvas.height,left=38,right=w-10,top=12,bottom=h-28;
  const x=t=>left+(right-left)*(t-from)/(to-from);
  let low=127,high=0;
  for(const n of notes){low=Math.min(low,n.note);high=Math.max(high,n.note);}
  if(high<low){low=48;high=72;}else {low=Math.max(0,low-2);high=Math.min(127,high+2);}
  const row=(bottom-top)/(high-low+1),y=n=>top+(high-n)*row;
  ctx.fillStyle="#f5f6f9";ctx.fillRect(0,0,w,h);
  ctx.font="11px system-ui";ctx.strokeStyle="#d8deea";ctx.fillStyle="#3e4b63";
  for(let n=low;n<=high;n++){
    if((high-low>27&&n%12!==0)||(high-low>12&&n%3!==0))continue;
    const at=y(n);ctx.beginPath();ctx.moveTo(left,at);ctx.lineTo(right,at);ctx.stroke();ctx.fillText(noteName(n),4,at+Math.min(12,row));
  }
  for(let i=0;i<=5;i++){
    const p=left+(right-left)*i/5,t=(from+(to-from)*i/5)/scale.step;
    ctx.textAlign=i===5?"right":i===0?"left":"center";ctx.fillText(Number(t.toFixed(2)),p,bottom+17);
  }
  const ink=["#b3232d","#3262ba","#206f68","#945595","#a35e25"];
  for(const note of notes){
    if(note.end<from||note.start>to)continue;
    const xa=Math.max(left,x(note.start)),xb=Math.min(right,x(note.end));
    ctx.fillStyle=ink[note.track%ink.length];ctx.fillRect(xa,y(note.note)+1,Math.max(1,xb-xa),Math.max(1,row-2));
  }
}
AU.midi={
  source:true,accept:".mid,.midi,audio/midi",read:readMidi,export:false,
  help:"Selecciona un MIDI para ver las notas. La pista 0 muestra todas las pistas juntas. Ajusta el zoom y la posición para explorar el tiempo.",
  fields:[numeric("track","Número de pista (0 = todas)",0,0,256),slide("zoom","Ampliación horizontal",1,1,24),slide("offset","Desplazamiento (%)",0,0,100)],
  loaded({set,canvas}){set("track",0);set("zoom",1);set("offset",0);canvas.height=320;},
  render([m],v){
    const track=Math.round(v.track);
    if(track>m.tracks.length)throw Error("El archivo tiene "+m.tracks.length+" pistas.");
    const scale=midiScale(m),selected=m.tracks.map((x,i)=>({...x,index:i})).filter((x,i)=>!track||track===i+1);
    const notes=selected.flatMap(t=>t.notes.map(n=>({...n,track:t.index}))),total=Math.max(1,...selected.map(t=>t.ticks)),length=total/v.zoom,from=(total-length)*v.offset/100;
    const visible=m.tempos.filter(t=>!track||m.format===1||t.track===track-1);
    const info=[...selected.map(t=>`${t.index+1}. ${t.title} · ${t.notes.length} notas`),...visible.slice(0,60).map(t=>`${Number((60000000/t.us).toFixed(2))} BPM · ${Number((t.tick/scale.step).toFixed(2))} ${scale.unit} · Pista ${t.track+1}`)];
    if(visible.length>60)info.push(`Se muestran 60 de ${visible.length} cambios de tempo.`);
    if(!visible.length&&scale.unit==="pulsos")info.push("Tempo inicial por defecto: 120 BPM.");
    return {draw:c=>midiGraph(c,notes,from,from+length,scale),message:`Formato MIDI ${m.format} · ${m.tracks.length} pistas · ${notes.length} notas · Eje en ${scale.unit}.`,info};
  }
};
