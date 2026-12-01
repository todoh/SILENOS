"use strict";

const vReady=ctx=>ctx.isReady();
const vRender=(label,run,when=vReady)=>vButton(label,run,{primary:true,job:true,when});
const vWidth=vNumber("width","Lado mayor máximo (px)",1280,160,1920);
const vFPS=vNumber("fps","Fotogramas por segundo",25,5,60);
const vBasicVideo=()=>[vWidth,vFPS,vFormatField()];
const vDrawFull=(c,m,out)=>c.drawImage(m,0,0,out.width,out.height);
const vClipFields=()=>[...vParts(),vNow("start","Marcar inicio aquí"),vNow("end","Marcar fin aquí")];
function vMountTransport(ctx){
  const box=vEl("div",null,"vi-actions"),position=vEl("input"),time=vEl("output","0 s");
  position.type="range";position.min=0;position.max=1000;position.step=1;position.value=0;
  position.setAttribute("aria-label","Posición de la vista previa");
  const b=vEl("button","Reproducir vista previa");b.type="button";
  b.onclick=async()=>{
    try{const m=ctx.require();ctx.returnPreview();if(m.paused)await m.play();else m.pause();}
    catch(e){ctx.say(e.message,true);}
  };
  position.oninput=()=>{if(!ctx.isReady())return;ctx.media.currentTime=ctx.media.duration*Number(position.value)/1000;ctx.returnPreview();};
  const update=()=>{if(!ctx.isReady())return;position.value=Math.round(ctx.media.currentTime/ctx.media.duration*1000);time.value=vSec(ctx.media.currentTime);};
  ctx.media.addEventListener("timeupdate",update);ctx.media.addEventListener("seeked",update);
  ctx.media.addEventListener("play",()=>b.textContent="Pausar vista previa");
  ctx.media.addEventListener("pause",()=>b.textContent="Reproducir vista previa");
  box.append(b,position,time);ctx.stage.after(box);
}
async function vEdited(ctx,options={}){
  const {values:v,signal,progress,state}=ctx,m=ctx.require();
  m.pause();
  const [start,end]=options.part||[0,m.duration],size=options.size||vSize(m.videoWidth,m.videoHeight,v.width);
  const blob=await vTranscode(state.file,{start,end,rate:options.rate,sound:options.sound,pitch:options.pitch,mute:options.mute,size,draw:options.draw||vDrawFull,format:v.format,fps:v.fps,signal,progress});
  vCancel(signal);ctx.output(blob,vBase(state.file.name)+"-"+(options.name||"editado")+"."+vExtension(blob));
  return "Vídeo exportado · "+size.join(" × ")+" px · "+vSec((end-start)/(options.rate||1))+".";
}
VI.recortador={
  source:true,help:"Busca el punto con el reproductor y usa los botones para marcarlo. Escucha el tramo antes de descargar.",
  fields:[...vClipFields(),vCheck("sound","Conservar audio",true),...vBasicVideo()],loaded:vLoadPart,
  actions:[vButton("Reproducir tramo",async ctx=>{
    const media=ctx.require(),[start,end]=vPart(media,ctx.values);
    ctx.returnPreview();ctx.state.stopClip?.();
    const stop=()=>{if(media.currentTime>=end){media.pause();cleanup();}};
    const cleanup=()=>media.removeEventListener("timeupdate",stop);
    ctx.state.stopClip=cleanup;
    await vSeek(media,start);media.addEventListener("timeupdate",stop);await media.play();
  },{when:vReady}),vRender("Descargar clip",ctx=>vEdited(ctx,{part:vPart(ctx.require(),ctx.values),sound:ctx.values.sound,name:"recorte"}))]
};
function vFrameOf(media,width=1920){
  const size=vSize(media.videoWidth,media.videoHeight,width),c=vCanvas(...size);
  vContext(c).drawImage(media,0,0,c.width,c.height);return c;
}
function vStillFields(){return [vSelect("imageFormat","Formato de imagen",["PNG","JPEG"]),vNumber("width","Lado mayor máximo (px)",1920,160,3840)];}
const vMime=v=>v.imageFormat==="JPEG"?"image/jpeg":"image/png";
const vExt=v=>v.imageFormat==="JPEG"?"jpg":"png";
function vMarks(text,duration){
  const values=text.split(/[\n;\s]+/).filter(Boolean).map(t=>t.includes(":")?vParseTime(t):Number(t.replace(",",".")));
  if(values.some(t=>t===null||!Number.isFinite(t)||t<0||t>duration))throw Error("Las marcas deben quedar dentro del vídeo. Usa segundos, separados por espacios o saltos de línea.");
  return [...new Set(values)].sort((a,b)=>a-b);
}
async function vCollectStills(ctx,times,limit){
  const opened=await vOpenVideo(ctx.state.file,ctx.signal),result=[];
  try{
    const size=vSize(opened.video.videoWidth,opened.video.videoHeight,limit);
    if(times.length*size[0]*size[1]>48000000)throw Error("Reduce el número o la resolución de las capturas.");
    for(const [i,t] of times.entries()){
      await vSeek(opened.video,t,ctx.signal);
      result.push({canvas:vFrameOf(opened.video,limit),time:t});
      ctx.progress((i+1)/times.length,"Extrayendo capturas…");
    }
    return result;
  }finally{opened.close();}
}
VI.fotogramas={
  source:true,help:"Pausa en el fotograma deseado o exporta una serie. Las marcas aceptan segundos separados por espacios o saltos de línea.",
  fields:[...vStillFields(),vNumber("step","Paso al avanzar o retroceder (s)",.04,.001,30,.001),vNumber("interval","Cadencia de la serie (s)",1,.04,3600,.01),vArea("marks","Marcas para la serie (opcional)")],
  actions:[vButton("Retroceder",ctx=>vSeek(ctx.require(),ctx.media.currentTime-ctx.values.step),{when:vReady}),
    vButton("Avanzar",ctx=>vSeek(ctx.require(),ctx.media.currentTime+ctx.values.step),{when:vReady}),
    vRender("Descargar fotograma actual",async ctx=>{
      const m=ctx.require();m.pause();const time=m.currentTime,blob=await vBlob(vFrameOf(m,ctx.values.width),vMime(ctx.values));vCancel(ctx.signal);
      ctx.output(blob,"fotograma-"+Math.round(time*1000)+"ms."+vExt(ctx.values));return "Fotograma capturado en "+vClock(time)+".";
    }),
    vButton("Descargar serie ZIP",async ctx=>{
      const m=ctx.require(),v=ctx.values;
      let times=vMarks(v.marks,m.duration);
      if(!times.length){
        const count=Math.ceil(m.duration/v.interval);
        if(count>100)throw Error("La cadencia generaría más de 100 capturas. Auméntala o indica marcas.");
        times=Array.from({length:count},(_,i)=>i*v.interval);
      }
      if(times.length>100)throw Error("Introduce hasta 100 marcas.");
      const frames=await vCollectStills(ctx,times,v.width),files=[];
      for(const [i,f] of frames.entries()){
        vCancel(ctx.signal);files.push([`fotograma-${String(i+1).padStart(3,"0")}-${Math.round(f.time*1000)}ms.${vExt(v)}`,await vBlob(f.canvas,vMime(v))]);
      }
      const zip=await vZip(files);vCancel(ctx.signal);vSave("fotogramas.zip",zip);return files.length+" capturas exportadas.";
    },{job:true,when:vReady})]
};
VI["hojas-miniaturas"]={
  source:true,help:"Indica cuántas miniaturas quieres o escribe las marcas exactas. La hoja incluye las marcas de tiempo si las activas.",
  fields:[vNumber("rows","Filas",4,1,10),vNumber("cols","Columnas",3,1,10),vNumber("cell","Ancho de cada miniatura (px)",320,96,640),
    vNumber("gap","Margen y separación (px)",12,0,40),vCheck("times","Mostrar marcas de tiempo",true),vArea("marks","Marcas de tiempo (opcional)"),vSelect("imageFormat","Formato",["PNG","JPEG"])],
  actions:[vRender("Crear hoja de miniaturas",async ctx=>{
    const m=ctx.require(),v=ctx.values,marks=vMarks(v.marks,m.duration),count=v.rows*v.cols;
    if(marks.length>count)throw Error("Las marcas superan el número de celdas.");
    const times=marks.length?marks:Array.from({length:count},(_,i)=>(i+.5)*m.duration/count);
    const frameWidth=v.cell,frameHeight=Math.max(1,Math.round(frameWidth*m.videoHeight/m.videoWidth)),tag=v.times?26:0;
    const rows=Math.ceil(times.length/v.cols),w=v.gap+(frameWidth+v.gap)*v.cols,h=v.gap+(frameHeight+tag+v.gap)*rows,canvas=vCanvas(w,h),c=vContext(canvas);
    c.fillStyle="#f5f5f7";c.fillRect(0,0,w,h);c.font="14px system-ui";c.textBaseline="middle";
    const frames=await vCollectStills(ctx,times,Math.max(frameWidth,frameHeight));
    for(const [i,f] of frames.entries()){
      const x=v.gap+(i%v.cols)*(frameWidth+v.gap),y=v.gap+Math.floor(i/v.cols)*(frameHeight+tag+v.gap);
      c.drawImage(f.canvas,x,y,frameWidth,frameHeight);
      if(tag){c.fillStyle="#171820";c.fillText(vClock(f.time),x+2,y+frameHeight+13);}
    }
    const blob=await vBlob(canvas,vMime(v));vCancel(ctx.signal);ctx.output(blob,"hoja-de-miniaturas."+vExt(v));
    return times.length+" miniaturas exportadas.";
  })]
};
const vGifFields=()=>[vNumber("width","Lado mayor del GIF (px)",360,64,720),vNumber("fps","Fotogramas por segundo",10,2,30),vNumber("loops","Repeticiones (0 = infinito)",0,0,100)];
function vSubProgress(ctx,offset,span){return (n,msg)=>ctx.progress(offset+n*span,msg);}
async function vClipSamples(ctx,max=300){
  const m=ctx.require(),v=ctx.values,[start,end]=vPart(m,v),size=vSize(m.videoWidth,m.videoHeight,v.width);
  return {frames:await vSample(ctx.state.file,{start,end,fps:v.fps,max,size,signal:ctx.signal,progress:vSubProgress(ctx,0,.68)}),size,start,end};
}
function vGifPreview(ctx,blob,name,download){
  vCancel(ctx.signal);ctx.state.gifOutput=blob;ctx.output(blob,name,{download});ctx.sync();
  return "GIF listo · "+vFmt.format(blob.size/1024)+" KB.";
}
VI["video-gif"]={
  source:true,help:"Marca el tramo y ajusta resolución y cadencia. Genera el GIF para ver el peso real antes de descargar.",
  fields:[...vClipFields(),...vGifFields()],loaded(ctx){vLoadPart(ctx);ctx.state.gifOutput=null;},
  change(_,ctx){ctx.state.gifOutput=null;},
  actions:[vRender("Generar vista previa GIF",async ctx=>{
    const {frames}=await vClipSamples(ctx),gif=await vGIF(frames,{loops:ctx.values.loops,signal:ctx.signal,progress:vSubProgress(ctx,.68,.32)});
    return vGifPreview(ctx,gif,"clip.gif",false);
  }),vButton("Descargar GIF",ctx=>vSave("clip.gif",ctx.state.gifOutput),{when:ctx=>!!ctx.state.gifOutput})]
};
VI["extraer-audio"]={
  source:true,help:"Marca el tramo y extrae el audio. Escúchalo antes de guardar el WAV.",
  fields:vClipFields(),loaded(ctx){vLoadPart(ctx);ctx.state.wave=null;},change(_,ctx){ctx.state.wave=null;},
  actions:[vRender("Extraer y escuchar",async ctx=>{
    const [start,end]=vPart(ctx.require(),ctx.values);
    if(end-start>180)throw Error("Extrae fragmentos de hasta 180 segundos.");
    const {channels,rate}=await vAudioSlice(ctx.state.file,start,end,ctx.signal);
    const blob=vWAV(channels,rate);ctx.state.wave=blob;
    ctx.output(blob,"audio.wav",{download:false});return channels.length+" canales · "+rate+" Hz · "+vSec(channels[0].length/rate)+".";
  }),vButton("Descargar WAV",ctx=>vSave("audio.wav",ctx.state.wave),{when:ctx=>!!ctx.state.wave})]
};
function vMuteIntervals(value,duration){
  const ranges=[];
  for(const line of value.split(/\r?\n/).map(l=>l.trim()).filter(Boolean)){
    const match=line.match(/^(\d+(?:[.,]\d+)?)\s*(?:-|→|;)\s*(\d+(?:[.,]\d+)?)$/);
    if(!match)throw Error("Usa un intervalo por línea, por ejemplo 1.5 - 4.2.");
    const a=Number(match[1].replace(",",".")),b=Number(match[2].replace(",","."));
    if(a>=b||b>duration+.001)throw Error("Cada intervalo debe tener inicio y fin válidos dentro del vídeo.");
    ranges.push([a,Math.min(b,duration)]);
  }
  return ranges;
}
VI.silenciador={
  source:true,help:"Quita el audio completo o escribe los intervalos que quieres silenciar (un par de tiempos por línea).",
  fields:[vSelect("mode","Silenciar",["Vídeo completo","Solo intervalos"]),vArea("intervals","Intervalos en segundos (ejemplo: 1.5 - 4.2)"),...vBasicVideo()],
  preview(ctx){
    if(!ctx.isReady())return;const v=ctx.values,m=ctx.media;
    try{m.muted=v.mode==="Vídeo completo"||vMuteIntervals(v.intervals,m.duration).some(([a,b])=>m.currentTime>=a&&m.currentTime<b);}catch{m.muted=false;}
  },
  actions:[vRender("Descargar vídeo silenciado",ctx=>{
    const v=ctx.values,partial=v.mode==="Solo intervalos",mute=partial?vMuteIntervals(v.intervals,ctx.require().duration):[];
    if(partial&&!mute.length)throw Error("Introduce al menos un intervalo.");
    return vEdited(ctx,{sound:partial,mute,name:"silenciado"});
  })]
};
function vRotationSize(m,v,max){
  return vSize(...(Number(v.angle)%180?[m.videoHeight,m.videoWidth]:[m.videoWidth,m.videoHeight]),max);
}
function vRotateDraw(ctx,video,canvas,v){
  const w=canvas.width,h=canvas.height,rot=Number(v.angle),swap=rot%180!==0;
  ctx.save();ctx.clearRect(0,0,w,h);ctx.translate(w/2,h/2);ctx.rotate(rot*Math.PI/180);ctx.scale(v.flipX?-1:1,v.flipY?-1:1);
  const iw=swap?h:w,ih=swap?w:h;ctx.drawImage(video,-iw/2,-ih/2,iw,ih);ctx.restore();
}
VI.rotador={
  source:true,help:"Selecciona el giro o el volteo. La vista previa muestra el encuadre final. El audio se conserva en la exportación.",
  fields:[vSelect("angle","Giro en sentido horario",["0","90","180","270"]),vCheck("flipX","Voltear horizontalmente"),vCheck("flipY","Voltear verticalmente"),...vBasicVideo()],
  mount:vMountTransport,
  preview(ctx){if(ctx.isReady())ctx.draw((c,out)=>vRotateDraw(c,ctx.media,out,ctx.values),...vRotationSize(ctx.media,ctx.values,900));},
  actions:[vRender("Descargar vídeo girado",ctx=>vEdited(ctx,{size:vRotationSize(ctx.require(),ctx.values,ctx.values.width),draw:(c,m,canvas)=>vRotateDraw(c,m,canvas,ctx.values),name:"girado"}))]
};
function vCropBox(m,v){
  const x=vClamp(Math.round(v.x),0,m.videoWidth-1),y=vClamp(Math.round(v.y),0,m.videoHeight-1);
  let w=vClamp(Math.round(v.w),1,m.videoWidth-x),h=vClamp(Math.round(v.h),1,m.videoHeight-y);
  const ratio={"1:1":1,"4:5":.8,"16:9":16/9,"9:16":9/16}[v.ratio];
  if(ratio){w=Math.max(1,Math.min(w,Math.round(h*ratio)));h=Math.max(1,Math.min(h,Math.round(w/ratio)));}
  return [x,y,w,h];
}
VI.encuadre={
  source:true,help:"Arrastra sobre el fotograma para seleccionar una región. Cambia la acción para mover o redimensionar el marco existente. También puedes introducir medidas.",
  fields:[vSelect("gesture","Acción al arrastrar",["Nueva selección","Mover marco","Cambiar tamaño"]),vSelect("ratio","Proporción",["Libre","1:1","4:5","16:9","9:16"]),
    vNumber("x","Izquierda (px)",0,0,8192),vNumber("y","Arriba (px)",0,0,8192),vNumber("w","Ancho (px)",1,1,8192),vNumber("h","Alto (px)",1,1,8192),...vBasicVideo()],
  loaded({media,set,state}){set("x",0);set("y",0);set("w",media.videoWidth);set("h",media.videoHeight);state.crop=null;},
  mount:vMountTransport,
  draw(phase,p,ctx){
    if(!ctx.isReady())return;
    const {media:m,state:s,values:v,set}=ctx,a=[p[0]*m.videoWidth,p[1]*m.videoHeight];
    if(phase==="cancel"){s.crop=null;return;}
    if(phase==="down"){s.crop={a,box:vCropBox(m,v),gesture:v.gesture};return;}
    if(!s.crop)return;
    const {a:b,box:[x,y,w,h],gesture}=s.crop;
    const rect=gesture==="Mover marco"?[vClamp(x+a[0]-b[0],0,m.videoWidth-w),vClamp(y+a[1]-b[1],0,m.videoHeight-h),w,h]:
      gesture==="Cambiar tamaño"?[x,y,w+a[0]-b[0],h+a[1]-b[1]]:[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1])];
    if(rect[2]>=1&&rect[3]>=1){const r=vCropBox(m,{...v,x:rect[0],y:rect[1],w:rect[2],h:rect[3]});["x","y","w","h"].forEach((k,i)=>set(k,r[i]));}
    if(phase==="up")s.crop=null;
  },
  preview(ctx){
    if(!ctx.isReady())return;
    const m=ctx.media,size=vSize(m.videoWidth,m.videoHeight,900),[x,y,w,h]=vCropBox(m,ctx.values);
    ctx.draw((c,out)=>{
      vDrawFull(c,m,out);
      const xx=x*out.width/m.videoWidth,yy=y*out.height/m.videoHeight,ww=w*out.width/m.videoWidth,hh=h*out.height/m.videoHeight;
      c.fillStyle="#111b3299";c.fillRect(0,0,out.width,yy);c.fillRect(0,yy,xx,hh);c.fillRect(xx+ww,yy,out.width-xx-ww,hh);c.fillRect(0,yy+hh,out.width,out.height-yy-hh);
      c.strokeStyle="#fff";c.lineWidth=2;c.strokeRect(xx,yy,ww,hh);
    },...size);
  },
  actions:[vRender("Descargar vídeo con encuadre",ctx=>{
    const [x,y,w,h]=vCropBox(ctx.require(),ctx.values),size=vSize(w,h,ctx.values.width);
    return vEdited(ctx,{size,draw:(c,m,out)=>c.drawImage(m,x,y,w,h,0,0,out.width,out.height),name:"encuadre"});
  })]
};
VI.velocidad={
  source:true,help:"La vista previa aplica el cambio de velocidad. Elige si se conserva el tono y si el vídeo final debe incluir audio.",
  fields:[vRange("speed","Velocidad (×)",1,.25,4,.05),vCheck("pitch","Mantener tono",true),vCheck("sound","Incluir audio",true),...vBasicVideo()],
  preview(ctx){
    if(!ctx.isReady())return;const {media:m,values:v}=ctx;
    m.playbackRate=v.speed;m.preservesPitch=v.pitch;m.muted=!v.sound;
    const value=vSec(m.duration/v.speed)+" de duración estimada.";
    if(ctx.info.textContent!==value)ctx.info.textContent=value;
  },
  actions:[vRender("Descargar vídeo con velocidad aplicada",ctx=>vEdited(ctx,{rate:ctx.values.speed,pitch:ctx.values.pitch,sound:ctx.values.sound,name:"velocidad"}))]
};
VI.reversa={
  source:true,help:"Usa un tramo corto. El límite es de 240 fotogramas y depende de la resolución. La opción con audio invierte también las muestras de sonido.",
  fields:[...vClipFields(),vNumber("width","Lado mayor (px)",480,96,1080),vNumber("fps","Fotogramas por segundo",18,4,30),vCheck("sound","Invertir también el audio"),vFormatField()],
  loaded(ctx){vLoadPart(ctx);ctx.set("end",Math.min(ctx.values.end,8));},
  actions:[vRender("Exportar vídeo en reversa",async ctx=>{
    const {frames,size,start,end}=await vClipSamples(ctx,240);
    const sound=ctx.values.sound?await vAudioSlice(ctx.state.file,start,end,ctx.signal,true):null;
    const blob=await vFramesVideo(frames.reverse(),{size,format:ctx.values.format,signal:ctx.signal,progress:vSubProgress(ctx,.68,.32),fps:ctx.values.fps,sound});
    vCancel(ctx.signal);ctx.output(blob,"video-reversa."+vExtension(blob));return "Vídeo invertido · "+vSec(end-start)+".";
  })]
};
VI["ida-vuelta"]={
  source:true,help:"Recorta un tramo corto. El recorrido alterna avance y reversa. Los fotogramas de giro aparecen una sola vez por ciclo.",
  fields:[...vClipFields(),...vGifFields(),vNumber("cycles","Ciclos en el vídeo",2,1,10),vFormatField()],
  loaded(ctx){vLoadPart(ctx);ctx.set("end",Math.min(ctx.values.end,4));},
  actions:[vRender("Crear GIF de ida y vuelta",ctx=>vPingPong(ctx,false)),vButton("Crear vídeo de ida y vuelta",ctx=>vPingPong(ctx,true),{job:true,when:vReady})]
};
async function vPingPong(ctx,video){
  const {frames,size}=await vClipSamples(ctx,150);
  if(frames.length<3)throw Error("Selecciona un tramo de al menos tres fotogramas.");
  const round=[...frames,...frames.slice(1,-1).reverse()];
  const v=ctx.values;
  if(video){
    const timeline=Array.from({length:v.cycles},()=>round).flat();
    const blob=await vFramesVideo(timeline,{size,fps:v.fps,format:v.format,signal:ctx.signal,progress:vSubProgress(ctx,.68,.32)});
    vCancel(ctx.signal);ctx.output(blob,"ida-y-vuelta."+vExtension(blob));return v.cycles+" ciclos exportados.";
  }
  const blob=await vGIF(round,{loops:v.loops,signal:ctx.signal,progress:vSubProgress(ctx,.68,.32)});
  return vGifPreview(ctx,blob,"ida-y-vuelta.gif",true);
}
function vWatermarkDraw(c,m,out,t,v,logo){
  vDrawFull(c,m,out);
  if(t<v.start||(v.end>v.start&&t>v.end))return;
  const limit=Math.min(out.width,out.height),margin=v.margin*limit/100;
  const right=v.position.endsWith("derecha"),bottom=v.position.startsWith("Abajo"),center=v.position==="Centro";
  c.save();c.globalAlpha=v.opacity/100;
  const pos=(total,len,end)=>center?(total-len)/2:end?total-margin-len:margin;
  if(v.kind==="Logotipo"&&logo){
    const scale=Math.min(out.width*v.size/100/logo.width,(out.height-2*margin)/logo.height);
    const w=logo.width*scale,h=logo.height*scale;c.drawImage(logo,pos(out.width,w,right),pos(out.height,h,bottom),w,h);
  }else if(v.kind==="Texto"){
    const font=Math.max(6,limit*v.size/200),max=out.width-margin*2;
    c.font=`700 ${font}px system-ui`;c.textBaseline="top";c.fillStyle=v.color;
    c.shadowColor="#0009";c.shadowBlur=font*.14;
    const w=Math.min(c.measureText(v.text).width,max);c.fillText(v.text,pos(out.width,w,right),pos(out.height,font*1.12,bottom),max);
  }
  c.restore();
}
VI["marca-agua"]={
  source:true,help:"Elige texto o imagen. Usa el fin del intervalo para que la marca desaparezca antes de terminar el vídeo.",
  fields:[vSelect("kind","Tipo",["Texto","Logotipo"]),vText("text","Texto","SILENOS"),vFile("logo","Abrir logotipo",vImages),vColor("color","Color del texto","#ffffff"),
    vSelect("position","Posición",["Abajo derecha","Abajo izquierda","Arriba derecha","Arriba izquierda","Centro"]),vRange("size","Tamaño (%)",20,2,85),vRange("opacity","Opacidad (%)",70,0,100),
    vRange("margin","Margen (%)",5,0,25),...vParts(),...vBasicVideo()],
  loaded:vLoadPart,mount:vMountTransport,
  async onFiles(_,files,ctx){ctx.state.logo=await vOpenImage(files[0]);ctx.set("kind","Logotipo");ctx.refresh();},
  preview(ctx){if(ctx.isReady())ctx.draw((c,out)=>vWatermarkDraw(c,ctx.media,out,ctx.media.currentTime,ctx.values,ctx.state.logo),...vSize(ctx.media.videoWidth,ctx.media.videoHeight,900));},
  actions:[vRender("Descargar vídeo con marca",ctx=>{
    if(ctx.values.kind==="Logotipo"&&!ctx.state.logo)throw Error("Selecciona primero el archivo del logotipo.");
    vPart(ctx.require(),ctx.values);
    return vEdited(ctx,{draw:(c,m,out,t)=>vWatermarkDraw(c,m,out,t,ctx.values,ctx.state.logo),name:"marca"});
  })]
};
function vBarDraw(c,m,out,t,v){
  vDrawFull(c,m,out);
  const w=out.width,h=out.height,g=Math.max(1,Math.round(h*v.thickness/100)),p=vClamp(t/m.duration,0,1);
  const y=v.place==="Arriba"?0:h-g;
  c.fillStyle=v.track;c.fillRect(0,y,w,g);c.fillStyle=v.color;
  c.fillRect(v.direction==="Derecha a izquierda"?w*(1-p):0,y,w*p,g);
}
VI["barra-progreso"]={
  source:true,help:"Personaliza la barra y adelanta la vista previa para verla en cualquier punto del vídeo.",
  fields:[vColor("color","Color de la barra","#db283a"),vColor("track","Color de la pista","#1b1c21"),vRange("thickness","Grosor (% de la altura)",1.5,.3,12,.1),
    vSelect("place","Posición",["Abajo","Arriba"]),vSelect("direction","Dirección",["Izquierda a derecha","Derecha a izquierda"]),...vBasicVideo()],
  mount:vMountTransport,
  preview(ctx){if(ctx.isReady())ctx.draw((c,out)=>vBarDraw(c,ctx.media,out,ctx.media.currentTime,ctx.values),...vSize(ctx.media.videoWidth,ctx.media.videoHeight,900));},
  actions:[vRender("Descargar vídeo con barra",ctx=>vEdited(ctx,{draw:(c,m,out,t)=>vBarDraw(c,m,out,t,ctx.values),name:"barra"}))]
};
function vSceneSignature(canvas){
  const data=vContext(canvas).getImageData(0,0,canvas.width,canvas.height).data;
  return Uint8Array.from({length:data.length/4*3},(_,i)=>data[Math.floor(i/3)*4+i%3]);
}
function vSceneRows(ctx){
  const detected=ctx.state.cuts||[];
  ctx.info.replaceChildren(vEl("p",detected.length+" candidatos · "+detected.filter(r=>r.keep).length+" confirmados."));
  const list=vEl("div",null,"vi-review");
  for(const [i,r] of detected.entries()){
    const row=vEl("div"),img=vEl("img"),check=vEl("input"),label=vEl("label"),go=vEl("button","Ir a "+vClock(r.time));
    img.src=r.thumbnail;img.alt="Candidato "+(i+1);
    check.type="checkbox";check.checked=r.keep;
    check.onchange=()=>{r.keep=check.checked;ctx.info.firstChild.textContent=detected.length+" candidatos · "+detected.filter(x=>x.keep).length+" confirmados.";ctx.sync();};
    label.append(check,document.createTextNode("Confirmar"));
    go.type="button";go.onclick=async()=>{ctx.returnPreview();await vSeek(ctx.media,r.time);};
    row.append(img,label,go,vEl("span",vFmt.format(r.score)+" %"));list.append(row);
  }
  ctx.info.append(list);
}
VI["cortes-escena"]={
  source:true,help:"El detector compara fotogramas consecutivos. Reduce el intervalo para buscar cortes más finos y confirma las detecciones que quieras exportar.",
  fields:[...vParts(),vNumber("step","Intervalo de muestreo (s)",.25,.05,10,.05),vRange("sensitivity","Sensibilidad (%)",55,1,100),vNumber("distance","Separación mínima entre candidatos (s)",.35,.05,10,.05),vSelect("marks","Formato de marcas",["CSV","JSON"])],
  loaded(ctx){vLoadPart(ctx);ctx.state.cuts=[];ctx.info.replaceChildren();},
  actions:[vRender("Analizar cortes",async ctx=>{
    const m=ctx.require(),v=ctx.values,[start,end]=vPart(m,v),count=Math.ceil((end-start)/v.step),cutoff=45-v.sensitivity*.41;
    if(count>1600)throw Error("El análisis admite hasta 1 600 muestras. Aumenta el intervalo o reduce el tramo.");
    const source=await vOpenVideo(ctx.state.file,ctx.signal),tiny=vCanvas(48,27),draw=vContext(tiny),detected=[];
    try{
      let last=null;
      for(let i=0;i<count;i++){
        const t=Math.min(end-.0005,start+i*v.step);
        await vSeek(source.video,t,ctx.signal);draw.drawImage(source.video,0,0,48,27);
        const bins=vSceneSignature(tiny);
        if(last){
          let score=0;for(let j=0;j<bins.length;j++)score+=Math.abs(bins[j]-last[j]);score=score*100/(bins.length*255);
          const prev=detected.at(-1);
          if(score>=cutoff&&(!prev||t-prev.time>=v.distance||score>prev.score)){
            const r={time:t,score,keep:true,thumbnail:vFrameOf(source.video,140).toDataURL("image/jpeg",.7)};
            if(prev&&t-prev.time<v.distance)detected[detected.length-1]=r;
            else if(detected.length<400)detected.push(r);
          }
        }
        last=bins;ctx.progress((i+1)/count,"Buscando cambios de escena…");
      }
      ctx.state.cuts=detected;vSceneRows(ctx);return detected.length+" candidatos para revisar.";
    }finally{source.close();}
  }),vButton("Descargar marcas confirmadas",ctx=>{
    const rows=ctx.state.cuts.filter(x=>x.keep).map(x=>({segundos:Number(x.time.toFixed(3)),tiempo:vClock(x.time),cambio:Number(x.score.toFixed(2))}));
    if(ctx.values.marks==="JSON")vSave("cortes.json",JSON.stringify(rows,null,2),"application/json");
    else vSave("cortes.csv","segundos,tiempo,cambio\r\n"+rows.map(r=>[r.segundos,r.tiempo,r.cambio].join(",")).join("\r\n"),"text/csv");
  },{when:ctx=>ctx.state.cuts?.some(x=>x.keep)})]
};
