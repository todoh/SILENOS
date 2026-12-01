"use strict";

{
  const root=document.querySelector("#editor-audio"),id=document.documentElement.dataset.tool,tool=AU[id];
  const controls=el("section",null,"au-panel"),panel=el("section",null,"au-panel"),fields=el("div",null,"au-fields");
  const status=el("p",null,"au-status"),stage=el("div",null,"au-stage"),info=el("div",null,"au-info"),actions=el("div",null,"au-actions");
  const player=el("audio"),original=el("audio"),compare=el("details"),canvas=bandedCanvas();
  player.controls=original.controls=true;player.preload=original.preload="metadata";
  player.setAttribute("aria-label","Reproducir resultado");original.setAttribute("aria-label","Reproducir original");
  compare.append(el("summary","Escuchar original"),original);compare.hidden=true;
  player.hidden=true;canvas.hidden=true;canvas.setAttribute("aria-label","Gráfico de audio");
  status.setAttribute("role","status");stage.append(canvas);
  controls.id="ajustes-audio";panel.id="vista-audio";
  const jump=el("a","Ir a los resultados");jump.href="#vista-audio";
  controls.append(el("h2","Ajustes"),el("p",tool.help),jump,fields);
  panel.append(el("h2",tool.heading||"Vista y escucha"),status,stage,player,actions,info,compare);
  root.append(controls,panel);
  const values={},inputs={},state={files:[]},exportButtons=[],urls=new Map();
  let current=0,scheduled=0,latest=null,loading=false,exporting=false,pointer=null;
  const say=(message="",error=false)=>{status.textContent=message;status.toggleAttribute("data-error",error);};
  function set(key,value){
    values[key]=value;const input=inputs[key];if(!input)return;
    if(input.type==="checkbox")input.checked=value;else input.value=value;
    if(input.nextElementSibling?.tagName==="OUTPUT")input.nextElementSibling.value=input.value;
  }
  function setPlayer(target,blob){
    if(urls.has(target))URL.revokeObjectURL(urls.get(target));
    target.pause();target.removeAttribute("src");
    if(blob){const url=URL.createObjectURL(blob);urls.set(target,url);target.src=url;}
    else urls.delete(target);
  }
  function schedule(){
    current++;
    cancelAnimationFrame(scheduled);
    sync();
    scheduled=requestAnimationFrame(render);
  }
  const ctx={values,inputs,state,set,say,schedule,canvas,player,stage,info,panel,controls,setPlayer};
  function sync(){for(const b of exportButtons)b.disabled=exporting||!latest||latest.current!==current||latest.canExport===false;}
  function button(label,run,dest,isExport=false,primary=false){
    const b=el("button",label,primary?"au-primary":"");
    b.type="button";
    if(isExport)exportButtons.push(b);
    b.onclick=async()=>{
      if(isExport&&exporting)return;
      try{
        if(isExport){exporting=true;sync();}
        await run();
      }catch(e){say(e.message||"No se pudo completar la operación.",true);}
      finally{if(isExport){exporting=false;sync();}}
    };
    dest.append(b);return b;
  }
  if(tool.export!==false && tool.render){
    button(tool.downloadLabel||"Descargar WAV",async()=>{
      const r=latest,v={...values};
      if(tool.save)return tool.save(r,v,ctx);
      saveAudioFile((r.name||state.files[0]?.name||id)+"-"+id+".wav",r.blob||waveBlob(r.audio));
    },actions,true,true);
  }
  for(const spec of tool.exports||[])button(spec.label,()=>spec.run(latest,{...values},ctx),actions,true);
  function setSummary(data){
    info.replaceChildren();
    if(data.info){const l=el("ul");for(const line of data.info)l.append(el("li",line));info.append(l);}
    data.extra?.(info,ctx);
  }
  async function render(){
    const token=current;
    if(loading||!tool.render||tool.source&&!state.files.length)return;
    try{
      const r=await tool.render(state.files,{...values},ctx);
      if(token!==current)return;
      latest={...r,current:token};
      const listen=r.listen||r.audio,display=r.wave||r.audio;
      if(listen||r.blob){
        player.hidden=false;
        const source=r.blob||listen;
        if(state.playSource!==source){setPlayer(player,r.blob||waveBlob(listen));state.playSource=source;}
        tool.player?.(player,{...values},r,ctx);
      }else if(state.playSource){player.hidden=true;setPlayer(player,null);state.playSource=null;}
      if(tool.compare&&state.files[0]){
        compare.hidden=false;
        if(state.original!==state.files[0]){state.original=state.files[0];setPlayer(original,waveBlob(state.original.data));}
      }
      canvas.hidden=!display&&!r.draw;
      if(r.draw)r.draw(canvas);
      else if(display)wavePaint(canvas,display,r.selections);
      setSummary(r);say(r.message||(listen?time(listen.duration):""));sync();
    }catch(e){if(token===current){latest=null;sync();say(e.message||"No se pudo preparar el audio.",true);}}
  }
  if(tool.source){
    const wrapper=el("label",tool.multiple?"Seleccionar archivos":"Seleccionar archivo"),input=el("input");
    input.type="file";input.accept=tool.accept||audioAccept;input.multiple=!!tool.multiple;
    wrapper.append(input);fields.append(wrapper);
    let chosen;
    input.onchange=async()=>{
      const files=[...input.files];if(!files.length)return;chosen=files;
      current++;latest=null;loading=true;state.playSource=null;sync();say("Abriendo audio…");
      player.hidden=canvas.hidden=compare.hidden=true;setPlayer(player,null);info.replaceChildren();
      try{
        if(files.length>16||files.reduce((x,f)=>x+f.size,0)>160000000)throw Error("Selecciona hasta 16 archivos con un máximo total de 160 MB.");
        const entries=[];let samples=0;
        for(const file of files){
          if(chosen!==files)return;
          const entry=await (tool.read||readAudio)(file);
          if(entry.data)samples+=entry.data.length*entry.data.numberOfChannels;
          if(samples>MAX_SAMPLES*2)throw Error("El conjunto supera el límite de audio en memoria.");
          entries.push(entry);
        }
        if(chosen!==files)return;
        state.files=entries;loading=false;tool.loaded?.(ctx);schedule();
      }catch(e){if(chosen===files){loading=false;state.files=[];canvas.hidden=player.hidden=compare.hidden=true;setPlayer(player,null);say(e.message,true);}}
    };
  }
  for(const spec of tool.fields||[]){
    if(spec.run){button(spec.label,async()=>{await spec.run(ctx);schedule();},fields);continue;}
    const b=el("label",spec.type==="checkbox"?null:spec.label),input=el(spec.type==="select"?"select":"input");
    inputs[spec.key]=input;
    if(input.tagName==="INPUT")input.type=spec.type;
    if(spec.type==="select")for(const option of spec.options)input.add(new Option(option,option));
    if(spec.type==="number"||spec.type==="range"){input.min=spec.min;input.max=spec.max;input.step=spec.step;}
    set(spec.key,spec.value);b.append(input);
    if(spec.type==="checkbox")b.append(document.createTextNode(spec.label));
    if(spec.type==="range")b.append(el("output",String(spec.value)));
    fields.append(b);
    input.addEventListener(["select","checkbox"].includes(spec.type)?"change":"input",()=>{
      if(input.type==="number"&&!Number.isFinite(input.valueAsNumber))return;
      const value=input.type==="checkbox"?input.checked:(input.type==="number"||input.type==="range")?limit(input.valueAsNumber,spec.min,spec.max):input.value;
      values[spec.key]=value;
      if(input.nextElementSibling?.tagName==="OUTPUT")input.nextElementSibling.value=input.value;
      try{tool.change?.(spec.key,ctx);schedule();}catch(e){say(e.message,true);}
    });
  }
  if(tool.draw){
    canvas.dataset.draw="";
    const pos=e=>{const b=canvas.getBoundingClientRect();return limit((e.clientX-b.left)/b.width,0,1);};
    canvas.onpointerdown=e=>{if(e.button!==0||pointer!==null)return;pointer=e.pointerId;canvas.setPointerCapture(pointer);tool.draw("down",pos(e),ctx);};
    canvas.onpointermove=e=>{if(e.pointerId===pointer){tool.draw("move",pos(e),ctx);schedule();}};
    canvas.onpointerup=canvas.onpointercancel=e=>{if(e.pointerId!==pointer)return;pointer=null;tool.draw(e.type==="pointercancel"?"cancel":"up",pos(e),ctx);schedule();};
  }
  sync();
  if(tool.mount)tool.mount(ctx,(name,fn,primary=false)=>button(name,fn,actions,false,primary));
  if(tool.source)say(tool.empty||"Selecciona un archivo para empezar.");
  else schedule();
  addEventListener("pagehide",event=>{
    player.pause();original.pause();
    if(event.persisted){tool.suspend?.(ctx);return;}
    tool.close?.(ctx);
    for(const url of urls.values())URL.revokeObjectURL(url);
  });
}
