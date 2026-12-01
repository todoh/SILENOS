"use strict";
{
 const root=document.querySelector("#editor-datos"),tool=GT[document.documentElement.dataset.tool],state={},v={},inputs={};
 const el=(tag,s,cls)=>{const a=document.createElement(tag);if(s!=null)a.textContent=s;if(cls)a.className=cls;return a;};
 const left=el("section",null,"dt-panel"),right=el("section",null,"dt-panel"),fields=el("div",null,"dt-fields"),actions=el("div",null,"dt-actions"),status=el("p",null,"dt-status"),body=el("div");
 right.id="resultado-geometria";status.setAttribute("role","status");
 const jump=el("a","Ir al resultado","dt-jump");jump.href="#resultado-geometria";
 left.append(el("h2","Datos y opciones"),el("p",tool.help||"Introduce los valores o prueba el ejemplo. Puedes usar coma o punto para los decimales."),jump,fields,actions);
 right.append(el("h2","Resultado"),status,body);root.append(left,right);
 const say=(s,bad=false)=>{status.textContent=s;status.toggleAttribute("data-error",bad);};
 function set(k,x){v[k]=x;const a=inputs[k];if(a){if(a.type==="checkbox")a.checked=x;else if(a.type!=="file")a.value=x;}}
 const btn=(s,fn,p,primary=false)=>{const b=el("button",s,primary?"dt-primary":null);b.type="button";b.onclick=()=>{try{fn()?.catch?.(e=>say(e.message,true));}catch(e){say(e.message,true);}};p.append(b);return b;};
 for(const f of tool.fields){
  const label=el("label",f.type==="checkbox"?null:f.label),n=el(f.type==="select"?"select":f.type==="textarea"?"textarea":"input");
  if(n.tagName==="INPUT")n.type=f.type;
  if(f.type==="select")for(const x of f.options)n.add(new Option(x,x));
  if(f.type==="file"){n.accept=f.accept;n.multiple=f.multiple;}
  if(f.type==="textarea"){n.rows=5;n.maxLength=800000;}
  inputs[f.key]=n;set(f.key,f.value??null);
  label.append(n);if(f.type==="checkbox")label.append(document.createTextNode(f.label));fields.append(label);
  n.addEventListener(["select","file","checkbox"].includes(f.type)?"change":"input",()=>{
   v[f.key]=f.type==="file"?Array.from(n.files):f.type==="checkbox"?n.checked:n.value;
   if(f.type==="file"||f.type==="select"||f.type==="checkbox")calculate();else say("Pulsa Calcular para actualizar.");
  });
  if(f.type==="text")n.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();calculate();}};
 }
 btn("Calcular",calculate,actions,true);
 btn("Probar ejemplo",()=>{for(const f of tool.fields){if(f.type==="file")inputs[f.key].value="";set(f.key,f.value??null);}tool.reset?.(state);calculate();},actions);
 function save(f){const u=URL.createObjectURL(new Blob([f.data],{type:f.type})),a=el("a");a.href=u;a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000);}
 let version=0,animation;
 const ctx={set,state,calculate,values:v};
 async function calculate(){
  const seq=++version;cancelAnimationFrame(animation);say("Calculando…");
  try{
   const r=await tool.run({...v},state);if(seq!==version)return;
   body.replaceChildren(el("p",r.title,"geo-main"));say(r.kind||"Cálculo completado");
   if(r.steps.length){const list=el("ul");for(const x of r.steps)list.append(el("li",x));body.append(list);}
   if(r.svg!==undefined){
    const stage=el("div");stage.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" class="geo-stage" width="640" height="320" viewBox="0 0 640 320" role="img" aria-label="Representación del resultado">'+r.svg+'</svg>';
    const svg=stage.firstChild;body.append(stage);
    if(r.point){
     svg.dataset.pick="";svg.onpointerup=e=>{if(e.button!==0)return;const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());r.point(p.x,p.y,ctx);};
    }
    if(r.animate){const start=performance.now();const tick=t=>{if(seq!==version)return;svg.innerHTML=r.animate((t-start)/1000);animation=requestAnimationFrame(tick);};animation=requestAnimationFrame(tick);}
   }
   if(r.attribution){
    const p=el("p",null,"geo-note"),a=el("a","© OpenStreetMap contributors");a.href="https://www.openstreetmap.org/copyright";a.target="_blank";a.rel="noopener";p.append(a);body.append(p);
   }
   if(r.table?.length){
    const wrap=el("div",null,"dt-table"),t=el("table"),head=el("thead"),b=el("tbody");
    const h=el("tr");for(const x of r.table[0]){const cell=el("th",x);cell.scope="col";h.append(cell);}head.append(h);
    for(const row of r.table.slice(1,251)){const tr=el("tr");for(const x of row)tr.append(el("td",fmt(x)));b.append(tr);}
    t.append(head,b);wrap.append(t);body.append(wrap);
    if(r.table.length>251)body.append(el("p","Se muestran las primeras 250 filas."));
   }
   const links=el("div",null,"dt-actions");
   for(const a of r.actions||[])btn(a.name,()=>a.run(ctx),links);
   for(const f of r.files||[])btn("Descargar "+f.name,()=>save(f),links,true);
   btn("Copiar resultado",async()=>{const text=[r.title,...r.steps,...(r.table||[]).map(x=>x.map(fmt).join("\t"))].join("\n");try{await navigator.clipboard.writeText(text);say("Resultado copiado.");}catch{const a=el("textarea");a.value=text;body.append(a);a.select();}},links);
   body.append(links);
  }catch(e){if(seq===version){body.replaceChildren();say(e.message||"No se pudo calcular.",true);}}
 }
 addEventListener("pagehide",()=>{version++;cancelAnimationFrame(animation);});
 calculate();
}
