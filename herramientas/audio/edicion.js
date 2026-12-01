"use strict";

AU.grabadora={
  help:"Pulsa Iniciar y concede acceso al micrófono. Puedes pausar la toma, continuarla y escucharla al detenerla.",
  fields:[],
  render(_,v,{state}){
    if(!state.take)return {canExport:false,message:state.recording?"Grabación en curso.":"Pulsa Iniciar grabación."};
    return {audio:state.take,message:"Toma lista · "+time(state.take.duration)+"."};
  },
  mount(ctx,add){
    const {state,say,schedule}=ctx;
    let opening=false,discard=false;
    const start=add("Iniciar grabación",async()=>{
      if(opening||state.recorder?.state==="recording"||state.recorder?.state==="paused")return;
      if(!window.MediaRecorder)throw Error("Este navegador no admite grabación de audio.");
      opening=true;start.disabled=true;
      try{
        const stream=await micStream();
        if(state.closed){stopStream(stream);return;}
        state.stream=stream;
        const recorder=new MediaRecorder(stream),chunks=[];
        state.recorder=recorder;discard=false;
        let elapsed=0,since=performance.now();
        const update=()=>{const secs=(elapsed+(recorder.state==="recording"?performance.now()-since:0))/1000;say((recorder.state==="paused"?"En pausa · ":"Grabando · ")+time(secs));if(secs>=300&&recorder.state!=="inactive")recorder.stop();};
        recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
        recorder.onerror=()=>{discard=true;if(recorder.state!=="inactive")recorder.stop();say("La grabación se interrumpió.",true);};
        recorder.onpause=()=>{elapsed+=performance.now()-since;update();};
        recorder.onresume=()=>{since=performance.now();update();};
        recorder.onstop=async()=>{
          clearInterval(state.timer);stopStream(stream);state.recording=false;
          pause.disabled=stop.disabled=true;pause.textContent="Pausar";
          if(discard||state.closed){start.disabled=false;return;}
          say("Preparando la toma…");
          try{
            const blob=new Blob(chunks,{type:recorder.mimeType});
            if(!blob.size)throw Error("La toma está vacía. Graba un fragmento un poco más largo.");
            state.take=await audioContext().decodeAudioData(await blob.arrayBuffer());
            schedule();
          }catch(e){say(e.message||"No se pudo preparar la toma.",true);}
          finally{start.disabled=false;}
        };
        recorder.start(250);state.recording=true;state.take=null;schedule();pause.disabled=stop.disabled=false;
        state.timer=setInterval(update,250);
      }catch(e){stopStream(state.stream);start.disabled=false;throw e;}
      finally{opening=false;}
    },true);
    const pause=add("Pausar",()=>{
      const rec=state.recorder;
      if(rec?.state==="recording"){rec.pause();pause.textContent="Continuar";}
      else if(rec?.state==="paused"){rec.resume();pause.textContent="Pausar";}
    });
    const stop=add("Detener",()=>{if(state.recorder?.state!=="inactive")state.recorder?.stop();});
    pause.disabled=stop.disabled=true;
  },
  suspend({state}){clearInterval(state.timer);if(state.recorder?.state!=="inactive")state.recorder?.stop();stopStream(state.stream);},
  close(ctx){ctx.state.closed=true;AU.grabadora.suspend(ctx);}
};
AU.recortador={
  source:true,fields:rangeFields(),loaded:rangeLoaded,draw:drawRange,
  help:"Arrastra sobre la forma de onda para elegir un fragmento. Puedes ajustar los tiempos con precisión en los campos.",
  render([{data}],v){
    const [start,end]=audioPortion(data,v),audio=sliceAudio(data,start,end);
    return {audio,wave:data,selections:[[start,end]],message:`${time(start)} → ${time(end)} · Fragmento de ${time(audio.duration)}.`};
  }
};
const trackNumber=()=>numeric("track","Número de pista",1,1,16);
const selectedTrack=(files,v)=>limit(Math.round(v.track)-1,0,files.length-1);
function moveTrack(by){
  return ({state,values,set})=>{
    if(!state.files.length)return;
    const i=selectedTrack(state.files,values),j=limit(i+by,0,state.files.length-1);
    [state.files[i],state.files[j]]=[state.files[j],state.files[i]];set("track",j+1);
  };
}
function joinedTracks(files,rate,channels,gap){
  const converted=files.map(x=>x.data);
  const silence=Math.round(gap*rate);
  const frames=converted.reduce((n,a)=>n+a.length,0)+silence*(files.length-1);
  const result=buffer(channels,frames,rate);let offset=0;
  for(const track of converted){
    for(let c=0;c<channels;c++)result.copyToChannel(track.getChannelData(c),c,offset);
    offset+=track.length+silence;
  }
  return result;
}
AU["unir-pistas"]={
  source:true,multiple:true,help:"Selecciona tus audios y ajusta su orden. La pausa se inserta entre pistas.",
  loaded:({set})=>set("track",1),
  fields:[trackNumber(),cmd("Mover pista antes",moveTrack(-1)),cmd("Mover pista después",moveTrack(1)),numeric("gap","Pausa entre pistas (segundos)",0,0,30,.1)],
  async render(files,v,{state}){
    if(files.length<2)throw Error("Selecciona al menos dos archivos.");
    const rate=files[0].data.sampleRate,channels=Math.min(2,Math.max(...files.map(f=>f.data.numberOfChannels)));
    const items=[];
    for(const f of files)items.push({data:await cachedFormat(f,rate,channels,state)});
    const info=files.map((f,i)=>`${i+1}. ${f.file.name} · ${time(f.data.duration)}${i===selectedTrack(files,v)?" · seleccionada":""}`);
    return {audio:joinedTracks(items,rate,channels,v.gap),info};
  }
};
function cachedFormat(file,rate,channels,state){
  let formats=(state.formats ||= new WeakMap()).get(file);
  if(!formats){formats=new Map();state.formats.set(file,formats);}
  const key=rate+"/"+channels;
  if(!formats.has(key))formats.set(key,resample(file.data,rate,channels));
  return formats.get(key);
}
AU["conversor-wav"]={
  source:true,help:"Elige la frecuencia de muestreo y el número de canales. Se exporta WAV PCM de 16 bits.",
  fields:[choice("rate","Frecuencia de muestreo (Hz)",["Original","8000","16000","22050","44100","48000","96000"]),choice("channels","Canales",["Original","Mono","Estéreo"])],
  async render([f],v,{state}){
    const a=f.data,rate=v.rate==="Original"?a.sampleRate:Number(v.rate),channels=v.channels==="Original"?a.numberOfChannels:v.channels==="Mono"?1:2;
    const audio=await cachedFormat(f,rate,channels,state);
    return {audio,message:`${rate} Hz · ${channels} canales · PCM de 16 bits · ${time(audio.duration)}.`,
      info:v.rate==="Original"&&!f.nativeRate?["Se usa la frecuencia de decodificación del navegador para este archivo."]:null};
  }
};
AU.normalizador={
  source:true,compare:true,help:"Elige el pico de salida. El ajuste aplica la misma ganancia a toda la grabación.",
  fields:[slide("target","Pico objetivo (dBFS)",-1,-30,0,.5)],
  render([{data:a}],v,{state}){
    if(state.peakSource!==a){state.peakSource=a;state.peak=gainPeak(a);}
    const peak=state.peak,gain=peak?dbToGain(v.target)/peak:1;
    return {audio:editAudio(a,x=>x*gain),message:peak?`${peakText(peak)} → ${peakText(peak*gain)}.`:"El archivo contiene silencio."};
  }
};
AU.fundidos={
  source:true,compare:true,help:"Configura cuánto dura cada fundido. Los tiempos que excedan la duración se ajustan al archivo.",
  fields:[numeric("fadeIn","Entrada (segundos)",.5,0,120,.01),numeric("fadeOut","Salida (segundos)",.5,0,120,.01),choice("curve","Curva",["Lineal","Suave"])],
  render([{data:a}],v){
    const start=Math.min(a.length,Math.round(v.fadeIn*a.sampleRate)),end=Math.min(a.length,Math.round(v.fadeOut*a.sampleRate));
    const audio=editAudio(a,(x,i)=>{const g=edgeFade(i,a.length,start,end);return x*(v.curve==="Suave"?g*g*(3-2*g):g);});
    return {audio,message:`Entrada ${time(start/a.sampleRate)} · Salida ${time(end/a.sampleRate)}.`};
  }
};
function silenceRanges(a,threshold,minDuration){
  const n=Math.max(1,Math.round(a.sampleRate*.025)),channels=Array.from({length:a.numberOfChannels},(_,i)=>a.getChannelData(i)),ranges=[];
  const min=Math.round(a.sampleRate*minDuration);
  let start=null;
  const add=i=>{if(start!==null&&i-start>=min)ranges.push([start,i]);start=null;};
  for(let from=0;from<a.length;from+=n){
    const to=Math.min(from+n,a.length);let energy=0;
    for(const ch of channels)for(let i=from;i<to;i++)energy+=ch[i]*ch[i];
    if(Math.sqrt(energy/(channels.length*(to-from)))<threshold){if(start===null)start=from;}
    else add(from);
  }
  add(a.length);
  return ranges;
}
AU["recortar-silencios"]={
  source:true,help:"Ajusta el umbral y la duración mínima. Desmarca las pausas que quieras conservar.",
  fields:[slide("threshold","Umbral (dBFS)",-40,-80,-10),numeric("minimum","Duración mínima (segundos)",.35,.05,30,.05),numeric("keep","Margen por borde (segundos)",.025,0,1,.005)],
  loaded({state}){state.skip=new Set();state.rangeKey=null;},
  render([{data:a}],v,{state}){
    const key=v.threshold+"/"+v.minimum;
    if(state.rangeKey!==key){state.rangeKey=key;state.skip.clear();state.ranges=silenceRanges(a,dbToGain(v.threshold),v.minimum);}
    const pad=Math.round(v.keep*a.sampleRate),ranges=state.ranges;
    const remove=ranges.map(([s,e],i)=>[s+pad,e-pad,i]).filter(([s,e,i])=>s<e&&!state.skip.has(i));
    const remain=a.length-remove.reduce((n,[s,e])=>n+e-s,0),audio=buffer(a.numberOfChannels,remain,a.sampleRate);
    for(let c=0;c<a.numberOfChannels;c++){
      const src=a.getChannelData(c);let offset=0,from=0;
      for(const [s,e] of remove){audio.copyToChannel(src.subarray(from,s),c,offset);offset+=s-from;from=e;}
      audio.copyToChannel(src.subarray(from),c,offset);
    }
    return {audio,wave:a,selections:remove.map(([s,e])=>[s/a.sampleRate,e/a.sampleRate]),
      message:`${ranges.length} pausas detectadas · ${time(a.duration-remain/a.sampleRate)} seleccionados para quitar.`,
      extra(node,{schedule}){
        const list=el("div",null,"au-silences");
        ranges.forEach(([s,e],i)=>{
          const label=el("label"),check=el("input");check.type="checkbox";check.checked=!state.skip.has(i);
          check.onchange=()=>{if(check.checked)state.skip.delete(i);else state.skip.add(i);schedule();};
          label.append(check,document.createTextNode(`Quitar ${time(s/a.sampleRate)} → ${time(e/a.sampleRate)}`));list.append(label);
        });
        node.append(list);
      }};
  }
};
AU["separar-canales"]={
  source:true,help:"Elige un canal para escucharlo. Puedes descargar cada canal por separado como WAV mono.",
  fields:[choice("channel","Escuchar",["Izquierdo","Derecho"])],
  render([{data:a}],v){
    if(a.numberOfChannels<2)throw Error("El archivo es mono. Selecciona un audio con dos canales.");
    const left=sliceAudio(a,0,a.duration,0),right=sliceAudio(a,0,a.duration,1);
    return {audio:v.channel==="Izquierdo"?left:right,left,right,message:`Canal ${v.channel.toLowerCase()} · ${time(a.duration)}.`};
  },
  downloadLabel:"Descargar canal seleccionado",
  exports:[cmd("Descargar izquierdo",r=>saveAudioFile("canal-izquierdo.wav",waveBlob(r.left))),cmd("Descargar derecho",r=>saveAudioFile("canal-derecho.wav",waveBlob(r.right)))]
};
AU.balance={
  source:true,compare:true,help:"Desliza hacia el lado que quieras mantener más presente. En archivos mono, se crea una salida estéreo.",
  fields:[slide("balance","Balance (−100 izquierda, +100 derecha)",0,-100,100)],
  render([{data:a}],v){
    const p=v.balance/100,levels=[1-Math.max(0,p),1-Math.max(0,-p)];
    const audio=editAudio(a,(x,i,c)=>x*levels[c],2);
    return {audio,message:`Izquierdo ${Math.round(levels[0]*100)} % · Derecho ${Math.round(levels[1]*100)} %.`};
  }
};
AU.mezclador={
  source:true,multiple:true,help:"Carga varias pistas. Elige una por su número y ajusta su comienzo y volumen. Los picos se reducen automáticamente si la suma satura.",
  fields:[trackNumber(),numeric("offset","Comienzo de la pista (segundos)",0,0,300,.01),slide("gain","Volumen de la pista (%)",100,0,200)],
  loaded({state,set}){state.mix=new Map();set("track",1);set("offset",0);set("gain",100);},
  change(key,{state,values:v,set}){
    if(!state.files.length)return;
    const f=state.files[selectedTrack(state.files,v)];
    if(key==="track"){const [offset,gain]=state.mix.get(f)||[0,100];set("offset",offset);set("gain",gain);}
    else state.mix.set(f,[v.offset,v.gain]);
  },
  async render(files,v,{state}){
    const rate=files[0].data.sampleRate,channels=Math.min(2,Math.max(...files.map(f=>f.data.numberOfChannels)));
    const mix=files.map((f,i)=>{const [offset,gain]=state.mix.get(f)||[0,100];return {f,offset,gain,i,start:Math.round(offset*rate)};});
    const frames=Math.max(...mix.map(t=>t.start+Math.round(t.f.data.duration*rate)));
    const result=buffer(channels,frames,rate);
    for(const t of mix){
      const a=await cachedFormat(t.f,rate,channels,state);
      for(let c=0;c<channels;c++){
        const out=result.getChannelData(c),src=a.getChannelData(c);
        for(let i=0;i<src.length;i++)out[t.start+i]+=src[i]*t.gain/100;
      }
    }
    return {audio:normalizeClip(result),info:mix.map(t=>`${t.i+1}. ${t.f.file.name} · Empieza en ${time(t.offset)} · ${t.gain} %`)};
  }
};
AU.ecualizador={
  source:true,compare:true,help:"Sube o baja tres bandas. Escucha la versión original para comparar. La salida se ajusta si los picos saturan.",
  fields:[slide("low","Graves (dB)",0,-18,18),slide("mid","Medios (dB)",0,-18,18),slide("high","Agudos (dB)",0,-18,18),cmd("Restablecer bandas",({set})=>["low","mid","high"].forEach(k=>set(k,0)))],
  async render([{data:a}],v){
    const c=new OfflineAudioContext(a.numberOfChannels,a.length,a.sampleRate),source=c.createBufferSource();source.buffer=a;
    let last=source;
    for(const [type,f,db] of [["lowshelf",250,v.low],["peaking",1100,v.mid],["highshelf",3500,v.high]]){
      const b=c.createBiquadFilter();b.type=type;b.frequency.value=Math.min(a.sampleRate*.45,f);b.Q.value=.8;b.gain.value=db;
      last.connect(b);last=b;
    }
    last.connect(c.destination);source.start();return {audio:normalizeClip(await c.startRendering())};
  }
};
AU.bucle={
  source:true,export:false,help:"Elige los dos extremos sobre la onda. Inicia el bucle con su botón o usa el reproductor para escuchar el archivo completo.",
  fields:rangeFields(),draw:drawRange,loaded(ctx){stopLoop(ctx.state);rangeLoaded(ctx);},
  render([{data:a}],v,{state}){
    const [start,end]=audioPortion(a,v);
    if(state.loop){state.loop.loopStart=start;state.loop.loopEnd=end;}
    return {listen:a,wave:a,selections:[[start,end]],message:`Bucle: ${time(start)} → ${time(end)}.`};
  },
  mount(ctx,add){
    const {state,values,player}=ctx;
    const toggle=add("Reproducir bucle",async()=>{
      if(state.loop){stopLoop(state);return;}
      const a=state.files[0]?.data;if(!a)throw Error("Selecciona un archivo de audio.");
      const audio=audioContext();await audio.resume();player.pause();
      const [start,end]=audioPortion(a,values),node=audio.createBufferSource();
      node.buffer=a;node.loop=true;node.loopStart=start;node.loopEnd=end;node.connect(audio.destination);node.start(0,start);
      state.loop=node;toggle.textContent="Detener bucle";
    },true);
    state.loopButton=toggle;
    player.addEventListener("play",()=>stopLoop(state));
  },
  suspend({state}){stopLoop(state);},
  close({state}){stopLoop(state);}
};
function stopLoop(state){
  if(state.loop){state.loop.stop();state.loop.disconnect();state.loop=null;}
  if(state.loopButton)state.loopButton.textContent="Reproducir bucle";
}
AU.velocidad={
  source:true,export:false,help:"Ajusta la velocidad de escucha. Activa Mantener tono para conservar la altura de las voces o instrumentos.",
  fields:[slide("speed","Velocidad (×)",1,.25,3,.05),tick("pitch","Mantener tono",true)],
  render([{data:a}],v){return {listen:a,wave:a,message:`${v.speed}× · Duración de escucha ${time(a.duration/v.speed)}.`};},
  player(player,v){player.preservesPitch=v.pitch;player.playbackRate=v.speed;player.defaultPlaybackRate=v.speed;}
};
