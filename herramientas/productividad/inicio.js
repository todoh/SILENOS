"use strict";
{
 const id=document.documentElement.dataset.tool,tool=PT[id],root=document.querySelector("#editor-datos"),state={},values={},inputs={};
 const el=(tag,s,cls)=>{const a=document.createElement(tag);if(s!=null)a.textContent=s;if(cls)a.className=cls;return a;};
 const left=el("section",null,"dt-panel pt-controls"),right=el("section",null,"dt-panel pt-results"),fields=el("div",null,"dt-fields"),actions=el("div",null,"dt-actions");
 const status=el("p",null,"dt-status"),body=el("div"),jump=el("a","Ir al resultado","dt-jump");
 right.id="resultado-tiempo";jump.href="#resultado-tiempo";status.setAttribute("role","status");
 left.append(el("h2","Datos y opciones"),el("p",tool.help||"Usa el ejemplo o introduce tus datos. Revisa el resultado y descárgalo cuando esté listo."),jump,fields,actions);
 right.append(el("h2","Resultado"),status,body);root.append(left,right);
 const key="silenos-productividad-v1-"+id;let interval=null,storageWarning="";
 const say=(s,bad=false)=>{status.textContent=s;status.toggleAttribute("data-error",bad);};
 const btn=(s,fn,p,primary=false)=>{const b=el("button",s,primary?"dt-primary":null);b.type="button";b.onclick=()=>{try{fn()?.catch?.(e=>say(e.message,true));}catch(e){say(e.message,true);}};p.append(b);return b;};
 function set(k,x){
  if(!Object.hasOwn(inputs,k))return;
  const n=inputs[k];if(n.type==="checkbox")n.checked=Boolean(x);else n.value=x??"";
  values[k]=n.type==="checkbox"?n.checked:n.value;
 }
 function snapshot(){
  const data={};for(const k of tool.store||[])if(state[k]!==undefined)data[k]=state[k];
  return {version:1,tool:id,values:{...values},data};
 }
 function saveLocal(){
  if(!tool.persist)return;
  try{localStorage.setItem(key,JSON.stringify(snapshot()));}
  catch{storageWarning="El navegador no pudo guardar los cambios. Descarga una copia.";}
 }
 function restore(data){
  if(data?.version!==1||data.tool!==id||!data.values||!data.data)throw Error("La copia no pertenece a esta herramienta.");
  for(const f of tool.fields){
   const v=data.values[f.key];
   if(v===undefined)continue;
   if(f.type==="checkbox"?typeof v!=="boolean":typeof v!=="string"||v.length>150000||f.type==="select"&&!f.options.includes(v))throw Error("La copia tiene un campo inválido.");
  }
  tool.validate?.(data.data);
  for(const f of tool.fields)if(Object.hasOwn(data.values,f.key))set(f.key,data.values[f.key]);
  for(const k of tool.store||[]){delete state[k];if(Object.hasOwn(data.data,k))state[k]=data.data[k];}
 }
 const ctx={values,state,set,changed(){saveLocal();render();},refresh:()=>render(),save:saveLocal,say};
 for(const f of tool.fields){
  const label=el("label",f.type==="checkbox"?null:f.label),n=el(f.type==="select"?"select":f.type==="textarea"?"textarea":"input");
  if(n.tagName==="INPUT")n.type=f.type;
  if(f.type==="select")for(const x of f.options)n.add(new Option(x,x));
  if(f.type==="textarea"){n.rows=5;n.maxLength=120000;}
  if(f.type==="text")n.maxLength=2000;
  inputs[f.key]=n;set(f.key,f.value);
  label.append(n);if(f.type==="checkbox")label.append(document.createTextNode(f.label));fields.append(label);
  n.addEventListener(["checkbox","select","date","time","month"].includes(f.type)?"change":"input",()=>{values[f.key]=f.type==="checkbox"?n.checked:n.value;say("Aplica los cambios con los botones del panel.");});
  if(f.type==="text")n.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();primary();}};
 }
 if(tool.persist)try{const raw=localStorage.getItem(key);if(raw)restore(JSON.parse(raw));}catch{storageWarning="La copia local anterior no se pudo abrir.";}
 const primary=()=>{if(tool.primary)tool.primary.run(ctx);else ctx.changed();};
 btn(tool.primary?.name||"Actualizar",primary,actions,true);
 if(tool.primary)btn("Actualizar vista",()=>ctx.changed(),actions);
 btn("Probar ejemplo",()=>{
  for(const f of tool.fields)set(f.key,f.value);
  tool.example?.(ctx);ctx.changed();
 },actions);
 function save(file){
  const u=URL.createObjectURL(new Blob([file.data],{type:file.type+";charset=utf-8"})),a=el("a");
  a.href=u;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000);
 }
 if(tool.persist){
  btn("Guardar copia JSON",()=>save(pOut(id+".json",JSON.stringify(snapshot(),null,2),"application/json")),actions);
  const label=el("label","Abrir copia JSON"),file=el("input");file.type="file";file.accept=".json,application/json";label.append(file);fields.append(label);
  file.onchange=async()=>{
   const f=file.files[0];if(!f)return;
   try{
    if(f.size>1500000)throw Error("La copia supera 1,5 MB.");
    const content=JSON.parse(await f.text()),backup=snapshot();
    try{restore(content);tool.run({...values},state);}catch(e){restore(backup);throw e;}
    ctx.changed();
   }catch(e){say(e.message,true);}finally{file.value="";}
  };
 }
 function render(){
  clearInterval(interval);
  try{
   const r=tool.run({...values},state);body.replaceChildren(el("p",r.title,"pt-result"));
   if(r.orientation)right.dataset.orientation=r.orientation;else delete right.dataset.orientation;
   say(storageWarning||r.kind||"Resultado actualizado.");
   if(r.steps?.length){const list=el("ul");for(const x of r.steps)list.append(el("li",x));body.append(list);}
   if(r.live){
    const clock=el("p",null,"pt-clock"),phase=el("p",null,"pt-help");clock.setAttribute("aria-label","Tiempo");
    body.append(clock,phase);const tick=()=>{
     const x=r.live(ctx);if(!x)return;
     if(clock.textContent!==x.time)clock.textContent=x.time;
     if(phase.textContent!==(x.label||""))phase.textContent=x.label||"";
     if(x.refresh)queueMicrotask(render);
    };
    interval=setInterval(tick,r.tick||200);tick();
   }
   if(r.actions?.length){const links=el("div",null,"dt-actions");for(const a of r.actions)btn(a.name,()=>a.run(ctx),links);body.append(links);}
   if(r.table?.length){
    const wrap=el("div",null,"dt-table"),t=el("table"),head=el("thead"),h=el("tr"),b=el("tbody");
    wrap.tabIndex=0;
    for(const x of r.table[0]){const n=el("th",x);n.scope="col";h.append(n);}head.append(h);
    for(const row of r.table.slice(1,370)){const tr=el("tr");for(const c of row)tr.append(el("td",pFmt(c)));b.append(tr);}
    t.append(head,b);wrap.append(t);body.append(wrap);if(r.table.length>370)body.append(el("p","Se muestran las primeras 369 filas."));
   }
   if(r.groups){
    const board=el("div",null,"pt-board");
    for(const group of r.groups){
     const column=el("section",null,"pt-group");column.append(el("h3",group.name));
     if(group.accept){column.ondragover=e=>{if(e.dataTransfer.types.includes("application/x-silenos-card"))e.preventDefault();};column.ondrop=e=>{e.preventDefault();const id=e.dataTransfer.getData("application/x-silenos-card");try{group.accept(id,ctx);}catch(e){say(e.message,true);}};}
     if(!group.items.length)column.append(el("p","Sin elementos."));
     for(const item of group.items){
      const card=el("article",null,"pt-card");card.append(el("strong",item.title));
      if(item.dragId){card.draggable=true;card.ondragstart=e=>e.dataTransfer.setData("application/x-silenos-card",item.dragId);}
      for(const d of item.details)if(d)card.append(el("p",d));
      if(item.actions.length){const a=el("div",null,"dt-actions");for(const x of item.actions)btn(x.name,()=>x.run(ctx),a);card.append(a);}
      column.append(card);
     }
     board.append(column);
    }
    body.append(board);
   }
   if(r.calendar){
    const grid=el("div",null,"pt-month");for(const w of r.calendar.days)grid.append(el("div",w,"pt-weekday"));
    for(const c of r.calendar.cells){const cell=el("div",c,"pt-cell");grid.append(cell);}body.append(grid);
   }
   if(r.lanes?.length){
    const frame=el("div",null,"pt-timeline"),lo=r.laneStart??Math.min(...r.lanes.map(x=>x.a)),hi=r.laneEnd??Math.max(...r.lanes.map(x=>x.b)),range=hi-lo||1;
    for(const lane of r.lanes.slice(0,200)){
     const div=el("div",null,"pt-lane"),track=el("div",null,"pt-lane-track"),bar=el("div",null,"pt-bar");
     bar.style.left=(lane.a-lo)*100/range+"%";bar.style.width=(lane.b-lane.a)*100/range+"%";bar.toggleAttribute("data-critical",Boolean(lane.critical));bar.title=lane.label;
     track.append(bar);div.append(el("span",lane.label),track);frame.append(div);
    }
    body.append(frame);
   }
   const exports=el("div",null,"dt-actions");
   for(const f of r.files||[])btn("Descargar "+f.name,()=>save(f),exports,true);
   if(r.print)btn(pPrint.name,()=>pPrint.run(),exports);
   if(r.table?.length)btn("Copiar tabla",async()=>{
    const s=r.table.map(row=>row.map(pFmt).join("\t")).join("\n");
    try{await navigator.clipboard.writeText(s);say("Tabla copiada.");}catch{const t=el("textarea");t.value=s;body.append(t);t.select();say("Selecciona o copia el texto mostrado.");}
   },exports);
   body.append(exports);
  }catch(e){body.replaceChildren();say(e.message||"No se pudo completar.",true);}
 }
 addEventListener("pagehide",()=>clearInterval(interval));
 addEventListener("pageshow",event=>{if(event.persisted)render();});
 render();
}
