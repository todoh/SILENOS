const host=document.querySelector("#editor-desarrollo");
const id=document.documentElement.dataset.tool;

function el(tag,text="",className=""){
  const n=document.createElement(tag);
  n.textContent=text;
  if(className)n.className=className;
  return n;
}
function button(text,action){
  const n=el("button",text,"dev-button");
  n.type="button";n.addEventListener("click",action);return n;
}
function download(name,data){
  const mime=name.endsWith(".zip")?"application/zip":name.endsWith(".bin")?"application/octet-stream":"text/plain;charset=utf-8";
  const url=URL.createObjectURL(new Blob([data],{type:mime}));
  const link=el("a");link.href=url;link.download=name;
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
async function copy(value,status){
  try{await navigator.clipboard.writeText(value);status.textContent="Copiado.";}
  catch{status.textContent="No se pudo copiar. Selecciona el resultado o descárgalo.";}
}
function table(rows){
  const wrapper=el("div","","dev-scroll");
  const t=el("table"),head=t.createTHead(),body=t.createTBody();
  rows.forEach((row,index)=>{
    const tr=(index?body:head).insertRow();
    row.forEach(value=>{
      const cell=el(index?"td":"th",value);
      if(!index)cell.scope="col";
      tr.append(cell);
    });
  });
  wrapper.append(t);return wrapper;
}
function renderTree(value,status){
  let count=0;
  function branch(key,item,path,depth){
    const copyPath=button(path,()=>copy(path,status));
    copyPath.classList.add("dev-path");
    const node=el("details"), summary=el("summary",key+" · "+Object.keys(item).length);
    node.append(summary,copyPath);
    if(depth===0)node.open=true;
    function populate(){
      if(node.dataset.loaded)return;
      node.dataset.loaded="true";
      const child=el("div","","dev-tree");
      for(const [name,value] of Object.entries(item)){
        if(count++>=2500){child.append(el("p","Se alcanzó el límite de nodos de la vista. El archivo conserva todos los datos."));break;}
        const suffix=Array.isArray(item)?"["+name+"]":"["+JSON.stringify(name)+"]";
        if(value!==null&&typeof value==="object"&&depth<23)child.append(branch(name,value,path+suffix,depth+1));
        else{
          const leaf=el("div","","dev-leaf");
          leaf.append(el("code",name+": "+(typeof value==="object"&&value!==null?"…":JSON.stringify(value))),button(path+suffix,()=>copy(path+suffix,status)));
          child.append(leaf);
        }
      }
      node.append(child);
    }
    node.addEventListener("toggle",()=>{if(node.open)populate();});
    if(node.open)populate();
    return node;
  }
  if(value===null||typeof value!=="object"){
    const leaf=el("div","","dev-leaf");leaf.append(el("code",JSON.stringify(value)),button("$",()=>copy("$",status)));return leaf;
  }
  return branch("Raíz",value,"$",0);
}
function diffView(data){
  const root=el("div","","dev-diff"+(data.parallel?" dev-parallel":""));
  const left=el("pre"),right=el("pre");
  if(data.parallel){
    const labels=el("div","","dev-diff-labels");
    labels.append(el("strong","Original"),el("strong","Modificado"));root.append(labels);
  }
  root.append(left);
  if(data.parallel)root.append(right);
  function block(parent,kind,text){
    const cell=el("span",text,"dev-"+kind);
    parent.append(cell);return cell;
  }
  const split=text=>text.match(/[^\n]*\n|[^\n]+$/g)||[];
  for(let i=0;i<data.diff.length;i++){
    const chunk=data.diff[i], next=data.diff[i+1];
    if(chunk.kind==="same"){block(left,"same",chunk.value);if(data.parallel)block(right,"same",chunk.value);continue;}
    const removed=chunk.kind==="removed"?split(chunk.value):[];
    const paired=chunk.kind==="removed"&&next?.kind==="added";
    const added=chunk.kind==="added"?split(chunk.value):paired?split(next.value):[];
    if(paired)i++;
    const rows=Math.max(removed.length,added.length);
    if(!data.parallel){
      removed.forEach(line=>block(left,"removed","− "+line));
      added.forEach(line=>block(left,"added","+ "+line));
      continue;
    }
    for(let n=0;n<rows;n++){
      const before=block(left,removed[n]?"removed":"same","");
      const after=block(right,added[n]?"added":"same","");
      if(removed[n]&&added[n]&&data.inline&&removed[n].length+added[n].length<2000){
        for(const word of data.inline(removed[n],added[n])){
          if(!word.added)before.append(word.removed?el("mark",word.value):document.createTextNode(word.value));
          if(!word.removed)after.append(word.added?el("mark",word.value):document.createTextNode(word.value));
        }
      }else{
        before.textContent=removed[n]||"\n";after.textContent=added[n]||"\n";
      }
    }
  }
  return root;
}
function renderPreview(root,data){
  const section=el("section","","dev-preview");
  section.append(el("h3","Vista previa"));
  const frame=el("iframe");
  frame.title="Vista previa del resultado";
  frame.referrerPolicy="no-referrer";
  frame.setAttribute("sandbox",data.scripts?"allow-scripts":data.imageMarkup?"allow-same-origin":"");
  const current=el("p","","dev-note");
  function observeImage(){
    const image=frame.contentDocument?.querySelector("img");
    if(!image)return;
    const show=()=>{current.textContent=image.currentSrc?"Imagen seleccionada: "+image.currentSrc:"Sin imagen seleccionada.";};
    image.addEventListener("load",show);
    image.addEventListener("error",()=>{current.textContent="No se pudo cargar la imagen seleccionada: "+image.currentSrc;});
    show();
  }
  if(data.imageMarkup){
    const trigger=button("Cargar imágenes",()=>{
      frame.hidden=false;
      frame.addEventListener("load",observeImage,{once:true});
      frame.srcdoc='<!doctype html><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}img{width:100%;height:auto;max-height:300px;object-fit:contain}</style>'+data.imageMarkup;
    });
    frame.hidden=true;section.append(trigger);
  }else frame.srcdoc=data.preview;
  if(data.resize){
    const label=el("label","Ancho de la vista");
    const width=el("select");
    for(const [name,val] of [["Adaptable","100%"],["Móvil · 375 px","375px"],["Tableta · 700 px","700px"],["Escritorio · 1024 px","1024px"]]){
      const option=el("option",name);option.value=val;width.append(option);
    }
    width.addEventListener("change",()=>{frame.style.width=width.value;if(data.imageMarkup&&!frame.hidden)setTimeout(observeImage,300);});
    label.append(width);section.append(label);
  }
  const viewport=el("div","","dev-scroll");
  viewport.append(frame);section.append(viewport,current);root.append(section);
}
function renderResult(container,data,status){
  container.replaceChildren();
  if(data.message)container.append(el("p",data.message,"dev-note"));
  if(data.swatch){
    const sample=el("p","Así se lee un texto sobre el fondo elegido.","dev-swatch");
    [sample.style.color,sample.style.backgroundColor]=data.swatch;container.append(sample);
  }
  if(data.card){
    const card=el("div","","dev-share");
    card.append(el("strong",data.card[0]),el("p",data.card[1]),el("small",data.card[2]));container.append(card);
  }
  if(data.preview||data.imageMarkup)renderPreview(container,data);
  if(data.hasTree)container.append(renderTree(data.tree,status));
  if(data.diff?.some(chunk=>chunk.kind!=="same")){
    const details=el("details");details.open=true;details.append(el("summary","Ver diferencias"),diffView(data));container.append(details);
  }
  if(data.matches){
    const marked=el("pre","","dev-marked");
    let offset=0;
    for(const match of data.matches){
      marked.append(document.createTextNode(data.original.slice(offset,match.offset)),el("mark",match.text||"▏"));
      offset=match.offset+match.text.length;
    }
    marked.append(document.createTextNode(data.original.slice(offset)));
    container.append(marked,table([["Posición","Coincidencia","Grupos"],...data.matches.map(match=>[match.offset+1,match.text||"(vacía)",JSON.stringify(match.groups||match.captures)])]));
  }
  if(data.table)container.append(table(data.table));
  const output=el("textarea","","dev-output");
  output.readOnly=true;output.value=data.text;output.spellcheck=false;output.setAttribute("aria-label","Resultado en texto");
  const actions=el("div","","dev-actions");
  if(!data.file)actions.append(button("Copiar resultado",()=>copy(data.text,status)));
  actions.append(button("Descargar "+data.name,()=>download(data.name,data.file??data.text)));
  for(const [name,content] of data.additional||[])actions.append(button("Descargar "+name,()=>download(name,content)));
  container.append(output,actions);
}
function mount(tool){
  const form=el("form","","dev-form");
  const fields=el("div","","dev-fields");
  const panel=el("section","","dev-panel");
  const output=el("div","","dev-result");
  const status=el("p","","dev-status");
  status.setAttribute("role","status");
  const inputs={},files={},uploads={};
  let revision=0;
  const submit=el("button",tool.action,"dev-button dev-primary");
  submit.type="submit";
  function invalidate(){
    revision++;
    submit.disabled=false;
    output.replaceChildren(el("p","Procesa la entrada para actualizar el resultado.","dev-note"));
    status.textContent="";
  }
  function updateVisibility(){
    if(id!=="generar-json-ld")return;
    const type=inputs.type.value;
    for(const [key,input] of Object.entries(inputs)){
      const visible=key==="type"||(type==="Rutas de navegación"?key==="crumbs":!["crumbs","price","currency","author","date"].includes(key)||(type==="Artículo"&&["author","date"].includes(key))||(type==="Producto"&&["price","currency"].includes(key)));
      input.closest(".dev-field").hidden=!visible;
    }
  }
  for(const [key,config] of Object.entries(tool.fields)){
    const row=el("div","","dev-field"+(config.type==="area"?" dev-wide":""));
    const label=el("label",config.label);label.htmlFor="dev-"+key;
    const input=el(config.type==="area"?"textarea":config.type==="select"?"select":"input");
    input.id=label.htmlFor;input.spellcheck=false;input.autocomplete="off";
    if(config.type==="select"){
      for(const choice of config.choices){const option=el("option",choice);option.value=choice;input.append(option);}
      input.value=config.sample;
    }else if(config.type==="area"){input.rows=key==="source"?8:4;input.placeholder="Pega o escribe aquí";}
    else {input.type=config.type;input.placeholder=config.sample||"";if(config.type==="date")input.value=config.sample;}
    input.addEventListener("input",()=>{
      if(key in files){delete files[key];if(uploads[key])uploads[key].value="";}
      invalidate();updateVisibility();
    });
    row.append(label,input);
    if(config.type==="area"){
      const upload=el("input");
      upload.type="file";upload.id="file-"+key;
      if(config.accept&&config.accept!=="*")upload.accept=config.accept;
      const caption=el("label","Abrir archivo","dev-upload");caption.htmlFor=upload.id;
      upload.addEventListener("change",async()=>{
        invalidate();
        const file=upload.files[0],cycle=revision;
        delete files[key];
        if(!file)return;
        if(file.size>8_000_000){upload.value="";status.textContent="El límite por archivo es 8 MB.";return;}
        try{
          if(id==="convertir-base64"&&inputs.mode.value==="Codificar"){
            const content=new Uint8Array(await file.arrayBuffer());
            if(cycle!==revision)return;
            files[key]=content;input.value="";status.textContent="Archivo listo: "+file.name;
          }else{
            const content=await file.text();
            if(cycle!==revision)return;
            input.value=content;status.textContent="Archivo cargado: "+file.name;
          }
        }catch{if(cycle===revision) status.textContent="No se pudo abrir el archivo.";}
      });
      uploads[key]=upload;row.append(caption,upload);
    }
    inputs[key]=input;fields.append(row);
  }
  function reset(example){
    form.reset();
    for(const key of Object.keys(files))delete files[key];
    if(example)for(const [key,config] of Object.entries(tool.fields))inputs[key].value=config.sample;
    invalidate();updateVisibility();
    if(example)form.requestSubmit();
    else inputs[Object.keys(inputs)[0]].focus();
  }
  const actions=el("div","","dev-actions");
  actions.append(submit,button("Cargar ejemplo",()=>reset(true)),button("Limpiar",()=>reset(false)));
  form.append(el("h2","Entrada"),fields,actions,status);
  panel.append(el("h2","Resultado"),output);
  output.append(el("p","Carga el ejemplo o introduce tus datos para empezar.","dev-note"));
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    const current=++revision;
    const values=Object.fromEntries(Object.entries(inputs).map(([name,node])=>[name,node.value]));
    const oversized=Object.values(values).some(value=>value.length>8_000_000);
    if(oversized){status.textContent="El límite de entrada por campo es 8 millones de caracteres.";return;}
    if(["comparar-codigo","probar-regex","probar-jsonpath"].includes(id)&&Object.values(values).some(value=>value.length>350_000)){
      status.textContent="Esta herramienta admite hasta 350 000 caracteres por campo.";return;
    }
    submit.disabled=true;
    status.textContent="Procesando…";
    output.replaceChildren();
    try{
      const data=await tool.run(values,{...files});
      if(revision!==current)return;
      for(const [key,value] of Object.entries(data.fill||{}))inputs[key].value=value;
      status.textContent="Resultado listo.";
      renderResult(output,data,status);
    }catch(error){
      if(revision!==current)return;
      status.textContent="Revisa la entrada: "+(error.message||String(error));
      for(const name of ["source","markup"])if(inputs[name]){inputs[name].setAttribute("aria-describedby","dev-status");break;}
    }finally{if(revision===current)submit.disabled=false;}
  });
  status.id="dev-status";
  updateVisibility();
  host.replaceChildren(form,panel);
}
async function main(){
  try{
    const category=host.dataset.module;
    const tools=category==="codigo"?(await import("./codigo.js")).codeTools:
      category==="datos"?(await import("./datos.js")).dataTools:(await import("./publicacion.js")).publishingTools;
    mount(tools[id]);
  }catch(error){
    host.textContent="No se pudo cargar la herramienta. Recarga esta página desde el servidor local.";
    console.error(error);
  }
}
main();

