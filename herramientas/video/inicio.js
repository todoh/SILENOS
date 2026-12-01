"use strict";

{
  const root=document.querySelector("#editor-video"),id=document.documentElement.dataset.tool,tool=VI[id];
  const panel=vEl("section",null,"vi-panel"),view=vEl("section",null,"vi-panel"),fields=vEl("div",null,"vi-fields");
  const stage=vEl("div",null,"vi-stage"),status=vEl("p",null,"vi-status"),info=vEl("div",null,"vi-info"),actions=vEl("div",null,"vi-actions");
  const label=vEl("p",tool.empty||(tool.source?"Selecciona un vídeo para empezar.":"Configura los ajustes para empezar."));
  const media=vEl("video"),canvas=vCanvas(640,360),resultVideo=vEl("video"),resultImage=vEl("img"),resultAudio=vEl("audio"),captions=vEl("div",null,"vi-captions");
  media.controls=resultVideo.controls=resultAudio.controls=true;media.playsInline=resultVideo.playsInline=true;
  media.preload=resultVideo.preload="metadata";resultAudio.preload="metadata";
  resultImage.alt="Resultado exportado";canvas.setAttribute("aria-label","Vista previa editable");
  media.setAttribute("aria-label","Reproducir vídeo de entrada");
  resultVideo.setAttribute("aria-label","Reproducir vídeo resultante");
  resultAudio.setAttribute("aria-label","Escuchar audio extraído");
  const progress=vEl("progress"),cancel=vEl("button","Cancelar"),jump=vEl("a","Ir a la vista previa","vi-jump");
  const reveal=vEl("button","Volver a la vista previa");
  status.setAttribute("role","status");progress.max=1;progress.setAttribute("aria-label","Progreso de la operación");
  stage.append(label,media,canvas,resultVideo,resultImage,resultAudio,captions);
  view.id="vista-video";jump.href="#vista-video";
  panel.append(vEl("h2",tool.heading||"Ajustes"),vEl("p",tool.help),jump,fields);
  view.append(vEl("h2",tool.previewHeading||"Vista y resultado"),stage,status,progress,cancel,reveal,actions,info);
  root.append(panel,view);
  const state={},values={},inputs={},buttons=[];
  let originalURL,outputURL,busy=null,closed=false,ready=false,selecting=false,renderFrame=0,pointer=null;
  const say=(message="",error=false)=>{status.textContent=message;status.toggleAttribute("data-error",error);};
  function show(which){
    for(const [node,key] of [[label,"empty"],[media,"media"],[canvas,"canvas"],[resultVideo,"video"],[resultImage,"image"],[resultAudio,"audio"]])node.hidden=key!==which;
    if(which!=="media"){captions.hidden=true;if(which!=="canvas"&&!media.srcObject)media.pause();}
    if(which!=="video"){resultVideo.pause();}
    if(which!=="audio"){resultAudio.pause();}
    reveal.hidden=!["video","image","audio"].includes(which);
    state.view=which;
  }
  function requireVideo(){if(!ready||!state.file)throw Error("Selecciona un vídeo compatible.");return media;}
  function set(key,value){
    values[key]=value;const input=inputs[key];if(!input)return;
    if(input.type==="checkbox")input.checked=value;else input.value=value;
    if(input.tagName==="TEXTAREA")values[key]=input.value;
    if(input.nextElementSibling?.tagName==="OUTPUT")input.nextElementSibling.value=input.value;
  }
  function selectable(){
    return !busy&&!selecting;
  }
  function sync(){
    for(const {b,spec} of buttons){
      b.disabled=(!selectable()&&!spec.during)||!!spec.when&&!spec.when(ctx);
    }
    for(const node of Object.values(inputs))node.disabled=!!busy;
  }
  function output(blob,name,{download=true,preview=true}={}){
    if(download)vSave(name,blob);
    if(!preview)return;
    if(outputURL)URL.revokeObjectURL(outputURL);
    outputURL=URL.createObjectURL(blob);
    if(blob.type.startsWith("video/")){
      resultVideo.src=outputURL;show("video");
      const url=outputURL;
      resultVideo.onloadeddata=async()=>{
        if(Number.isFinite(resultVideo.duration)||outputURL!==url)return;
        try{
          const done=vEvent(resultVideo,"seeked",undefined,5000);
          resultVideo.currentTime=1e10;await done;
          if(outputURL===url)resultVideo.currentTime=0;
        }catch{/* The browser can still play an unindexed recording. */}
      };
    }
    else if(blob.type.startsWith("image/")){resultImage.src=outputURL;show("image");}
    else if(blob.type.startsWith("audio/")){resultAudio.src=outputURL;show("audio");}
  }
  function draw(drawer,w,h){
    if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
    drawer(vContext(canvas),canvas);
    if(!["image","video","audio"].includes(state.view)||state.returning)show("canvas");
  }
  function returnPreview(){
    state.returning=true;
    if(["image","video","audio"].includes(state.view))show(ready?"media":"empty");
    if(tool.preview)refresh();
    else show(ready?"media":"empty");
    state.returning=false;
  }
  function changed(key){
    tool.change?.(key,ctx);
    if(["image","video","audio"].includes(state.view))returnPreview();else requestRefresh();
  }
  function refresh(){
    if(closed)return;
    try{
      tool.preview?.(ctx);
      if(tool.caption){
        const text=tool.caption(ctx);
        captions.hidden=state.view!=="media"||!text;captions.textContent=text||"";
      }
      sync();
    }catch(e){say(e.message,true);}
  }
  function requestRefresh(){
    cancelAnimationFrame(renderFrame);renderFrame=requestAnimationFrame(refresh);
  }
  async function job(task){
    if(busy)return;
    const controller=new AbortController();
    busy=controller;cancel.hidden=false;progress.hidden=false;progress.value=0;sync();say("Preparando…");
    const report=(fraction,message)=>{
      if(closed||controller.signal.aborted)return;
      progress.value=vClamp(fraction,0,1);if(message&&status.textContent!==message)say(message);
    };
    try{
      const message=await task({...ctx,values:{...values},signal:controller.signal,progress:report});
      if(closed)return;
      vCancel(controller.signal);
      if(message)say(message);else if(status.textContent.endsWith("…"))say("Operación completada.");
    }catch(e){
      if(!closed)say(controller.signal.aborted?"Operación cancelada.":e.message||"No se pudo completar la operación.",!controller.signal.aborted);
    }finally{
      busy=null;progress.hidden=cancel.hidden=true;sync();
    }
  }
  const ctx={state,values,inputs,media,canvas,view,stage,fields,info,say,show,set,refresh,changed,require:requireVideo,output,draw,returnPreview,job,sync,isReady:()=>ready};
  function add(spec,destination=fields){
    const b=vEl("button",spec.label,spec.primary?"vi-primary":"");b.type="button";
    buttons.push({b,spec});destination.append(b);
    b.onclick=async()=>{
      if(b.disabled)return;
      try{if(spec.job)await job(spec.run);else await spec.run(ctx);}
      catch(e){say(e.message||"No se pudo completar la operación.",true);}
      sync();
    };
    return b;
  }
  ctx.add=add;
  cancel.type=reveal.type="button";cancel.hidden=reveal.hidden=progress.hidden=true;
  cancel.onclick=()=>busy?.abort();
  reveal.onclick=returnPreview;
  show("empty");
  if(tool.source){
    const label=vEl("label","Archivo de vídeo"),input=vEl("input");
    input.type="file";input.accept=vVideo;inputs.video=input;label.append(input);fields.append(label);
    let revision=0;
    input.onchange=async()=>{
      const file=input.files[0];if(!file)return;
      const request=++revision;
      ready=false;selecting=true;sync();say("Abriendo vídeo…");
      try{
        const opened=await vOpenVideo(file);opened.close();
        if(request!==revision||closed)return;
        vDisposeMedia(media);
        if(originalURL)URL.revokeObjectURL(originalURL);
        originalURL=URL.createObjectURL(file);
        const loaded=vEvent(media,"loadeddata");
        media.preload="auto";media.src=originalURL;await loaded;
        if(!Number.isFinite(media.duration)){
          const done=vEvent(media,"seeked");media.currentTime=1e10;await done;
          await vSeek(media,0);
        }
        if(request!==revision||closed)return;
        state.file=file;ready=true;
        show("media");tool.loaded?.(ctx);
        say(`${media.videoWidth} × ${media.videoHeight} px · ${vFmt.format(media.duration)} s · ${vTrackPreview(file)}.`);
        refresh();
      }catch(e){if(request===revision){show("empty");say(e.message,true);}}
      finally{if(request===revision){selecting=false;sync();}}
    };
    media.addEventListener("timeupdate",requestRefresh);media.addEventListener("seeked",requestRefresh);
    media.addEventListener("play",()=>{function loop(){if(!media.paused&&!closed){refresh();requestAnimationFrame(loop);}}requestAnimationFrame(loop);});
  }
  for(const spec of tool.fields||[]){
    if(spec.run){add(spec);continue;}
    const label=vEl("label",spec.type==="checkbox"?null:spec.label),node=vEl(spec.type==="select"?"select":spec.type==="textarea"?"textarea":"input");
    if(node.tagName==="INPUT")node.type=spec.type;
    inputs[spec.key]=node;
    if(spec.type==="select")for(const option of spec.options)node.add(new Option(option,option));
    if(spec.type==="number"||spec.type==="range"){node.min=spec.min;node.max=spec.max;node.step=spec.step;}
    if(spec.type==="file"){node.accept=spec.accept;node.multiple=!!spec.multiple;}
    if(spec.type==="textarea"){node.rows=4;node.maxLength=300000;}
    if(spec.type==="text")node.maxLength=1000;
    if(spec.type!=="file")set(spec.key,spec.value);
    label.append(node);
    if(spec.type==="range")label.append(vEl("output",String(spec.value)));
    if(spec.type==="checkbox")label.append(document.createTextNode(spec.label));
    fields.append(label);
    node.addEventListener(["checkbox","select","file"].includes(spec.type)?"change":"input",async()=>{
      try{
        if(spec.type==="file"){
          const selected=[...node.files];node.value="";
          if(selected.length)await tool.onFiles?.(spec.key,selected,ctx);return;
        }
        if(spec.type==="number"&&!Number.isFinite(node.valueAsNumber))return;
        values[spec.key]=spec.type==="checkbox"?node.checked:["number","range"].includes(spec.type)?vClamp(spec.step===1?Math.round(node.valueAsNumber):node.valueAsNumber,spec.min,spec.max):node.value;
        if(node.nextElementSibling?.tagName==="OUTPUT")node.nextElementSibling.value=node.value;
        changed(spec.key);
      }catch(e){say(e.message,true);}
    });
  }
  for(const spec of tool.actions||[])add(spec,actions);
  if(inputs.format&&!id.startsWith("grabar-")){
    const note=vEl("p","La salida de vídeo admite hasta 180 segundos. Mantén abierta la pestaña durante la exportación.","vi-note");
    fields.append(note);
  }
  if(tool.draw){
    canvas.dataset.draw="";
    const pos=e=>{const r=canvas.getBoundingClientRect();return [vClamp((e.clientX-r.left)/r.width,0,1),vClamp((e.clientY-r.top)/r.height,0,1)];};
    canvas.onpointerdown=e=>{if(e.button!==0||busy||pointer!==null)return;pointer=e.pointerId;canvas.setPointerCapture(pointer);tool.draw("down",pos(e),ctx);requestRefresh();};
    canvas.onpointermove=e=>{if(e.pointerId===pointer){tool.draw("move",pos(e),ctx);requestRefresh();}};
    canvas.onpointerup=canvas.onpointercancel=e=>{if(e.pointerId!==pointer)return;pointer=null;tool.draw(e.type==="pointercancel"?"cancel":"up",pos(e),ctx);requestRefresh();};
  }
  tool.mount?.(ctx);
  refresh();sync();
  addEventListener("pagehide",event=>{
    media.pause();resultVideo.pause();resultAudio.pause();busy?.abort();tool.close?.(ctx);
    if(event.persisted)return;
    closed=true;
    if(originalURL)URL.revokeObjectURL(originalURL);if(outputURL)URL.revokeObjectURL(outputURL);
  });
}
