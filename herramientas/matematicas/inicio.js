"use strict";

{
 const root=document.querySelector("#editor-datos"),id=document.documentElement.dataset.tool,tool=MT[id],state={};
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=text;if(cls)n.className=cls;return n;};
 const controls=el("section",null,"dt-panel"),panel=el("section",null,"dt-panel math-result"),fields=el("div",null,"dt-fields"),actions=el("div",null,"dt-actions");
 const status=el("p",null,"dt-status"),out=el("div"),jump=el("a","Ir al resultado","dt-jump");
 panel.id="resultado-matematicas";jump.href="#resultado-matematicas";status.setAttribute("role","status");
 controls.append(el("h2","Datos y opciones"),el("p","Prueba el ejemplo o introduce tus valores. Usa coma o punto para los decimales."),jump,fields,actions);
 panel.append(el("h2","Resultado"),status,out);root.append(controls,panel);
 const values={},inputs={};
 const button=(label,run,where,primary=false)=>{
  const b=el("button",label,primary?"dt-primary":null);b.type="button";b.onclick=()=>{try{const p=run();p?.catch?.(e=>say(e.message,true));}catch(e){say(e.message,true);}};where.append(b);return b;
 };
 function say(message,error=false){status.textContent=message;status.toggleAttribute("data-error",error);}
 function set(key,value){values[key]=value;if(inputs[key])inputs[key].value=value;}
 function changed(){say("Pulsa Calcular para actualizar el resultado.");}
 for(const spec of tool.fields){
  const label=el("label",spec.label),n=el(spec.type==="select"?"select":spec.type==="textarea"?"textarea":"input");
  if(spec.type==="select")for(const x of spec.options)n.add(new Option(x,x));
  if(spec.type==="textarea"){n.rows=5;n.maxLength=1500000;}
  if(spec.type==="text")n.maxLength=2200;
  if(spec.type==="file"){
   n.type="file";n.accept=".csv,.tsv,.txt,text/csv,text/plain,text/tab-separated-values";
   n.onchange=async()=>{
    const file=n.files[0];if(!file)return;
    try{
     if(file.size>1500000)throw Error("El archivo supera el límite de 1,5 MB.");
     const data=await file.text();if(n.files[0]!==file)return;
     set(spec.key,data);say(file.name+" cargado. Indica la columna si el archivo tiene varias y pulsa Calcular.");
    }catch(e){say(e.message,true);}finally{if(n.files[0]===file)n.value="";}
   };
  }else{
   inputs[spec.key]=n;set(spec.key,spec.value);
   n.addEventListener(n.tagName==="SELECT"?"change":"input",()=>{values[spec.key]=n.value;changed();});
   if(n.tagName==="INPUT")n.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();calculate();}});
  }
  label.append(n);fields.append(label);
 }
 button("Calcular",()=>calculate(true),actions,true);
 button("Probar ejemplo",()=>{
  for(const spec of tool.fields)if(spec.type!=="file")set(spec.key,spec.value);
  calculate(true);
 },actions);
 const historyKey="silenos-calculadora-historial";
 if(tool.history){
  try{const data=JSON.parse(localStorage.getItem(historyKey)||"[]");state.history=Array.isArray(data)?data.filter(s=>typeof s==="string").slice(0,20):[];}catch{state.history=[];}
 }
 function historyBox(){
  if(!tool.history||!state.history.length)return;
  const d=el("details"),ul=el("ul");d.append(el("summary","Historial local"),ul);
  for(const item of state.history){const li=el("li");button(item,()=>{set("expr",item.split(" = ")[0]);calculate(true);},li);ul.append(li);}
  button("Borrar historial",()=>{state.history=[];try{localStorage.removeItem(historyKey);}catch{/* Optional storage. */}calculate();},d);out.append(d);
 }
 function download(name,data,type){
  const url=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type:type+";charset=utf-8"})),link=el("a");
  link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 function table(data){
  const wrap=el("div",null,"dt-table"),table=el("table"),thead=el("thead"),head=el("tr"),body=el("tbody");
  wrap.tabIndex=0;wrap.setAttribute("aria-label","Tabla de resultados");
  for(const label of data.headers){const th=el("th",label);th.scope="col";head.append(th);}
  thead.append(head);
  for(const row of data.rows.slice(0,400)){const tr=el("tr");row.forEach(n=>tr.append(el("td",String(n))));body.append(tr);}
  table.append(thead,body);wrap.append(table);return wrap;
 }
 function calculate(saveHistory=false){
  try{
   const r=tool.run(values,state);out.replaceChildren();say(r.kind||"Resultado numérico aproximado");
   out.append(el("p",r.title,"math-formula"));
   if(saveHistory&&r.history){
    state.history=[r.history,...state.history.filter(x=>x!==r.history)].slice(0,20);
    try{localStorage.setItem(historyKey,JSON.stringify(state.history));}catch{/* Optional storage. */}
   }
   if(r.steps.length){const ol=el("ol");for(const step of r.steps)ol.append(el("li",step));out.append(ol);}
   if(r.chart)renderChart(r.chart,out);
   if(r.secondary){out.append(el("h3","Residuos"));renderChart(r.secondary,out,"residuos");}
   if(r.tree)renderTree(r.tree,out);
   for(const t of r.tables||[])if(t.rows.length)out.append(table(t));
   const downloads=el("div",null,"dt-actions");
   if(r.csv)button("Descargar CSV",()=>download(id+".csv",r.csv,"text/csv"),downloads);
   button("Copiar resultado",async()=>{
    const content=[r.title,...r.steps,...(r.tables||[]).map(t=>[t.headers,...t.rows].map(row=>row.join("\t")).join("\n"))].join("\n");
    try{await navigator.clipboard.writeText(content);say("Resultado copiado.");}
    catch{const a=el("textarea");a.value=content;panel.append(a);a.select();try{say(document.execCommand("copy")?"Resultado copiado.":"Selecciona el resultado para copiarlo.");}finally{a.remove();}}
   },downloads);
   out.append(downloads);historyBox();
  }catch(e){out.replaceChildren();say(e.message||"No se pudo completar el cálculo.",true);}
 }
 const NS="http://www.w3.org/2000/svg";
 const node=(name,attrs={},text)=>{
  const n=document.createElementNS(NS,name);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  if(text!==undefined)n.textContent=text;return n;
 };
 function extent(values){
  let lo=Infinity,hi=-Infinity;
  for(const x of values)if(Number.isFinite(x)){lo=Math.min(x,lo);hi=Math.max(x,hi);}
  if(!Number.isFinite(lo))return [-1,1];
  const d=(hi-lo)||Math.max(1,Math.abs(lo)*.2),pad=d*.06;
  if(!Number.isFinite(d+pad))return [-1,1];
  return [lo-pad,hi+pad];
 }
 function createSvg(description){
  const svg=node("svg",{xmlns:NS,viewBox:"0 0 640 350",width:640,height:350,class:"math-chart",role:"img","aria-label":description});
  svg.append(node("title",{},description));return svg;
 }
 function appendChart(svg,host,label="grafico"){
  host.append(svg);
  const opts=el("div",null,"dt-actions");
  const asSvg=()=>{
   const copy=svg.cloneNode(true),style=node("style",{},'text{fill:#161616;font:12px system-ui}.axis{stroke:#333;opacity:.55}.grid{stroke:#333;opacity:.16}');
   copy.insertBefore(style,copy.firstChild);
   return new Blob([new XMLSerializer().serializeToString(copy)],{type:"image/svg+xml;charset=utf-8"});
  };
  button("Descargar SVG",()=>download(id+"-"+label+".svg",asSvg(),"image/svg+xml"),opts);
  button("Descargar PNG",async()=>{
   const u=URL.createObjectURL(asSvg());
   try{
    const img=new Image();img.src=u;await img.decode();
    const canvas=el("canvas");canvas.width=1280;canvas.height=700;
    const c=canvas.getContext("2d");c.fillStyle="#fff";c.fillRect(0,0,1280,700);c.drawImage(img,0,0,1280,700);
    const b=await new Promise(r=>canvas.toBlob(r,"image/png"));if(!b)throw Error("No se pudo crear la imagen.");download(id+"-"+label+".png",b,"image/png");
   }finally{URL.revokeObjectURL(u);}
  },opts);
  host.append(opts);
  return opts;
 }
 function renderChart(graph,host,label){
  const svg=createSvg(graph.boxes?"Diagrama de caja":"Gráfico calculado"),X=60,Y=25,W=552,H=265;
  const series=graph.series||[],boxes=graph.boxes||[],bars=series.flatMap(g=>g.bars||[]);
  const xx=[],yy=[];
  for(const g of series)for(const [a,b] of g.points||[])if(Number.isFinite(a)&&Number.isFinite(b)){xx.push(a);yy.push(b);}
  for(const [a,b,h] of bars){xx.push(a,b);yy.push(0,h);}
  for(const [i,g] of boxes.entries()){xx.push(i);yy.push(g.l,g.r,...g.out);}
  if(series.some(g=>g.fill))yy.push(0);
  if(tool.pan&&yy.length>50){
   const s=yy.slice().sort((a,b)=>a-b),trim=Math.floor(s.length*.02);
   if(trim)yy.splice(0,yy.length,s[trim],s[s.length-1-trim]);
  }
  const [x0,x1]=graph.x||extent(xx),[y0,y1]=graph.y||extent(yy);
  const px=x=>X+(x-x0)*W/(x1-x0),py=y=>Y+H-(y-y0)*H/(y1-y0);
  const clip="plot-"+(label||"principal"),defs=node("defs"),clipPath=node("clipPath",{id:clip});clipPath.append(node("rect",{x:X,y:Y,width:W,height:H}));defs.append(clipPath);svg.append(defs);
  for(let i=0;i<=5;i++){
   const x=X+W*i/5,y=Y+H*i/5;
   if(!boxes.length)svg.append(node("line",{x1:x,y1:Y,x2:x,y2:Y+H,class:"grid"}),node("text",{x,y:Y+H+20,"text-anchor":"middle"},mShow(x0+(x1-x0)*i/5)));
   svg.append(node("line",{x1:X,y1:y,x2:X+W,y2:y,class:"grid"}),node("text",{x:X-5,y:y+4,"text-anchor":"end"},mShow(y1-(y1-y0)*i/5)));
  }
  if(y0<=0&&y1>=0)svg.append(node("line",{x1:X,x2:X+W,y1:py(0),y2:py(0),class:"axis"}));
  if(x0<=0&&x1>=0&&!boxes.length)svg.append(node("line",{x1:px(0),x2:px(0),y1:Y,y2:Y+H,class:"axis"}));
  const g=node("g",{"clip-path":"url(#"+clip+")"});
  for(const item of series){
   if(item.kind==="bars"){
    for(const [a,b,h] of item.bars){
     const r=node("rect",{x:px(a),y:Math.min(py(0),py(h)),width:Math.max(.1,px(b)-px(a)-.5),height:Math.abs(py(h)-py(0)),fill:item.color,opacity:.83});
     r.append(node("title",{},mShow(a)+" a "+mShow(b)+": "+mShow(h)));g.append(r);
    }
   }else if(item.kind==="points"){
    const step=Math.max(1,Math.ceil(item.points.length/3500));
    for(let i=0;i<item.points.length;i+=step){
     const [x,y]=item.points[i];if(!Number.isFinite(x+y))continue;
     const c=node("circle",{cx:px(x),cy:py(y),r:3.4,fill:item.color,opacity:.8});c.append(node("title",{},"("+mShow(x)+", "+mShow(y)+")"));g.append(c);
    }
   }else{
    const blocks=[];let current=[];
    for(const [x,y] of item.points){
     if(!Number.isFinite(x+y)||Math.abs(py(y))>100000){
      if(current.length)blocks.push(current);current=[];continue;
     }
     if(current.length&&Math.abs(current.at(-1)[1]-py(y))>H*.95){blocks.push(current);current=[];}
     current.push([px(x),py(y)]);
    }
    if(current.length)blocks.push(current);
    for(const block of blocks){
     const points=block.map(([x,y])=>x.toFixed(3)+","+y.toFixed(3));
     if(item.fill)g.append(node("polygon",{points:[block[0][0]+","+py(0),...points,block.at(-1)[0]+","+py(0)].join(" "),fill:item.color,opacity:.2}));
     g.append(node("polyline",{points:points.join(" "),fill:"none",stroke:item.color,"stroke-width":2.25}));
    }
   }
  }
  for(const [i,b] of boxes.entries()){
   const x=px(i),w=Math.min(38,140/boxes.length),c=mColors[i%5],line=(a,b,c,d)=>node("line",{x1:a,y1:b,x2:c,y2:d,stroke:mColors[i%5],"stroke-width":1.7});
   g.append(line(x,py(b.l),x,py(b.r)),line(x-w/2,py(b.l),x+w/2,py(b.l)),line(x-w/2,py(b.r),x+w/2,py(b.r)),
    node("rect",{x:x-w,y:py(b.c),width:w*2,height:Math.max(1,py(b.a)-py(b.c)),fill:c,"fill-opacity":.25,stroke:c}),line(x-w,py(b.b),x+w,py(b.b)));
   for(const t of b.out.slice(0,250))g.append(node("circle",{cx:x,cy:py(t),r:3,fill:c}));
   svg.append(node("text",{x,y:Y+H+16,"text-anchor":"middle"},b.name.slice(0,20)));
  }
  svg.append(g);
  if(series.length){
   const legend=el("p");for(const item of series){const span=el("span","● "+item.name+"  ");span.style.color=item.color;legend.append(span);}host.append(legend);
  }
  const opts=appendChart(svg,host,label),coordinate=el("output","");host.append(coordinate);
  function locate(e){
   const rect=svg.getBoundingClientRect();
   const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
   return {x:x0+(point.x-X)*(x1-x0)/W,y:y0+(Y+H-point.y)*(y1-y0)/H,css:e.clientX-rect.x};
  }
  let drag=null;
  if(!boxes.length)svg.addEventListener("pointermove",e=>{const p=locate(e);coordinate.value="x ≈ "+mShow(p.x)+" · y ≈ "+mShow(p.y);});
  if(tool.pan){
   function change(a,b){set("a",String(a));set("b",String(b));calculate();}
   button("Acercar",()=>change(x0+(x1-x0)*.2,x1-(x1-x0)*.2),opts);
   button("Alejar",()=>change(x0-(x1-x0)*.3,x1+(x1-x0)*.3),opts);
   svg.addEventListener("pointerdown",e=>{if(e.button!==0)return;drag=locate(e);svg.setPointerCapture(e.pointerId);});
   svg.addEventListener("pointerup",e=>{if(!drag)return;const p=locate(e),d=p.x-drag.x,was=drag;drag=null;if(Math.abs(p.css-was.css)>5)change(x0-d,x1-d);else{set("at",String(p.x));calculate();}});
   svg.addEventListener("pointercancel",()=>drag=null);
  }
 }
 function renderTree(rows,host){
  const svg=createSvg("Árbol de probabilidades conjuntas"),pairs=[[140,85],[140,240]],ends=[52,122,202,270];
  for(let i=0;i<2;i++){
   const [x,y]=pairs[i];
   svg.append(node("line",{x1:38,y1:155,x2:x,y2:y,stroke:mColors[i],"stroke-width":2}),node("text",{x:x-6,y:y-10},i?"no A":"A"));
   for(let j=0;j<2;j++){
    const k=i*2+j,t=ends[k];
    svg.append(node("line",{x1:x+12,y1:y,x2:314,y2:t,stroke:mColors[i],"stroke-width":2}),node("text",{x:324,y:t+4},rows[k][0]+" · "+mShow(rows[k][1])));
   }
  }
  appendChart(svg,host,"arbol");
 }
 calculate();
}
