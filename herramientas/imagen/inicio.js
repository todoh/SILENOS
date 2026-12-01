"use strict";

{
  const root=document.querySelector("#editor-imagen");
  const id=document.documentElement.dataset.tool;
  const tool=IM[id];
  const make=(tag,content,cls)=>{const el=document.createElement(tag);if(content)el.textContent=content;if(cls)el.className=cls;return el;};
  const settings=make("section",null,"im-panel"),result=make("section",null,"im-panel"),fields=make("div",null,"im-fields");
  const stage=make("div",null,"im-stage"),preview=make("canvas"),placeholder=make("p",tool.empty||"Selecciona una imagen para empezar.");
  const status=make("p",null,"im-status"),info=make("div",null,"im-info"),actions=make("div",null,"im-actions");
  const compare=make("details"),original=make("canvas");
  const toa=make("a","Ir a la vista previa","im-jump"),tob=make("a","Volver a los ajustes","im-jump");
  settings.id="ajustes-imagen";result.id="vista-imagen";toa.href="#vista-imagen";tob.href="#ajustes-imagen";
  status.setAttribute("role","status");
  preview.setAttribute("aria-label","Vista previa de la imagen");
  original.setAttribute("aria-label","Imagen original");
  compare.append(make("summary","Ver original"),original);compare.hidden=true;
  stage.append(preview,placeholder);stage.dataset.empty="";
  settings.append(make("h2","Ajustes"),make("p",tool.help),toa,fields);
  result.append(make("h2","Vista previa"),stage,status,actions,info,tob);
  info.after(compare);
  compare.className="im-info";
  root.append(settings,result);
  const state={},values={},inputs={};
  let job=0,frame=0,latest=null,pointer=null,exporting=false;
  const say=(message="",error=false)=>{status.textContent=message;status.toggleAttribute("data-error",error);};
  function set(key,value){
    values[key]=value;
    const el=inputs[key];if(!el)return;
    if(el.type==="checkbox")el.checked=value;else el.value=value;
    if(el.nextElementSibling?.tagName==="OUTPUT")el.nextElementSibling.value=el.value;
  }
  function schedule(){
    job++;
    cancelAnimationFrame(frame);
    syncButtons();
    frame=requestAnimationFrame(render);
  }
  const ctx={state,values,inputs,set,say,render:schedule};
  function drawInto(target,canvas){
    target.width=canvas.width;target.height=canvas.height;
    paint(target).drawImage(canvas,0,0);
  }
  function primaryPhoto(){return state.photos?.[0];}
  const exportButtons=[];
  function syncButtons(){for(const el of exportButtons)el.disabled=exporting||!latest||latest.job!==job||latest.canExport===false;}
  function controlButton(label,run,destination,isExport=false,primary=false){
    const el=make("button",label,primary?"im-primary":"");
    el.type="button";
    if(isExport)exportButtons.push(el);
    el.onclick=async()=>{
      if(exporting)return;
      try{
        if(isExport){exporting=true;syncButtons();say("Preparando descarga…");}
        await run();
        if(isExport)say(latest?.message||"Resultado preparado.");
      }catch(error){say(error.message||"No se pudo completar la operación.",true);}
      finally{if(isExport){exporting=false;syncButtons();}}
    };
    destination.append(el);return el;
  }
  controlButton(tool.primaryLabel||"Descargar imagen",async()=>{
    const v={...values},r=latest;
    if(tool.save)return tool.save(r,v,ctx);
    const fmt=v.format||"PNG",blob=r.blob||await encodePhoto(r.canvas,fmt);
    saveFile((r.name||primaryPhoto()?.name||id)+"-"+id+"."+extension(r.format||fmt),blob);
  },actions,true,true);
  for(const item of tool.exports||[])controlButton(item.label,()=>item.run(latest,{...values},ctx),actions,true);
  function showInfo(r){
    info.replaceChildren();
    if(r.details){
      const table=make("table");
      for(const [label,value] of Object.entries(r.details)){
        const row=make("tr"),head=make("th",label);head.scope="row";
        row.append(head,make("td",String(value)));table.append(row);
      }
      info.append(table);
    }
    if(r.graph){
      r.graph.canvas.setAttribute("aria-label",r.graph.label||"Histograma de luminosidad");
      info.append(make("p",r.graph.label||"Histograma de luminosidad"),r.graph.canvas);
      r.graph.bind?.(r.graph.canvas,ctx);
    }
  }
  async function render(){
    const current=job,v={...values};
    if(!state.photos?.length||state.loading){syncButtons();return;}
    try{
      const r=await tool.render(state.photos,v,ctx);
      if(current!==job)return;
      const out=r instanceof HTMLCanvasElement?{canvas:r}:r;
      latest={...out,job:current,message:out.message||dims(out.canvas)};
      drawInto(preview,out.preview||previewOf(out.canvas));
      stage.removeAttribute("data-empty");placeholder.hidden=true;
      showInfo(out);
      compare.hidden=!tool.compare;
      if(tool.compare && state.originalPhoto!==primaryPhoto()){state.originalPhoto=primaryPhoto();drawInto(original,previewOf(primaryPhoto().canvas,600));}
      say(latest.message);syncButtons();
    }catch(error){if(current!==job)return;latest=null;syncButtons();stage.dataset.empty="";placeholder.hidden=false;info.replaceChildren();say(error.message||"No se pudo procesar la imagen.",true);}
  }
  const mainFile=upload("photos",tool.multiple?"Seleccionar imágenes":"Seleccionar imagen",tool.multiple,tool.accept);
  for(const spec of [mainFile,...tool.fields]){
    if(spec.run){controlButton(spec.label,async()=>{await spec.run(ctx);schedule();},fields);continue;}
    const wrapper=make("label",spec.type==="checkbox"?null:spec.label);
    const el=make(spec.type==="select"?"select":"input");
    if(el.tagName==="INPUT")el.type=spec.type;
    inputs[spec.key]=el;values[spec.key]=spec.value;
    if(spec.type==="select")for(const option of spec.options)el.add(new Option(option,option));
    if(spec.type==="range"||spec.type==="number"){el.min=spec.min;el.max=spec.max;el.step=spec.step;}
    if(spec.type==="text")el.maxLength=500;
    if(spec.type==="file"){el.accept=spec.accept;el.multiple=spec.multiple;}
    else set(spec.key,spec.value);
    wrapper.append(el);
    if(spec.type==="checkbox")wrapper.append(document.createTextNode(spec.label));
    if(spec.type==="range")wrapper.append(make("output",String(spec.value)));
    fields.append(wrapper);
    el.addEventListener(["file","checkbox","select"].includes(spec.type)?"change":"input",async()=>{
      const key=spec.key;
      if(spec.type==="file"){
        const files=[...el.files];values[key]=files;
        if(key==="photos"){
          if(!files.length)return;
          job++;latest=null;state.loading=true;syncButtons();say("Abriendo imágenes…");
          try{
            if(files.length>36||files.reduce((sum,f)=>sum+f.size,0)>120000000)throw Error("Selecciona hasta 36 imágenes con un máximo total de 120 MB.");
            const photos=[];
            let pixels=0;
            for(const file of files){
              if(values.photos!==files)return;
              const photo=await decodePhoto(file);
              pixels+=photo.canvas.width*photo.canvas.height;
              if(pixels>60000000)throw Error("El conjunto supera los 60 megapíxeles. Selecciona menos imágenes.");
              photos.push(photo);
            }
            if(values.photos!==files)return;
            state.photos=photos;state.loading=false;tool.loaded?.(ctx);schedule();
          }catch(error){if(values.photos===files){state.loading=false;state.photos=[];stage.dataset.empty="";placeholder.hidden=false;compare.hidden=true;info.replaceChildren();say(error.message,true);}}
        }else{
          try{
            const photo=files.length?await (spec.read||decodePhoto)(files[0]):null;
            if(values[key]!==files)return;
            state[key]=photo;tool.change?.(key,ctx);schedule();
          }catch(error){if(values[key]===files)say(error.message,true);}
        }
        return;
      }
      if(spec.type==="number"&&!Number.isFinite(el.valueAsNumber))return;
      if(spec.type==="checkbox")values[key]=el.checked;
      else if(spec.type==="number"||spec.type==="range"){
        const raw=bound(el.valueAsNumber,spec.min,spec.max);
        values[key]=spec.step===1?Math.round(raw):raw;
      }else values[key]=el.value;
      if(el.nextElementSibling?.tagName==="OUTPUT")el.nextElementSibling.value=el.value;
      tool.change?.(key,ctx);schedule();
    });
  }
  if(tool.draw){
    preview.dataset.draw="";
    const at=e=>{const b=preview.getBoundingClientRect();return [bound((e.clientX-b.x)/b.width,0,1),bound((e.clientY-b.y)/b.height,0,1)];};
    preview.onpointerdown=e=>{
      if(e.button!==0||pointer!==null||!latest||!state.photos?.length)return;
      pointer=e.pointerId;preview.setPointerCapture(pointer);tool.draw("down",at(e),ctx);schedule();
    };
    preview.onpointermove=e=>{if(pointer===e.pointerId&&tool.draw("move",at(e),ctx)!==false)schedule();};
    preview.onpointerup=preview.onpointercancel=e=>{if(pointer!==e.pointerId)return;pointer=null;tool.draw(e.type==="pointercancel"?"cancel":"up",at(e),ctx);schedule();};
  }
  syncButtons();
}
