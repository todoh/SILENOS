"use strict";

{
  const root=document.querySelector("#editor-texto"),id=document.documentElement.dataset.tool,tool=TX[id];
  const inputPanel=txElement("section",null,"tx-panel"),outputPanel=txElement("section",null,"tx-panel");
  const fields=txElement("div",null,"tx-fields"),options=txElement("div",null,"tx-options"),commands=txElement("div",null,"tx-actions");
  const status=txElement("p",null,"tx-status"),metrics=txElement("div",null,"tx-info"),actions=txElement("div",null,"tx-actions");
  const output=txElement("textarea");
  output.readOnly=true;output.rows=9;output.setAttribute("aria-label","Texto del resultado");output.hidden=true;
  outputPanel.id="resultado-texto";inputPanel.id="entrada-texto";
  const jump=txElement("a","Ir al resultado","tx-jump");jump.href="#resultado-texto";
  status.setAttribute("role","status");
  inputPanel.append(txElement("h2",tool.inputHeading||"Entrada"),txElement("p",tool.help));
  if(!tool.single)inputPanel.append(jump);
  inputPanel.append(fields,options,commands);
  outputPanel.append(txElement("h2",tool.outputHeading||"Resultado"),status,metrics,output,actions);
  if(tool.single){
    inputPanel.classList.add("tx-editor-grande");inputPanel.append(status,metrics,output,actions);
    root.append(inputPanel);
  }else root.append(inputPanel,outputPanel);
  const values={},inputs={},state={};
  let latest=null,epoch=0,frame=0,closed=false;
  const say=(message="",error=false)=>{status.textContent=message;status.toggleAttribute("data-error",error);};
  function set(key,value){
    values[key]=value;const el=inputs[key];if(!el)return;
    if(el.type==="checkbox")el.checked=value;else if(el.type!=="file"&&el.value!==String(value))el.value=value;
    if(el.tagName==="TEXTAREA")values[key]=el.value;
  }
  function select(key,start,end){
    const node=inputs[key];if(!node)return;
    node.focus();node.setSelectionRange(start,end);
    if(node.tagName==="TEXTAREA")node.scrollTop=node.scrollHeight*(start/Math.max(1,node.value.length))-.25*node.clientHeight;
  }
  const ctx={state,values,inputs,set,say,select,update,fields,options,commands,inputPanel,outputPanel,status,metrics};
  const resultButtons=[];
  function sync(){
    for(const {button,when} of resultButtons)button.disabled=!latest||latest.epoch!==epoch||when&&!when(latest);
  }
  function button(text,run,where,primary=false){
    const b=txElement("button",text,primary?"tx-primary":"");b.type="button";
    b.onclick=async()=>{try{await run();}catch(e){say(e.message||"No se pudo completar la operación.",true);}};
    where.append(b);return b;
  }
  function resultButton(text,run,when,primary=false){
    const b=button(text,()=>run(latest,{...values},ctx),actions,primary);
    resultButtons.push({button:b,when});
  }
  if(tool.copy!==false)resultButton(tool.copyLabel||"Copiar resultado",async r=>{
    const ok=await txCopy(r.copy??r.text,output);
    say(ok?"Resultado copiado.":"El navegador no permitió copiar. Selecciona el texto del resultado.",!ok);
  },r=>typeof(r.copy??r.text)==="string"&&(r.copy??r.text).length>0,true);
  if(tool.download!==false)resultButton(tool.downloadLabel||"Descargar TXT",r=>{
    txDownload(id+"."+(r.ext||"txt"),r.copy??r.text,r.mime||"text/plain");
  },r=>typeof(r.copy??r.text)==="string"&&(r.copy??r.text).length>0);
  for(const spec of tool.exports||[])resultButton(spec.label,spec.run,spec.when);
  function update(){
    if(closed)return;
    epoch++;cancelAnimationFrame(frame);sync();frame=requestAnimationFrame(render);
  }
  async function render(){
    const current=epoch;
    try{
      const result=await tool.render({...values},ctx);
      if(current!==epoch||closed)return;
      const r=typeof result==="string"?{text:result}:result;
      latest={...r,epoch:current};metrics.replaceChildren();
      if(r.node)metrics.append(r.node);
      if(r.build)r.build(metrics,ctx);
      output.hidden=r.text===undefined||r.hideText===true;
      output.value=r.text??"";
      if(output.hidden)output.removeAttribute("tabindex");else output.tabIndex=0;
      say(r.message??"");
      sync();
    }catch(e){
      if(current!==epoch||closed)return;
      latest=null;metrics.replaceChildren();output.value="";output.hidden=true;sync();
      say(e.message||"No se pudo procesar el texto.",true);
    }
  }
  for(const spec of tool.fields||[]){
    if(spec.run){button(spec.label,async()=>{await spec.run(ctx);update();},commands);continue;}
    const wrap=txElement("label",spec.type==="checkbox"?null:spec.label);
    wrap.dataset.field=spec.key;
    const node=txElement(["select","textarea"].includes(spec.type)?spec.type:"input");
    inputs[spec.key]=node;
    if(node.tagName==="INPUT")node.type=spec.type;
    if(spec.type==="select")for(const o of spec.options)node.add(new Option(o,o));
    if(spec.type==="number"){node.min=spec.min;node.max=spec.max;node.step=1;}
    if(spec.type==="textarea"){node.rows=spec.rows;node.maxLength=TX_MAX;}
    if(spec.type==="text")node.maxLength=2000;
    if(spec.type==="file")node.accept=spec.accept;
    set(spec.key,spec.value??"");wrap.append(node);
    if(spec.type==="checkbox")wrap.append(document.createTextNode(spec.label));
    if(spec.type==="textarea"||spec.type==="file")fields.append(wrap);else options.append(wrap);
    node.addEventListener(["select","checkbox","file"].includes(spec.type)?"change":"input",async()=>{
      try{
        const key=spec.key;
        if(spec.type==="number"&&!Number.isFinite(node.valueAsNumber))return;
        if(spec.type==="file"){
          const file=node.files[0];if(!file)return;
          const max=spec.maxBytes||1000000;
          if(file.size>max)throw Error("Selecciona un archivo de hasta "+txNum(max/1000000)+" MB.");
          const text=await file.text();
          if(node.files[0]!==file)return;
          node.value="";await tool.loadFile?.(key,text,file,ctx);
        }else values[key]=spec.type==="checkbox"?node.checked:spec.type==="number"?Math.round(Math.max(spec.min,Math.min(spec.max,node.valueAsNumber))):node.value;
        tool.change?.(key,ctx);update();
      }catch(e){say(e.message,true);}
    });
    if(spec.type==="textarea"&&tool.selectionKeys?.includes(spec.key)){
      for(const event of ["select","keyup","pointerup"])node.addEventListener(event,update);
    }
  }
  tool.mount?.(ctx,(label,run,place=commands,primary=false)=>button(label,run,place,primary));
  update();
  addEventListener("pagehide",event=>{if(!event.persisted){closed=true;tool.close?.(ctx);}});
}
