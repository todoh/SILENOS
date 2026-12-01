"use strict";

const vSeqReady=ctx=>!!ctx.state.frames?.length;
const vSeqSelected=ctx=>vClamp(ctx.values.index-1,0,Math.max(0,(ctx.state.frames?.length||1)-1));
const vFrameIndex=vNumber("index","Número de fotograma",1,1,300);
const vFrameDelay=vNumber("delay","Duración del fotograma seleccionado (s)",1,.02,30,.01);
const vShape=vSelect("shape","Proporción del lienzo",["16:9","9:16","1:1","4:3","Original"]);
const vFitField=vSelect("fit","Ajuste de la imagen",["Contener","Cubrir"]);
const vBgField=vColor("bg","Fondo","#10131a");
function vComposeSize(v,source){
  const ratio={"16:9":16/9,"9:16":9/16,"1:1":1,"4:3":4/3,Original:source?source.width/source.height:16/9}[v.shape]||16/9;
  const w=ratio>=1?v.width:Math.round(v.width*ratio),h=ratio>=1?Math.round(v.width/ratio):v.width;
  return [Math.max(1,w),Math.max(1,h)];
}
function vChooseFrame(ctx,index){
  const f=ctx.state.frames?.[index];
  if(!f)return;
  ctx.set("index",index+1);ctx.set("delay",Number(f.delay.toFixed(3)));
}
function vFrameChange(key,ctx){
  if(ctx.state.playing)vStopSequence(ctx);
  if(!vSeqReady(ctx))return;
  const i=vSeqSelected(ctx);
  if(key==="index")vChooseFrame(ctx,i);
  if(key==="delay"){ctx.state.frames[i].delay=ctx.values.delay;vFramesChanged(ctx);}
}
function vFramesChanged(ctx){
  ctx.state.framesVersion=(ctx.state.framesVersion||0)+1;ctx.returnPreview();ctx.sync();
}
function vFrameEdit(op){
  return ctx=>{
    vStopSequence(ctx);
    const list=ctx.state.frames,i=vSeqSelected(ctx);
    if(!list?.length)return;
    if(op==="copy"){
      if(list.length>=300)throw Error("El editor admite hasta 300 fotogramas.");
      list.splice(i+1,0,{...list[i],name:list[i].name+" (copia)"});vChooseFrame(ctx,i+1);
    }else if(op==="remove"){
      list.splice(i,1);if(list.length)vChooseFrame(ctx,Math.min(i,list.length-1));else ctx.show("empty");
    }else{
      const j=vClamp(i+op,0,list.length-1);[list[i],list[j]]=[list[j],list[i]];vChooseFrame(ctx,j);
    }
    vFramesChanged(ctx);
  };
}
function vFrameButtons(copy=true){
  return [vButton("Mover antes",vFrameEdit(-1),{when:vSeqReady}),vButton("Mover después",vFrameEdit(1),{when:vSeqReady}),
    ...(copy?[vButton("Duplicar fotograma",vFrameEdit("copy"),{when:vSeqReady})]:[]),vButton("Eliminar fotograma",vFrameEdit("remove"),{when:vSeqReady})];
}
function vFrameList(ctx){
  const frames=ctx.state.frames||[],i=vSeqSelected(ctx),key=[ctx.state.framesVersion||0,i].join("/");
  if(key===ctx.state.framesUI)return;ctx.state.framesUI=key;
  const total=frames.reduce((n,f)=>n+f.delay,0);
  ctx.info.replaceChildren(vEl("p",frames.length+" fotogramas · "+vSec(total)+"."));
  if(!frames.length)return;
  const list=vEl("div",null,"vi-review");
  frames.slice(0,100).forEach((f,j)=>{
    const row=vEl("div"),b=vEl("button",`${j+1}. ${f.name||"Fotograma"}`);
    b.type="button";b.setAttribute("aria-pressed",String(i===j));b.onclick=()=>{vChooseFrame(ctx,j);ctx.returnPreview();};
    row.append(b,vEl("span",vSec(f.delay)));list.append(row);
  });
  if(frames.length>100)list.append(vEl("p","Usa el número de fotograma para seleccionar cualquiera de los restantes."));
  ctx.info.append(list);
}
async function vLoadPictures(files,ctx,delay,append){
  if(files.length>150||files.reduce((n,f)=>n+f.size,0)>160000000)throw Error("Selecciona hasta 150 imágenes con un máximo total de 160 MB.");
  const old=append?ctx.state.frames||[]:[];
  if(files.length+old.length>300)throw Error("La secuencia admite hasta 300 imágenes.");
  let pixels=old.reduce((n,f)=>n+f.canvas.width*f.canvas.height,0);
  const added=[];
  for(const [i,file] of files.entries()){
    const canvas=await vOpenImage(file,ctx.signal);
    pixels+=canvas.width*canvas.height;
    if(pixels>64000000)throw Error("El conjunto de imágenes supera el límite. Usa imágenes más pequeñas o menos fotografías.");
    added.push({canvas,delay,name:file.name});
    ctx.progress((i+1)/files.length,"Abriendo imágenes…");
  }
  vCancel(ctx.signal);ctx.state.frames=[...old,...added];vChooseFrame(ctx,old.length);vFramesChanged(ctx);
  return added.length+" imágenes añadidas.";
}
function vOnPictures(_,files,ctx){return ctx.job(job=>vLoadPictures(files,job,job.values.delay||.1,true));}
function vSeqPreview(ctx,{original=false}={}){
  const f=ctx.state.frames?.[vSeqSelected(ctx)];
  if(f){
    const v=ctx.values,size=original?vSize(f.canvas.width,f.canvas.height,850):vComposeSize({...v,width:Math.min(850,v.width)},f.canvas);
    ctx.draw((c,out)=>{
      if(!original){c.fillStyle=v.bg;c.fillRect(0,0,out.width,out.height);}else c.clearRect(0,0,out.width,out.height);
      vFit(c,f.canvas,0,0,out.width,out.height,original?"Contener":v.fit);
    },...size);
  }
  vFrameList(ctx);
}
async function vSequenceVideo(ctx,name,frames=ctx.state.frames){
  const v=ctx.values,size=vComposeSize(v,frames[0].canvas);
  const blob=await vFramesVideo(frames,{size,fit:v.fit,bg:v.bg,fade:v.fade,format:v.format,fps:v.fps,signal:ctx.signal,progress:ctx.progress});
  vCancel(ctx.signal);ctx.output(blob,name+"."+vExtension(blob));return "Vídeo disponible · "+size.join(" × ")+" px · "+vSec(frames.reduce((n,f)=>n+f.delay,0))+".";
}
async function vSequenceGif(ctx,name,original=false){
  const v=ctx.values,frames=ctx.state.frames;
  const size=original?vSize(frames[0].canvas.width,frames[0].canvas.height,v.width):vComposeSize({...v,width:Math.min(720,v.width)},frames[0].canvas);
  if(size[0]*size[1]*frames.length>64000000)throw Error("Reduce el tamaño o la cantidad de fotogramas para exportar el GIF.");
  const all=[];
  for(const [i,f] of frames.entries()){
    const c=vCanvas(...size),d=vContext(c);
    if(!original){d.fillStyle=v.bg;d.fillRect(0,0,c.width,c.height);}
    vFit(d,f.canvas,0,0,c.width,c.height,original?"Contener":v.fit);all.push({...f,canvas:c});
    if(i%8===0)await vDelay(0,ctx.signal);
  }
  const gif=await vGIF(all,{loops:v.loops,signal:ctx.signal,progress:ctx.progress});
  return vGifPreview(ctx,gif,name+".gif",true);
}
function vPlaySequence(ctx,original=false){
  const frames=(ctx.state.frames||[]).map(f=>({...f})),v={...ctx.values};
  if(!frames.length)return;
  ctx.state.previewToken=(ctx.state.previewToken||0)+1;
  if(ctx.state.playing){ctx.state.playing=false;ctx.returnPreview();ctx.say("Vista previa detenida.");return;}
  ctx.state.playing=true;
  const token=ctx.state.previewToken,at=performance.now(),size=original?vSize(frames[0].canvas.width,frames[0].canvas.height,800):vComposeSize({...v,width:Math.min(v.width,800)},frames[0].canvas);
  const work=vFrameDrawer(frames,{size,fit:v.fit,bg:v.bg||"#ffffff",fade:v.fade});
  ctx.returnPreview();
  function draw(t){
    if(ctx.state.previewToken!==token||!ctx.state.playing)return;
    const elapsed=(t-at)/1000;
    if(elapsed>=work.duration){ctx.state.playing=false;ctx.returnPreview();ctx.say("Vista previa completada.");return;}
    ctx.draw(c=>work.draw(c,elapsed),...size);requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}
function vStopSequence({state}){state.playing=false;state.previewToken=(state.previewToken||0)+1;}
VI["video-imagenes"]={
  help:"Añade las fotos, ordénalas y ajusta la duración individual. Usa el control de fundido para suavizar el cambio entre imágenes.",
  fields:[vFile("images","Añadir imágenes",vImages,true),vFrameIndex,vFrameDelay,...vFrameButtons(false),vShape,vFitField,vBgField,
    vNumber("fade","Fundido entre fotos (s)",.2,0,3,.05),...vBasicVideo()],
  onFiles:vOnPictures,change:vFrameChange,
  preview(ctx){if(!ctx.state.playing)vSeqPreview(ctx);},close:vStopSequence,
  actions:[vButton("Reproducir o detener vista previa",ctx=>vPlaySequence(ctx),{when:vSeqReady}),vRender("Exportar vídeo",ctx=>vSequenceVideo(ctx,"video-de-imagenes"),vSeqReady)]
};
VI["editar-gif"]={
  help:"Abre un GIF, selecciona un fotograma y ajusta su duración. Puedes moverlo, duplicarlo o eliminarlo.",
  fields:[vFile("gif","Abrir GIF","image/gif,.gif"),vFrameIndex,vFrameDelay,...vFrameButtons(),vNumber("width","Lado mayor de salida (px)",720,64,1920),vNumber("loops","Repeticiones (0 = infinito)",0,0,100)],
  onFiles(_,files,ctx){
    return ctx.job(async job=>{
      const {frames,loops}=await vReadGIF(files[0],job.signal,job.progress);
      vStopSequence(job);job.state.frames=frames;job.set("loops",loops);vChooseFrame(job,0);vFramesChanged(job);
      return frames.length+" fotogramas importados.";
    });
  },
  change:vFrameChange,
  preview(ctx){if(!ctx.state.playing)vSeqPreview(ctx,{original:true});},close:vStopSequence,
  actions:[vButton("Reproducir o detener vista previa",ctx=>vPlaySequence(ctx,true),{when:vSeqReady}),vRender("Exportar GIF editado",ctx=>vSequenceGif(ctx,"gif-editado",true),vSeqReady)]
};
const vLapseReady=ctx=>ctx.values.kind==="Vídeo"?ctx.isReady():vSeqReady(ctx);
VI.timelapse={
  source:true,help:"Crea un vídeo acelerado a partir de un archivo o una serie de fotos. En el modo vídeo puedes exportar fotogramas muestreados a intervalos.",
  fields:[vSelect("kind","Material",["Vídeo","Serie de fotos"]),vFile("images","Añadir imágenes",vImages,true),...vClipFields(),
    vSelect("method","Modo con vídeo",["Muestrear fotogramas","Acelerar reproducción"]),vNumber("interval","Intervalo de muestreo de vídeo (s)",.25,.02,3600,.01),
    vNumber("speed","Velocidad en modo acelerado (×)",4,1,16,.25),vFrameIndex,...vFrameButtons(false),vShape,vFitField,vBgField,...vBasicVideo()],
  loaded(ctx){vLoadPart(ctx);ctx.set("kind","Vídeo");},
  onFiles(_,files,ctx){return ctx.job(async job=>{const message=await vLoadPictures(files,job,1/job.values.fps,true);job.set("kind","Serie de fotos");job.returnPreview();return message;});},
  preview(ctx){
    const {state,values:v}=ctx;
    if(v.kind==="Serie de fotos"){vSeqPreview(ctx);if(!vSeqReady(ctx)&&!["image","video","audio"].includes(state.view))ctx.show("empty");}
    else if(ctx.isReady()){
      if(["empty","canvas"].includes(state.view))ctx.show("media");
      const duration=Math.max(0,Math.min(v.end,ctx.media.duration)-v.start),n=Math.ceil(duration/v.interval-.00001),total=v.method==="Muestrear fotogramas"?n/v.fps:duration/v.speed;
      const line=(v.method==="Muestrear fotogramas"?n+" fotogramas · ":"")+"Duración estimada "+vSec(total)+".";
      if(ctx.info.textContent!==line)ctx.info.textContent=line;
    }
  },
  actions:[vRender("Exportar time-lapse",async ctx=>{
    const v=ctx.values;
    if(v.kind==="Serie de fotos")return vSequenceVideo(ctx,"time-lapse",ctx.state.frames.map(f=>({...f,delay:1/v.fps})));
    const m=ctx.require(),part=vPart(m,v),size=vSize(m.videoWidth,m.videoHeight,v.width);
    if(v.method==="Acelerar reproducción"&&v.speed<=4)return vEdited(ctx,{part,rate:v.speed,sound:false,name:"time-lapse"});
    const step=v.method==="Acelerar reproducción"?v.speed/v.fps:v.interval;
    const frames=await vSample(ctx.state.file,{start:part[0],end:part[1],interval:step,size,max:300,signal:ctx.signal,progress:vSubProgress(ctx,0,.65)});
    frames.forEach(f=>f.delay=1/v.fps);
    const out=await vFramesVideo(frames,{size,format:v.format,fps:v.fps,signal:ctx.signal,progress:vSubProgress(ctx,.65,.35)});
    vCancel(ctx.signal);ctx.output(out,"time-lapse."+vExtension(out));return frames.length+" muestras · "+vSec(frames.length/v.fps)+".";
  },vLapseReady)]
};
function vWrap(c,text,max){
  const lines=[];
  for(const row of text.split("\n")){
    let line="";
    for(const word of row.split(/\s+/).filter(Boolean)){
      const n=line?line+" "+word:word;
      if(line&&c.measureText(n).width>max){lines.push(line);line=word;}else line=n;
    }
    lines.push(line);
  }
  return lines.slice(0,10);
}
function vTitle(ctx,out,t,v){
  const w=out.width,h=out.height,base=Math.min(w,h),margin=w*.08;
  ctx.save();ctx.fillStyle=v.bg;ctx.fillRect(0,0,w,h);
  const duration=v.seconds,edge=Math.min(v.transition,duration/2),fade=edge?vClamp(Math.min(t/edge,(duration-t)/edge),0,1):1;
  let y=h*.42;
  const size=v.size*base/100;
  ctx.fillStyle=v.ink;ctx.font=`700 ${size}px system-ui`;ctx.textBaseline="middle";ctx.textAlign="center";
  const lines=vWrap(ctx,v.title,w-2*margin),subtitle=v.subtitle;
  const height=(lines.length-1)*size*1.15;
  if(v.effect==="Fundido")ctx.globalAlpha=fade;
  if(v.effect==="Deslizar"){ctx.globalAlpha=fade;y+=(1-fade)*h*.16;}
  if(v.effect==="Créditos")y=h+size-(h+height+size*3)*(t/duration);
  else y-=height/2;
  lines.forEach((line,i)=>ctx.fillText(line,w/2,y+i*size*1.15,w-2*margin));
  ctx.font=`400 ${size*.42}px system-ui`;
  vWrap(ctx,subtitle,w-2*margin).forEach((line,i)=>ctx.fillText(line,w/2,y+height+size*(1.1+i*.6),w-2*margin));
  ctx.restore();
}
const vTitleFields=[vArea("title","Título o créditos","Tu próximo vídeo"),vArea("subtitle","Subtítulo","Una cartela de SILENOS"),
  vShape,vBgField,vColor("ink","Color del texto","#ffffff"),vRange("size","Tamaño del texto (%)",10,3,30),vSelect("effect","Animación",["Fundido","Deslizar","Créditos","Sin movimiento"]),
  vNumber("seconds","Duración (s)",3,.2,20,.1),vNumber("transition","Duración de la transición (s)",.45,0,5,.05),
  vRange("time","Posición de vista previa (%)",50,0,100),...vBasicVideo()];
VI.cartelas={
  help:"Escribe el título y el subtítulo. Usa el control de posición para comprobar distintas fases de la animación.",
  fields:vTitleFields,
  preview(ctx){
    const v=ctx.values;if(ctx.state.playing)return;
    const size=vComposeSize({...v,width:Math.min(900,v.width)});
    ctx.draw((c,out)=>vTitle(c,out,v.seconds*v.time/100,v),...size);
  },
  close:vStopSequence,
  actions:[vButton("Reproducir o detener vista previa",ctx=>{
    if(ctx.state.playing){vStopSequence(ctx);ctx.returnPreview();return;}
    const v={...ctx.values},size=vComposeSize({...v,width:Math.min(850,v.width)}),start=performance.now();
    ctx.state.playing=true;const token=ctx.state.previewToken=(ctx.state.previewToken||0)+1;
    function loop(now){
      if(!ctx.state.playing||ctx.state.previewToken!==token)return;
      const t=(now-start)/1000;
      if(t>=v.seconds){vStopSequence(ctx);ctx.returnPreview();return;}
      ctx.draw((c,out)=>vTitle(c,out,t,v),...size);requestAnimationFrame(loop);
    }
    ctx.returnPreview();requestAnimationFrame(loop);
  }),vRender("Exportar cartela en vídeo",async ctx=>{
    const v=ctx.values,canvas=vCanvas(...vComposeSize(v)),c=vContext(canvas);
    const blob=await vRealtime({canvas,draw:t=>vTitle(c,canvas,t,v),duration:v.seconds,fps:v.fps,type:vFormat(v.format),signal:ctx.signal,progress:ctx.progress});
    vCancel(ctx.signal);ctx.output(blob,"cartela."+vExtension(blob));return "Cartela exportada · "+vSec(v.seconds)+".";
  },()=>true),vButton("Exportar secuencia PNG en ZIP",async ctx=>{
    const v=ctx.values,count=Math.ceil(v.seconds*v.fps),canvas=vCanvas(...vComposeSize(v)),c=vContext(canvas),files=[];
    if(count>300||count*canvas.width*canvas.height>135000000)throw Error("La secuencia es demasiado grande. Reduce el tiempo, la resolución o los fotogramas por segundo.");
    for(let i=0;i<count;i++){
      vCancel(ctx.signal);vTitle(c,canvas,i/v.fps,v);files.push([`cartela-${String(i+1).padStart(4,"0")}.png`,await vBlob(canvas)]);
      ctx.progress((i+1)/count,"Creando secuencia PNG…");
    }
    const zip=await vZip(files);vCancel(ctx.signal);vSave("cartela-png.zip",zip);return files.length+" fotogramas exportados.";
  },{job:true})]
};
function vStopMotionCamera(ctx){
  ctx.state.cameraOpening=null;
  vStop(ctx.state.camera);ctx.state.camera=null;
  if(ctx.state.cameraView){vDisposeMedia(ctx.state.cameraView);ctx.state.cameraView=null;}
  cancelAnimationFrame(ctx.state.cameraLoop);
}
VI["stop-motion"]={
  help:"Importa fotos o activa la cámara. Con la cámara abierta, la imagen anterior aparece como guía y puedes disparar cada fotograma.",
  fields:[vFile("images","Añadir imágenes",vImages,true),vFrameIndex,vNumber("delay","Duración del fotograma (s)",.1,.02,30,.01),
    ...vFrameButtons(),vRange("onion","Guía del fotograma anterior (%)",40,0,100),vShape,vFitField,vBgField,...vBasicVideo(),vNumber("loops","Repeticiones GIF (0 = infinito)",0,0,100)],
  onFiles:vOnPictures,change:vFrameChange,
  preview(ctx){if(!ctx.state.camera&&!ctx.state.playing)vSeqPreview(ctx);},
  close(ctx){vStopSequence(ctx);vStopMotionCamera(ctx);},
  actions:[vButton("Activar cámara",async ctx=>{
    if(ctx.state.camera||ctx.state.cameraOpening)return;
    if(!navigator.mediaDevices?.getUserMedia)throw Error("La cámara requiere HTTPS o localhost.");
    const ticket={};ctx.state.cameraOpening=ticket;ctx.say("Esperando permiso para usar la cámara…");ctx.sync();
    let stream;
    try{stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:1280},height:{ideal:720}},audio:false});}
    catch(e){throw vCaptureError(e);}
    finally{if(ctx.state.cameraOpening===ticket&&!stream)ctx.state.cameraOpening=null;}
    if(ctx.state.cameraOpening!==ticket){vStop(stream);return;}
    ctx.state.cameraOpening=null;ctx.state.camera=stream;
    vStopSequence(ctx);
    const video=vEl("video");video.srcObject=ctx.state.camera;video.muted=true;video.playsInline=true;ctx.state.cameraView=video;
    try{await video.play();}
    catch(e){vStopMotionCamera(ctx);throw e;}
    ctx.returnPreview();ctx.say("Cámara lista. Captura un fotograma cuando quieras.");
    function loop(){
      if(!ctx.state.camera)return;
      if(video.videoWidth){
        const size=vSize(video.videoWidth,video.videoHeight,850),prev=ctx.state.frames?.at(-1);
        ctx.draw((c,out)=>{
          c.globalAlpha=1;c.drawImage(video,0,0,out.width,out.height);
          if(prev&&ctx.values.onion){c.globalAlpha=ctx.values.onion/100;vFit(c,prev.canvas,0,0,out.width,out.height);c.globalAlpha=1;}
        },...size);
      }
      ctx.state.cameraLoop=requestAnimationFrame(loop);
    }
    loop();ctx.sync();
  },{when:ctx=>!ctx.state.camera&&!ctx.state.cameraOpening}),vButton("Capturar fotograma",ctx=>{
    const video=ctx.state.cameraView;if(!video?.videoWidth)throw Error("Espera a que la cámara esté lista.");
    const frames=ctx.state.frames ||= [];
    if(frames.length>=300)throw Error("El editor admite hasta 300 fotogramas.");
    const c=vFrameOf(video,1280);
    if(frames.reduce((n,f)=>n+f.canvas.width*f.canvas.height,0)+c.width*c.height>64000000)throw Error("Se alcanzó el límite de memoria de la secuencia.");
    frames.push({canvas:c,delay:ctx.values.delay,name:"Captura "+(frames.length+1)});vChooseFrame(ctx,frames.length-1);vFramesChanged(ctx);vFrameList(ctx);
    ctx.say("Fotograma "+frames.length+" capturado.");
  },{when:ctx=>!!ctx.state.camera}),vButton("Cerrar cámara",ctx=>{vStopMotionCamera(ctx);ctx.returnPreview();if(!vSeqReady(ctx))ctx.show("empty");ctx.say("Cámara cerrada.");},{when:ctx=>!!ctx.state.camera}),
  vButton("Reproducir o detener vista previa",ctx=>{vStopMotionCamera(ctx);vPlaySequence(ctx);},{when:vSeqReady}),
  vRender("Exportar stop-motion en vídeo",ctx=>vSequenceVideo(ctx,"stop-motion"),vSeqReady),
  vButton("Exportar stop-motion en GIF",ctx=>vSequenceGif(ctx,"stop-motion"),{job:true,when:vSeqReady})]
};
