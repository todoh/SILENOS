import {csvExport} from "./motor.js";
function el(tag,text="",className=""){
  const node=document.createElement(tag);node.textContent=text;if(className)node.className=className;return node;
}
function button(text,event,primary=false){
  const node=el("button",text,primary?"primary":"");node.type="button";node.addEventListener("click",event);return node;
}
function download(name,data){
  const filename=String(name).replace(/[\\/?%*:|"<>]/g,"_").slice(0,170);
  const type=name.endsWith(".pdf")?"application/pdf":name.endsWith(".zip")?"application/zip":name.endsWith(".csv")?"text/csv;charset=utf-8":name.endsWith(".html")?"text/html;charset=utf-8":"text/plain;charset=utf-8";
  const url=URL.createObjectURL(new Blob([data],{type})),link=el("a");
  link.href=url;link.download=filename;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1200);
}
function resultTable(title,rows,filename){
  const section=el("section","","fin-table");
  section.append(el("h3",title));
  const buttons=el("div","","actions table-actions");
  buttons.append(button("Descargar CSV",()=>download(filename,csvExport(rows))));
  if(rows.length<=1){section.append(el("p","No hay filas para este apartado.","note"));return section;}
  const frame=el("div","","fin-scroll");frame.tabIndex=0;frame.setAttribute("aria-label",title);
  const table=el("table"),head=table.createTHead(),header=head.insertRow(),body=table.createTBody();
  for(const name of rows[0]){const cell=el("th",name);cell.scope="col";header.append(cell);}
  frame.append(table);
  const perPage=60,total=rows.length-1,maxPage=Math.ceil(total/perPage);let page=0;
  const summary=el("span","","note");summary.setAttribute("role","status");
  const prev=button("Anterior",()=>show(page-1)),next=button("Siguiente",()=>show(page+1));
  if(maxPage>1)buttons.append(prev,next,summary);
  function show(n){
    page=n;body.replaceChildren();
    for(const row of rows.slice(1+n*perPage,1+(n+1)*perPage)){
      const tr=body.insertRow();
      for(const value of row)tr.append(el("td",value??"—"));
    }
    prev.disabled=n===0;next.disabled=n===maxPage-1;
    summary.textContent="Página "+(n+1)+" de "+maxPage+" · "+total+" filas";
  }
  show(0);section.append(frame,buttons);
  return section;
}
function chart(data,cleanups){
  const panel=el("figure","","fin-chart"),title=el("figcaption",data.caption),canvas=el("canvas"),legend=el("ul","","chart-key");
  const colors=["#3264dd","#007b60","#a24d0d"];
  data.series.forEach((s,i)=>{const entry=el("li",s.name);entry.style.setProperty("--series",colors[i]);legend.append(entry);});
  canvas.setAttribute("role","img");
  canvas.setAttribute("aria-label",data.caption+". Los valores se muestran en la tabla de resultados.");
  panel.append(title,canvas,legend);
  function draw(){
    const css=Math.max(210,panel.clientWidth-16),height=180,scale=window.devicePixelRatio||1;
    canvas.width=css*scale;canvas.height=height*scale;
    const c=canvas.getContext("2d");c.scale(scale,scale);
    const palette=getComputedStyle(panel);
    const values=data.series.flatMap(s=>s.values.filter(Number.isFinite));
    const max=Math.max(1,...values),min=Math.min(0,...values),width=css-69;
    const y=value=>12+(max-value)/(max-min)*135;
    const x=i=>58+i*width/Math.max(1,data.labels.length-1);
    c.font="11px system-ui";c.fillStyle=palette.color;c.strokeStyle=palette.getPropertyValue("--border");
    const format=new Intl.NumberFormat("es",{notation:"compact",maximumFractionDigits:2});
    for(let i=0;i<4;i++){const value=max-(max-min)*i/3;c.beginPath();c.moveTo(55,y(value));c.lineTo(css-5,y(value));c.stroke();c.fillText(format.format(value),2,y(value)+4);}
    const interval=Math.max(1,Math.ceil(data.labels.length/(css>440?7:4)));
    for(let i=0;i<data.labels.length;i+=interval)c.fillText(data.labels[i],Math.min(x(i),css-52),171);
    data.series.forEach((serie,k)=>{
      c.strokeStyle=colors[k];c.fillStyle=colors[k];c.lineWidth=2;
      if(k)c.setLineDash([6,3]);else c.setLineDash([]);
      c.beginPath();let hasStart=false;
      serie.values.forEach((value,i)=>{
        if(!Number.isFinite(value)){hasStart=false;return;}
        if(!hasStart)c.moveTo(x(i),y(value));else c.lineTo(x(i),y(value));
        hasStart=true;
      });
      c.stroke();
      if(serie.values.length===1){c.beginPath();c.arc(x(0),y(serie.values[0]),3,0,Math.PI*2);c.fill();}
    });
  }
  const observer=new ResizeObserver(draw);observer.observe(panel);
  cleanups.push(()=>observer.disconnect());
  return panel;
}
function feedback(output,data,id,cleanups){
  output.replaceChildren(el("h2",data.title));
  if(data.metrics.length){
    const cards=el("dl","","fin-metrics");
    for(const [name,value] of data.metrics){
      const metric=el("div");metric.append(el("dt",name),el("dd",value??"—"));cards.append(metric);
    }
    output.append(cards);
  }
  if(data.notes?.length){const list=el("ul","","fin-notes");for(const note of data.notes)list.append(el("li",note));output.append(list);}
  if(data.chart)output.append(chart(data.chart,cleanups));
  if(data.files?.length){
    const actions=el("div","","actions");
    for(const [file,value] of data.files)actions.append(button("Descargar "+file,()=>download(file,value),true));
    output.append(actions);
  }
  if(data.activity){
    const activity=el("section","","game-activity");
    output.append(activity);
    data.activity(activity,{el,button,table:resultTable,save:download,saveCSV:(name,rows)=>download(name,csvExport(rows)),cleanup:handler=>cleanups.push(handler)});
  }
  if(data.table.length)output.append(resultTable("Detalle del resultado",data.table,id+".csv"));
  for(const [i,section] of (data.sections||[]).entries())output.append(resultTable(section.title,section.rows,id+"-"+(i+2)+".csv"));
}
export function mount(tools){
  const id=document.documentElement.dataset.tool,tool=tools[id],host=document.querySelector("#tool");
  if(!tool){host.textContent="No se encontró la herramienta.";return;}
  const form=el("form","","panel"),fields=el("div","","fields"),details=el("details","","advanced");
  const options=el("div","","fields"),output=el("section","","panel fin-result"),notice=el("p","","status");
  const controls={},fileInputs={},cleanups=[];
  let revision=0;
  const submit=button(tool.action,execute,true);
  notice.id="status";notice.setAttribute("role","status");
  output.append(el("h2","Resultado"),el("p","Introduce los datos o carga el ejemplo para empezar.","note"));
  function resetOutput(){
    revision++;submit.disabled=false;notice.textContent="";
    while(cleanups.length)cleanups.pop()();
    output.replaceChildren(el("h2","Resultado"),el("p","Calcula para actualizar el informe.","note"));
  }
  for(const [key,def] of Object.entries(tool.fields)){
    const row=el("div","","field"+(def.type==="area"?" wide":""));
    const label=el("label",def.label);label.htmlFor="field-"+key;
    const input=el(def.type==="area"?"textarea":def.type==="select"?"select":"input");
    input.id=label.htmlFor;input.autocomplete="off";input.spellcheck=false;
    if(def.type==="select"){
      for(const value of def.choices){const option=el("option",value);option.value=value;option.defaultSelected=value===def.sample;input.append(option);}
    }else if(def.type==="area"){
      input.rows=5;input.placeholder="Pega o escribe aquí";
    }else{
      input.type=def.type||"text";
      if(def.advanced&&key!=="seed")input.defaultValue=def.sample;
      if(!def.type&&/^[+-]?\d+(?:[.,]\d+)?$/.test(def.sample))input.inputMode="decimal";
      input.placeholder=def.sample;
    }
    input.addEventListener("input",()=>{if(fileInputs[key])fileInputs[key].value="";resetOutput();});
    input.setAttribute("aria-describedby","status"+(def.help?" help-"+key:""));
    controls[key]=input;
    row.append(label,input);
    if(def.help){const hint=el("small",def.help,"hint");hint.id="help-"+key;row.append(hint);}
    if(def.file){
      const upload=el("input");upload.type="file";upload.id="upload-"+key;upload.accept=".csv,.tsv,.txt,.json,.js,text/csv,text/plain,application/json";
      const fileLabel=el("label","Abrir archivo local","upload-label");fileLabel.htmlFor=upload.id;
      const fileActions=el("div","","file-actions");fileActions.append(fileLabel,upload);
      if(def.sample&&def.help?.startsWith("Columnas:")){
        fileActions.append(button("Descargar CSV de ejemplo",()=>download("ejemplo-"+id+"-"+key+".csv","\uFEFF"+def.sample+"\r\n")));
      }
      upload.addEventListener("change",async()=>{
        resetOutput();
        const file=upload.files[0],cycle=revision;
        if(!file)return;
        if(file.size>5_000_000){upload.value="";notice.textContent="El límite por archivo es 5 MB.";return;}
        try{
          const bytes=await file.arrayBuffer();
          if(cycle!==revision)return;
          let content;
          try{content=new TextDecoder("utf-8",{fatal:true}).decode(bytes);}catch{content=new TextDecoder("windows-1252").decode(bytes);}
          if(content.includes("\0"))throw Error("El archivo debe ser texto CSV, TSV, JSON o JavaScript.");
          input.value=content;notice.textContent="Archivo abierto en el navegador: "+file.name;
        }catch(error){if(cycle===revision)notice.textContent="No se pudo abrir: "+error.message;}
      });
      fileInputs[key]=upload;row.append(fileActions);
    }
    (def.advanced?options:fields).append(row);
  }
  const refresh=()=>{
    form.reset();resetOutput();
  };
  function sample(){
    refresh();
    for(const [key,def] of Object.entries(tool.fields))controls[key].value=def.sample;
    execute();
  }
  async function execute(){
    if(submit.disabled||!form.reportValidity())return;
    const cycle=++revision;
    const input=Object.fromEntries(Object.entries(controls).map(([key,node])=>[key,node.value]));
    if(Object.values(input).some(x=>x.length>5_000_000)){notice.textContent="El texto supera el límite de 5 MB.";return;}
    submit.disabled=true;notice.textContent="Calculando…";
    while(cleanups.length)cleanups.pop()();
    output.replaceChildren(el("h2","Resultado"));
    try{
      await new Promise(resolve=>setTimeout(resolve,0));
      if(cycle!==revision)return;
      const data=await tool.run(input);
      if(cycle!==revision)return;
      for(const [key,value] of Object.entries(data.fill||{}))if(controls[key])controls[key].value=value;
      feedback(output,data,id,cleanups);notice.textContent="Actividad lista.";
    }catch(error){if(cycle===revision){notice.textContent="Revisa la entrada: "+(error.message||String(error));output.replaceChildren(el("h2","Resultado"),el("p","Revisa el detalle en el formulario.","note"));}}
    finally{if(cycle===revision)submit.disabled=false;}
  }
  form.addEventListener("submit",event=>event.preventDefault());
  form.addEventListener("keydown",event=>{
    if(event.key==="Enter"&&event.target.matches("input:not([type=file])")){
      event.preventDefault();execute();
    }
  });
  const actions=el("div","","actions");
  actions.append(submit,button("Cargar ejemplo",sample),button("Limpiar",refresh));
  form.append(el("h2","Datos y supuestos"),fields);
  if(options.childElementCount){details.append(el("summary","Opciones avanzadas"),options);form.append(details);}
  form.append(actions,notice);
  host.replaceChildren(form,output);
}

