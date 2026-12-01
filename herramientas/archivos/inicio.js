"use strict";

{
 const root=document.querySelector("#editor-datos"),id=document.documentElement.dataset.tool,tool=AR[id];
 const el=(tag,text,css)=>{const o=document.createElement(tag);if(text!==null&&text!==undefined)o.textContent=text;if(css)o.className=css;return o;};
 const left=el("section",null,"dt-panel"),right=el("section",null,"dt-panel arc-result"),fields=el("div",null,"dt-fields"),actions=el("div",null,"dt-actions");
 const status=el("p",null,"dt-status"),view=el("div"),progress=el("progress"),jump=el("a","Ir al resultado","dt-jump");
 right.id="resultado-archivos";jump.href="#resultado-archivos";status.setAttribute("role","status");
 progress.max=1;progress.setAttribute("aria-label","Progreso");progress.hidden=true;
 left.append(el("h2","Archivos y opciones"),el("p","Prueba el ejemplo o añade tus archivos. El resultado aparece aquí antes de descargar."),jump,fields,actions,progress);
 right.append(el("h2","Vista previa y descargas"),status,view);root.append(left,right);
 const values={},inputs={},fileWidgets={},lock=[];
 let worker=null,timer=null,busy=false,epoch=0,result=null,page=0,picked=new Set(),valid=false;
 const perPage=50;
 const say=(message,error=false)=>{status.textContent=message;status.toggleAttribute("data-error",error);};
 function button(text,fn,where,primary=false){
  const b=el("button",text,primary?"dt-primary":null);b.type="button";
  b.onclick=()=>{try{const action=fn();action?.catch?.(e=>say(e.message,true));}catch(e){say(e.message,true);}};
  where.append(b);return b;
 }
 const analyze=button("Procesar",()=>run(),actions,true);
 const example=button("Probar ejemplo",()=>run({example:true}),actions);
 const cancel=button("Cancelar",()=>{
  if(!busy)return;epoch++;close();render();say("Operación cancelada.");
 },actions);
 cancel.hidden=true;
 function checkBusy(value){
  busy=value;progress.hidden=cancel.hidden=!value;analyze.disabled=example.disabled=value;
  for(const field of lock)field.disabled=value;
  for(const b of view.querySelectorAll("button,input"))b.disabled=value;
 }
 function close(){
  worker?.terminate();worker=null;clearTimeout(timer);timer=null;checkBusy(false);
 }
 function set(key,value){
  values[key]=value;
  const input=inputs[key];
  if(input){if(input.type==="checkbox")input.checked=value;else input.value=value;}
  if(fileWidgets[key])filesList(key);
 }
 function invalidate(){
  if(result){valid=false;render();say("Los archivos o los ajustes han cambiado. Pulsa Procesar para actualizar.");}
 }
 function filesList(key){
  const {list,hint}=fileWidgets[key],items=values[key]||[];
  list.replaceChildren();hint.textContent=items.length+" archivos · "+aSize(aTotal(items))+".";
  items.slice(0,60).forEach((item,i)=>{
   const li=el("li",item.path+" · "+aSize(item.file.size));
   const remove=button("Quitar",()=>{if(busy)return;items.splice(i,1);filesList(key);invalidate();},li);remove.setAttribute("aria-label","Quitar "+item.path);remove.disabled=busy;
   list.append(li);
  });
  if(items.length>60)list.append(el("li","Se muestran los primeros 60 archivos."));
 }
 function addFiles(spec,fileList,folder){
  if(!fileList.length)return;
  const files=Array.from(fileList,file=>{
   let path=file.webkitRelativePath||file.name;
   if(folder&&id==="comparar-carpetas"&&path.includes("/"))path=path.slice(path.indexOf("/")+1);
   return {path,file};
  });
  if(spec.multiple===false)files.length=1;
  const next=spec.multiple===false?files:[...values[spec.key],...files];
  if(next.length>A_COUNT)throw Error("Puedes trabajar con hasta "+A_COUNT+" archivos por operación.");
  set(spec.key,next);invalidate();
 }
 function fileField(spec){
  const box=el("div"),label=el("label",spec.label),input=el("input"),hint=el("output"),list=el("ul",null,"arc-file-list");
  input.type="file";input.multiple=spec.multiple;input.accept=spec.accept||"";lock.push(input);label.append(input);box.append(label);
  input.onchange=()=>{try{addFiles(spec,input.files,false);}catch(e){say(e.message,true);}finally{input.value="";}};
  if(spec.folder){
   const folderLabel=el("label","Añadir una carpeta"),folder=el("input");folder.type="file";folder.multiple=true;folder.webkitdirectory=true;
   folderLabel.append(folder);box.append(folderLabel);lock.push(folder);
   folder.onchange=()=>{try{addFiles(spec,folder.files,true);}catch(e){say(e.message,true);}finally{folder.value="";}};
  }
  const clear=button("Vaciar selección",()=>{if(busy)return;set(spec.key,[]);invalidate();},box);lock.push(clear);
  box.append(hint,list);fields.append(box);fileWidgets[spec.key]={list,hint};set(spec.key,[]);
 }
 for(const spec of tool.fields){
  if(spec.type==="files"){fileField(spec);continue;}
  const label=el("label",spec.type==="checkbox"?null:spec.label),input=el(spec.type==="select"?"select":spec.type==="textarea"?"textarea":"input");
  if(input.tagName==="INPUT")input.type=spec.type;
  if(spec.type==="select")for(const option of spec.options)input.add(new Option(option,option));
  if(spec.type==="textarea"){input.rows=4;input.maxLength=280000;}
  if(spec.type==="text")input.maxLength=4000;
  inputs[spec.key]=input;lock.push(input);set(spec.key,spec.value);
  label.append(input);if(spec.type==="checkbox")label.append(document.createTextNode(spec.label));fields.append(label);
  input.addEventListener(["checkbox","select"].includes(spec.type)?"change":"input",()=>{
   values[spec.key]=spec.type==="checkbox"?input.checked:input.value;invalidate();
  });
 }
 function save(file){
  const blob=file.data instanceof Blob&&file.data.type===file.type?file.data:new Blob([file.data],{type:file.type+(typeof file.data==="string"?";charset=utf-8":"")});
  const url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 const allowed=()=>Array.isArray(result?.select)?result.select:result?.select?result.rows.map((_,i)=>i):[];
 function accept(message,request,opts){
  if(request!==epoch)return;
  if(message.fraction!==undefined){
   const n=Number(message.fraction);progress.value=Number.isFinite(n)?Math.max(0,Math.min(1,n)):0;
   if(message.status&&status.textContent!==message.status)say(message.status);
   return;
  }
  close();
  if(message.error){render();say(message.error,true);return;}
  if(message.example)for(const spec of tool.fields)if(spec.key in message.example)set(spec.key,message.example[spec.key]);
  result=message.result;valid=true;
  if(!opts.build){page=0;picked=new Set(result.defaultIndexes||allowed());}
  render();say(result.summary);
  if(opts.build&&result.files?.length)save(result.files[0]);
 }
 async function run(opts={}){
  if(busy)return;const request=++epoch;
  const parameters=opts.example?Object.fromEntries(tool.fields.map(s=>[s.key,s.value])):{...values,build:!!opts.build,indexes:opts.build?[...picked]:undefined};
  if(!opts.build){valid=false;render();}
  checkBusy(true);progress.value=0;say("Procesando archivos…");
  try{
   if(location.protocol!=="file:"&&window.Worker){
    worker=new Worker("../procesar.worker.js?v=archivos-1");
    worker.onmessage=e=>accept(e.data,request,opts);
    worker.onerror=()=>accept({error:"No se pudo iniciar el módulo de procesamiento."},request,opts);
    timer=setTimeout(()=>accept({error:"Se agotó el tiempo de procesamiento. Prueba con menos archivos."},request,opts),120000);
    worker.postMessage({id,example:opts.example,values:parameters});return;
   }
   await new Promise(r=>setTimeout(r,30));if(epoch!==request)return;
   const active=opts.example?{...parameters,...await tool.example()}:parameters;
   const data=await tool.run(active,(fraction,status)=>accept({fraction,status},request,opts));
   accept({result:data,example:opts.example?active:null},request,opts);
  }catch(e){accept({error:e.message||"No se pudo completar la operación."},request,opts);}
 }
 function render(){
  view.replaceChildren();
  if(!result){view.append(el("p","Prueba el ejemplo o añade tus archivos para ver el resultado.","dt-empty"));return;}
  if(result.notes?.length){const list=el("ul");for(const n of result.notes)list.append(el("li",n));view.append(list);}
  if(result.preview!==undefined)view.append(el("pre",result.preview||"Vista previa vacía."));
  const bar=el("div",null,"dt-actions"),available=new Set(allowed());
  if(result.page){
   const {key,at,prev,next}=result.page;
   const jumpTo=value=>{set(key,String(value));run();};
   button("Página anterior",()=>jumpTo(prev),bar).disabled=at===prev||!valid;
   button("Página siguiente",()=>jumpTo(next),bar).disabled=next===at||!valid;
  }
  if(result.build){
   const count=el("output",picked.size+" seleccionados"),b=button(result.build,()=>run({build:true}),bar,true);
   const notify=()=>{count.textContent=picked.size+" seleccionados";b.disabled=!valid||!picked.size;};notify();bar.append(count);
   button("Marcar todos",()=>{picked=new Set(available);render();},bar).disabled=!valid;
   button("Desmarcar todos",()=>{picked.clear();render();},bar).disabled=!valid;
  }
  if(valid)for(const file of result.files||[])button("Descargar "+file.name,()=>save(file),bar,!result.build);
  if(bar.childElementCount)view.append(bar);
  const rows=result.rows||[],pages=Math.max(1,Math.ceil(rows.length/perPage));
  page=Math.min(page,pages-1);
  if(pages>1){
   const nav=el("div",null,"dt-actions");
   button("Anterior",()=>{page--;render();},nav).disabled=!page;nav.append(el("span",(page+1)+" / "+pages+" · "+rows.length+" filas"));
   button("Siguiente",()=>{page++;render();},nav).disabled=page+1===pages;view.append(nav);
  }
  if(!rows.length)return;
  const wrap=el("div",null,"dt-table"),table=el("table"),head=el("thead"),h=el("tr"),body=el("tbody");
  wrap.tabIndex=0;wrap.setAttribute("aria-label","Tabla de resultados");
  const headers=[...(result.select?["Elegir"]:[]),...result.headers,...(result.jumpKey?["Acción"]:[])];
  for(const name of headers){const th=el("th",name);th.scope="col";h.append(th);}
  head.append(h);
  rows.slice(page*perPage,(page+1)*perPage).forEach((row,i)=>{
   const index=page*perPage+i,tr=el("tr");
   if(result.select){
    const cell=el("td");
    if(available.has(index)){
     const check=el("input");check.type="checkbox";check.checked=picked.has(index);check.disabled=!valid;check.setAttribute("aria-label","Seleccionar fila "+(index+1));
     check.onchange=()=>{
      if(check.checked)picked.add(index);else picked.delete(index);
      const out=bar.querySelector("output"),b=bar.querySelector("button.dt-primary");
      if(out)out.textContent=picked.size+" seleccionados";if(b)b.disabled=!valid||!picked.size;
     };
     cell.append(check);
    }
    tr.append(cell);
   }
   row.forEach(value=>tr.append(el("td",String(value))));
   if(result.jumpKey){
    const cell=el("td");button("Ir a posición",()=>{set(result.jumpKey,String(row[0]));run();},cell).disabled=!valid;tr.append(cell);
   }
   body.append(tr);
  });
  table.append(head,body);wrap.append(table);view.append(wrap);
 }
 addEventListener("pagehide",()=>{epoch++;close();});
 render();
}
