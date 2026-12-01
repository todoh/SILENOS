"use strict";

{
  const host=document.querySelector("#editor-datos"),id=document.documentElement.dataset.tool,tool=DT[id];
  const el=(tag,text,css)=>{const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=text;if(css)n.className=css;return n;};
  const left=el("section",null,"dt-panel"),right=el("section",null,"dt-panel"),fields=el("div",null,"dt-fields");
  const actions=el("div",null,"dt-actions"),status=el("p",null,"dt-status"),metrics=el("div",null,"dt-info"),exports=el("div",null,"dt-actions");
  const view=el("div"),progress=el("progress"),cancel=el("button","Cancelar"),jump=el("a","Ir al resultado","dt-jump");
  const example=el("button","Probar ejemplo"),run=el("button","Procesar datos","dt-primary");
  right.id="resultado-datos";jump.href="#resultado-datos";status.setAttribute("role","status");
  progress.max=1;progress.setAttribute("aria-label","Progreso del procesamiento");
  progress.hidden=cancel.hidden=true;
  for(const b of [example,run,cancel])b.type="button";
  actions.append(example,run,cancel);
  left.append(el("h2","Datos y opciones"),el("p",tool.editor?"Carga una tabla y pulsa Procesar datos. Para pegar desde una hoja de cálculo, selecciona la primera celda de destino.":"Carga un archivo o pega tus datos. Si es la primera vez, prueba el ejemplo."),jump,fields,actions,progress);
  right.append(el("h2","Vista previa y descargas"),status,metrics,exports,view);
  host.append(left,right);

  const values={},inputs={},notices=new Map(),fileFields=[],history=[];
  let worker=null,timer=null,token=0,busy=false,result=null,rowPage=0,colPage=0,selectedRow=null,selectedCol=null,editorClean=true,focusAfterAction=null;
  const ROWS=30,COLS=14;
  function say(text,error=false){status.textContent=text;status.toggleAttribute("data-error",error);}
  function state(b){
    busy=b;cancel.hidden=progress.hidden=!b;run.disabled=example.disabled=b;
    for(const input of [...Object.values(inputs),...fileFields])input.disabled=b;
  }
  function set(key,value,display=true){
    const input=inputs[key];
    if(input?.type==="checkbox")input.checked=value;
    else if(input&&display)input.value=String(value);
    if(input?.tagName==="TEXTAREA"&&display)value=input.value;
    values[key]=value;
  }
  function finish(){
    if(worker)worker.terminate();
    worker=null;clearTimeout(timer);timer=null;state(false);
  }
  function stop(){
    if(!busy)return;
    token++;finish();say("Procesamiento cancelado.");
  }
  function changed(key){
    if(key==="sheet"&&result){process();return;}
    if(tool.editor&&result&&["fileType","outputSep","bom","safe"].includes(key)){renderFiles();return;}
    if(result){exports.replaceChildren();say("Hay cambios en la entrada. Pulsa Procesar datos para actualizar el resultado.");}
  }
  function save(file){
    const url=URL.createObjectURL(new Blob([file.data],{type:file.mime+(typeof file.data==="string"?";charset=utf-8":"")}));
    const a=el("a");a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  async function copy(value){
    try{await navigator.clipboard.writeText(value);say("Resultado copiado.");}
    catch{
      const field=el("textarea");field.value=value;field.style.position="fixed";field.style.left="-9999px";document.body.append(field);
      field.focus();field.select();
      try{say(document.execCommand("copy")?"Resultado copiado.":"No se pudo copiar. Usa la descarga.");}
      finally{field.remove();}
    }
  }
  const b=(label,fn,parent,css)=>{
    const node=el("button",label,css);node.type="button";node.onclick=()=>{
      try{const action=fn();action?.catch?.(e=>say(e.message,true));}catch(e){say(e.message,true);}
    };
    parent.append(node);return node;
  };
  function outputFiles(){
    if(!result)return [];
    if(tool.editor)return dEditorResult(result.table,values).files;
    return result.files||[];
  }
  function renderFiles(){
    exports.replaceChildren();
    const files=tool.editor?[{name:"tabla-editada."+(values.fileType==="TSV"?"tsv":"csv")}]:result?.files||[];
    for(const [i,file] of files.entries())b("Descargar "+file.name,()=>save(outputFiles()[i]),exports,i===0?"dt-primary":null);
    if(tool.editor||typeof files[0]?.data==="string")b("Copiar resultado",()=>copy(outputFiles()[0].data),exports);
  }
  function previewText(file){
    if(typeof file?.data!=="string"||tool.editor)return;
    const details=el("details"),title=el("summary","Ver salida como texto"),area=el("textarea");
    area.rows=8;area.readOnly=true;area.setAttribute("aria-label","Contenido de salida");
    area.value=file.data.slice(0,100000);
    details.append(title,area);
    if(file.data.length>100000)details.append(el("p","Se muestran los primeros 100 000 caracteres. La descarga incluye el resultado completo."));
    return details;
  }
  function edit(fn,undo){
    fn();history.push(undo);if(history.length>60)history.shift();editorClean=false;
  }
  function uniqueColumn(headers,initial="Columna"){
    const used=new Set(headers);let n=1;
    while(used.has(initial+" "+n))n++;
    return initial+" "+n;
  }
  function renderTable(){
    view.replaceChildren();
    const t=result?.table;if(!t)return;
    let undoButton;
    const totalRows=Math.max(1,Math.ceil(t.rows.length/ROWS)),totalCols=Math.max(1,Math.ceil(t.headers.length/COLS));
    rowPage=Math.max(0,Math.min(totalRows-1,rowPage));colPage=Math.max(0,Math.min(totalCols-1,colPage));
    const r0=rowPage*ROWS,c0=colPage*COLS,nav=el("div",null,"dt-actions");
    function page(label,pageIndex,total,handler){
      if(total<=1)return;
      b(label+" anteriores",()=>{handler(-1);renderTable();},nav).disabled=pageIndex===0;
      nav.append(el("span",(pageIndex+1)+" / "+total));
      b(label+" siguientes",()=>{handler(1);renderTable();},nav).disabled=pageIndex+1===total;
    }
    page("Filas",rowPage,totalRows,n=>rowPage+=n);
    page("Columnas",colPage,totalCols,n=>colPage+=n);
    if(nav.childElementCount)view.append(nav);
    if(tool.editor){
      const toolbar=el("div",null,"dt-actions"),hint=el("output","Selecciona una fila o columna para modificarla.");
      hint.id="seleccion-tabla";toolbar.append(hint);
      function announceSelection(){
        hint.textContent=[selectedRow===null?"":("Fila "+(selectedRow+1)),selectedCol===null?"":("Columna "+(selectedCol+1))].filter(Boolean).join(" · ")||"Selecciona una fila o columna para modificarla.";
      }
      function modify(name,fn){b(name,()=>{fn();renderTable();renderFiles();},toolbar);}
      modify("Añadir fila",()=>{
        dBoundRows(t.rows.length+1,t.headers.length);
        const at=selectedRow===null?t.rows.length:selectedRow+1,row=Array(t.headers.length).fill("");
        edit(()=>t.rows.splice(at,0,row),()=>t.rows.splice(at,1));rowPage=Math.floor(at/ROWS);selectedRow=at;
      });
      modify("Borrar fila",()=>{
        if(selectedRow===null||!t.rows[selectedRow])throw Error("Selecciona una fila.");
        const i=selectedRow,r=t.rows[i];edit(()=>t.rows.splice(i,1),()=>t.rows.splice(i,0,r));selectedRow=null;
      });
      modify("Añadir columna",()=>{
        dBoundRows(t.rows.length,t.headers.length+1);
        const at=selectedCol===null?t.headers.length:selectedCol+1,name=uniqueColumn(t.headers);
        edit(()=>{t.headers.splice(at,0,name);for(const r of t.rows)r.splice(at,0,"");},()=>{t.headers.splice(at,1);for(const r of t.rows)r.splice(at,1);});
        selectedCol=at;colPage=Math.floor(at/COLS);
      });
      modify("Borrar columna",()=>{
        if(selectedCol===null||selectedCol>=t.headers.length)throw Error("Selecciona una columna.");
        if(t.headers.length===1)throw Error("La tabla necesita al menos una columna.");
        const i=selectedCol,head=t.headers[i],cells=t.rows.map(r=>r[i]);
        edit(()=>{t.headers.splice(i,1);for(const r of t.rows)r.splice(i,1);},()=>{t.headers.splice(i,0,head);t.rows.forEach((r,j)=>r.splice(i,0,cells[j]));});
        selectedCol=null;
      });
      for(const [label,dir] of [["Mover columna a la izquierda",-1],["Mover columna a la derecha",1]]){
        modify(label,()=>{
          if(selectedCol===null)throw Error("Selecciona una columna.");
          const i=selectedCol,j=i+dir;if(j<0||j>=t.headers.length)return;
          const swap=()=>{[t.headers[i],t.headers[j]]=[t.headers[j],t.headers[i]];for(const r of t.rows)[r[i],r[j]]=[r[j],r[i]];};
          edit(swap,swap);selectedCol=j;colPage=Math.floor(j/COLS);
        });
      }
      modify("Ordenar por columna",()=>{
        if(selectedCol===null)throw Error("Selecciona una columna.");
        const prior=t.rows.slice(),i=selectedCol,c=new Intl.Collator("es",{numeric:true,sensitivity:"base"});
        edit(()=>t.rows.sort((a,b)=>c.compare(a[i],b[i])),()=>{t.rows=prior;});selectedRow=null;
      });
      undoButton=b("Deshacer",()=>{
        if(!history.length)return;
        history.pop()();editorClean=history.length===0;selectedRow=null;selectedCol=null;renderTable();renderFiles();say("Último cambio deshecho.");
      },toolbar);
      undoButton.disabled=!history.length;
      view.append(toolbar);announceSelection();
      focusAfterAction=(r,c)=>{selectedRow=r;selectedCol=c;announceSelection();};
    }
    const wrap=el("div",null,"dt-table");
    wrap.tabIndex=0;wrap.setAttribute("aria-label","Tabla; desplázate para ver sus columnas");
    const table=el("table"),head=el("thead"),tr=el("tr"),body=el("tbody");
    const index=el("th","Fila");index.scope="col";tr.append(index);
    t.headers.slice(c0,c0+COLS).forEach((name,i)=>{
      const th=el("th");th.scope="col";
      if(tool.editor){
        const input=el("input");input.value=name;input.setAttribute("aria-label","Nombre de columna "+(c0+i+1));
        input.onfocus=()=>focusAfterAction(null,c0+i);
        input.onchange=()=>{
          const label=input.value.trim();
          if(!label||t.headers.some((x,j)=>x===label&&j!==c0+i)){input.value=name;say("Usa un nombre de columna único.",true);return;}
          const col=c0+i,previous=t.headers[col];edit(()=>t.headers[col]=label,()=>t.headers[col]=previous);
          undoButton.disabled=false;
        };
        th.append(input);
      }else th.textContent=name;
      tr.append(th);
    });
    head.append(tr);
    for(let r=r0;r<Math.min(r0+ROWS,t.rows.length);r++){
      const row=t.rows[r],line=el("tr"),n=el("th",String(r+1));n.scope="row";line.append(n);
      for(let c=c0;c<Math.min(c0+COLS,t.headers.length);c++){
        const cell=el("td"),value=row[c];
        if(tool.editor){
          const input=el("textarea");input.rows=1;input.value=dString(value);
          input.setAttribute("aria-label",t.headers[c]+", fila "+(r+1));input.onfocus=()=>focusAfterAction(r,c);
          input.onchange=()=>{
            const previous=row[c],next=input.value;
            if(next===previous)return;
            edit(()=>row[c]=next,()=>row[c]=previous);cell.dataset.changed="";
            undoButton.disabled=false;
            say("Celda actualizada.");
          };
          input.onpaste=event=>{
            const clipboard=event.clipboardData?.getData("text/plain")||"";
            if(!clipboard.includes("\t"))return;
            event.preventDefault();
            try{
              if(clipboard.length>D_MAX_FILE)throw Error("El bloque pegado supera los 20 MB.");
              const {rows,issues}=dReadCsv(clipboard,"\t");
              if(issues.length)throw Error("El bloque pegado contiene un campo TSV con comillas incorrectas.");
              const oldWidth=t.headers.length,oldLength=t.rows.length,newWidth=rows.reduce((n,line)=>Math.max(n,c+line.length),oldWidth);
              const newLength=Math.max(oldLength,r+rows.length);
              dBoundRows(newLength,newWidth);
              const prior=rows.map((line,i)=>t.rows[r+i]?.slice(c,c+line.length));
              edit(()=>{
                while(t.headers.length<newWidth)t.headers.push(uniqueColumn(t.headers));
                for(const row of t.rows)while(row.length<newWidth)row.push("");
                while(t.rows.length<newLength)t.rows.push(Array(newWidth).fill(""));
                rows.forEach((line,i)=>line.forEach((value,j)=>{t.rows[r+i][c+j]=value;}));
              },()=>{
                t.rows.length=oldLength;t.headers.length=oldWidth;
                rows.forEach((line,i)=>prior[i]?.forEach((value,j)=>{t.rows[r+i][c+j]=value;}));
                for(const row of t.rows)row.length=oldWidth;
              });
              renderTable();renderFiles();say(rows.length+" filas pegadas en la tabla. Puedes deshacer el bloque.");
            }catch(e){say(e.message,true);}
          };
          cell.append(input);
        }else cell.textContent=dString(value);
        line.append(cell);
      }
      body.append(line);
    }
    if(!t.rows.length){
      const row=el("tr"),cell=el("td","No hay filas que mostrar.");cell.colSpan=Math.min(COLS,t.headers.length)+1;row.append(cell);body.append(row);
    }
    table.append(head,body);wrap.append(table);view.append(wrap);
    const out=previewText(result.files?.[0]);if(out)view.append(out);
  }
  function render(){
    metrics.replaceChildren();exports.replaceChildren();view.replaceChildren();
    if(!result){view.append(el("p","Prueba el ejemplo o carga los datos para ver el resultado.","dt-empty"));return;}
    if(result.issues?.length){
      const list=el("details"),caption=el("summary","Ver avisos ("+dCount(result.issues.length)+")"),wrap=el("ul");
      list.append(caption,wrap);
      for(const [location,message] of result.issues.slice(0,150))wrap.append(el("li",location+" · "+message));
      if(result.issues.length>150)list.append(el("p","Se muestran los primeros 150 avisos."));
      metrics.append(list);
    }
    if(result.warnings?.length){
      const list=el("ul");
      for(const warning of result.warnings.slice(0,60))list.append(el("li",warning));
      metrics.append(list);
    }
    renderFiles();
    if(result.table)renderTable();
    else {const details=previewText(result.files?.[0]);if(details){details.open=true;view.append(details);}}
  }
  function receive(message,request){
    if(request!==token)return;
    if(message.fraction!==undefined){progress.value=message.fraction;if(message.status)say(message.status);return;}
    finish();
    if(message.error){result=null;render();say(message.error,true);return;}
    result=message.result;
    if(result.choices)for(const [key,{options,value}] of Object.entries(result.choices)){
      const node=inputs[key];node.replaceChildren(...options.map(option=>new Option(option,option)));set(key,value);
    }
    rowPage=colPage=0;selectedRow=selectedCol=null;history.length=0;editorClean=true;
    render();say(result.summary||"Resultado listo.");
  }
  async function process(){
    if(busy)return;
    const request=++token,parameters={...values};
    result=null;render();state(true);progress.value=0;say("Procesando datos…");
    if(!tool.main&&location.protocol!=="file:"&&window.Worker){
      try{
        worker=new Worker("../procesar.worker.js?v=datos-1");
        worker.onmessage=e=>receive(e.data,request);
        worker.onerror=()=>receive({error:"No se pudo iniciar el procesamiento. Comprueba que todos los archivos de la herramienta estén disponibles."},request);
        timer=setTimeout(()=>receive({error:"La operación tardó demasiado. Prueba con menos datos o un esquema más sencillo."},request),45000);
        worker.postMessage({id,values:parameters});return;
      }catch(e){receive({error:e.message},request);return;}
    }
    if(id==="validador-json-schema"){receive({error:"Abre esta página desde el sitio o desde localhost para validar dentro del proceso aislado."},request);return;}
    await new Promise(r=>setTimeout(r,30));
    if(request!==token)return;
    try{
      const output=await tool.run(parameters,(fraction,message)=>receive({fraction,status:message},request));
      receive({result:output},request);
    }catch(e){receive({error:e.message||"No se pudo procesar el archivo."},request);}
  }
  async function fileText(file){
    if(file.size>D_MAX_FILE)throw Error("El archivo supera los 20 MB.");
    const raw=await file.arrayBuffer(),bytes=new Uint8Array(raw);
    if(bytes[0]===255&&bytes[1]===254)return new TextDecoder("utf-16le").decode(raw);
    if(bytes[0]===254&&bytes[1]===255)return new TextDecoder("utf-16be").decode(raw);
    try{return new TextDecoder("utf-8",{fatal:true}).decode(raw);}
    catch{return new TextDecoder("windows-1252").decode(raw);}
  }
  for(const spec of tool.fields){
    const label=el("label",spec.type==="checkbox"?null:spec.label),input=el(spec.type==="select"?"select":spec.type==="textarea"?"textarea":"input");
    if(input.tagName==="INPUT")input.type=spec.type;
    if(spec.type==="file"){
      const note=el("output");notices.set(spec.key,note);
      fileFields.push(input);input.accept=spec.accept;
      label.append(input,note);
      input.onchange=async()=>{
        const selected=input.files[0];if(!selected)return;
        try{
          if(selected.size>D_MAX_FILE)throw Error("El archivo supera los 20 MB.");
          if(spec.key==="workbook"){
            values.workbook=selected;values.excelSample=false;set("sheet","");
            note.textContent=selected.name;process();return;
          }
          const text=await fileText(selected);
          if(input.files[0]!==selected||busy)return;
          if(spec.key==="config"){
            const cfg=dParseJSON(text,"Configuración");
            if(cfg?.version!==1||typeof cfg.columns!=="string")throw Error("La configuración debe contener version: 1 y columns.");
            set("columns",cfg.columns);note.textContent=selected.name;changed("columns");return;
          }
          const large=text.length>280000;
          if(large&&inputs[spec.key])inputs[spec.key].value="";
          set(spec.key,text,!large);
          note.textContent=selected.name+(large?" · Archivo cargado. El cuadro se deja vacío por tamaño.":" · Archivo cargado.");
          changed(spec.key);
        }catch(e){say(e.message,true);}
        finally{if(input.files[0]===selected)input.value="";}
      };
    }else{
      inputs[spec.key]=input;
      if(spec.type==="select"){
        for(const option of spec.options)input.add(new Option(option,option));
        if(!spec.options.length)input.add(new Option("Abre un libro para ver las hojas",""));
      }
      if(spec.type==="number"){input.min=spec.min;input.max=spec.max;input.step="1";}
      if(spec.type==="textarea"){input.rows=spec.key==="source"||spec.key==="second"?7:4;input.maxLength=300000;}
      if(spec.type==="text")input.maxLength=4000;
      set(spec.key,spec.value??"");label.append(input);
      if(spec.type==="checkbox")label.append(document.createTextNode(spec.label));
      input.addEventListener(["checkbox","select"].includes(spec.type)?"change":"input",()=>{
        if(spec.type==="number"&&!Number.isFinite(input.valueAsNumber))return;
        values[spec.key]=spec.type==="checkbox"?input.checked:spec.type==="number"?Math.max(spec.min,Math.min(spec.max,Math.round(input.valueAsNumber))):input.value;
        if(notices.has(spec.key))notices.get(spec.key).textContent="";
        changed(spec.key);
      });
    }
    fields.append(label);
  }
  example.onclick=()=>{
    if(tool.editor&&!editorClean&&!confirm("¿Cargar el ejemplo y sustituir las ediciones actuales?"))return;
    for(const item of tool.fields)if(item.type!=="file")set(item.key,item.value??"");
    for(const notice of notices.values())notice.textContent="";
    if(id==="excel-a-csv")values.workbook=null;
    for(const [key,value] of Object.entries(tool.example||{}))set(key,value);
    process();
  };
  run.onclick=()=>{
    if(tool.editor&&!editorClean&&!confirm("¿Procesar la entrada y sustituir las ediciones actuales?"))return;
    process();
  };
  cancel.onclick=stop;
  addEventListener("pagehide",()=>{if(busy)stop();});
  render();
}
