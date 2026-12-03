function element(tag,value="",className=""){
  const n=document.createElement(tag);n.textContent=value;if(className)n.className=className;return n;
}
function action(text,handler,primary=false){
  const btn=element("button",text,primary?"primary":"");
  btn.type="button";btn.addEventListener("click",handler);return btn;
}
function safeName(name){return String(name).replace(/[\\/?%*:|"<>]/g,"_").slice(0,170)||"resultado.txt";}
function download(name,data){
  const url=URL.createObjectURL(new Blob([data],{type:typeof data==="string"?"text/plain;charset=utf-8":"application/octet-stream"}));
  const link=element("a");
  link.href=url;link.download=safeName(name);document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1200);
}
async function copy(value,status){
  try{await navigator.clipboard.writeText(value);status.textContent="Resultado copiado.";}
  catch{status.textContent=document.execCommand("copy")?"Resultado copiado.":"Selecciona el resultado o usa Descargar.";}
}
function put(input,value){
  if(input.type==="file"){input.value="";return;}
  input.value=value??"";
}
function feedback(output,data,notice){
  output.replaceChildren();
  if(data.message)output.append(element("p",data.message,"note"));
  if(data.checks?.length){
    const checks=element("ul","","checks");
    for(const entry of data.checks){
      const item=element("li"),status=element("strong",entry.estado,"state");
      status.dataset.state=entry.estado;
      item.append(status,element("span",entry.prueba),element("small",entry.detalle||""));checks.append(item);
    }
    output.append(checks);
  }
  const area=element("textarea","","out");
  area.value=data.output??"";area.readOnly=true;area.rows=9;area.spellcheck=false;area.setAttribute("aria-label","Resultado en texto");
  const footer=element("div","","actions");
  if(data.output)footer.append(action("Copiar resultado",()=>{area.select();copy(area.value,notice);}));
  if(data.name)footer.append(action("Descargar "+data.name,()=>download(data.name,data.download??data.output)));
  for(const [name,value] of data.files||[])footer.append(action("Descargar "+name,()=>download(name,value)));
  output.append(area,footer);
}
const largeFileIds=new Set(["hash-archivos","manifiesto-sha256"]);
const simpleFields={
 "hash-archivos":["source","archive","algo","expected"],
 "manifiesto-sha256":["archives","folder","manifest","mode"],
 "hmac":["source","key","format","expected"],
 "verificar-firma":["source","archive","key","signature","algo"],
 "pruebas-merkle":["mode","values","index","line","proof"],
 "cifrar-age":["mode","source","archive","recipients","identity","secret"],
 "openpgp":["mode","source","archive","public","private","signature"],
 "argon2id":["mode","secret","phc","memory"],
 "generar-contrasenas":["mode","length","alphabet","count"],
 "ml-kem":["algorithm","mode","source","public","private","cipher"],
 "verificar-jwt":["token","set","algorithm","issuer","audience"],
 "comparar-jwks":["before","after"],
 "inspector-webauthn":["source","challenge","origin","rp","key"],
 "comprobar-totp":["secret","qr","at","provided"],
 "auditar-secretos":["source","files","entropy"],
 "inspector-x509":["source","archive"],
 "validar-cadena-tls":["source","roots","host"],
 "validar-csr":["source","archive","cert"],
 "certificate-transparency":["mode","source","cert","key"],
 "auditar-ssh":["type","source","before"],
 "verificar-sigstore":["source","archive","bundle","key","roots","identity","issuer"],
 "verificar-slsa":["source","archive","envelope","key","repo","ref","builder"],
 "comparar-sbom":["before","after","oldFile","newFile"],
 "integridad-sri":["source","archive","url","type","expected"],
 "auditar-csp":["headers","page","resource","type"]
};
export function mount(tools){
  const id=document.documentElement.dataset.tool,tool=tools[id],host=document.querySelector("#tool");
  if(!tool){host.textContent="No se encontró la herramienta.";return;}
  if(!globalThis.crypto?.subtle){
    host.textContent="Este editor necesita HTTPS o localhost para usar la criptografía del navegador.";
    return;
  }
  const form=element("form","","panel"),fields=element("div","","fields"),more=element("details","","advanced");
  const advanced=element("div","","fields");
  const panel=element("section","","panel"),output=element("div"),status=element("p","","status");
  const progress=element("progress");progress.hidden=true;progress.setAttribute("aria-label","Progreso");
  status.setAttribute("role","status");status.id="status";
  panel.append(element("h2","Resultado"),output);
  const defs=tool.fields,inputs={},files={};
  let revision=0;
  let controller=null;
  const submit=action(tool.action,execute,true);
  const cancel=action("Cancelar",()=>{
    if(!controller)return;
    controller.abort();controller=null;revision++;submit.disabled=false;cancel.hidden=true;progress.hidden=true;status.textContent="Operación cancelada.";
  });
  cancel.hidden=true;
  const resetOutput=()=>{
    controller?.abort();controller=null;revision++;submit.disabled=false;cancel.hidden=true;progress.hidden=true;
    output.replaceChildren(element("p","Procesa la entrada para ver el resultado.","note"));status.textContent="";
  };
  for(const [key,def] of Object.entries(defs)){
    const row=element("div","",def.type==="area"?"field wide":"field");
    const label=element("label",def.label);label.htmlFor="field-"+key;
    const input=element(def.type==="area"?"textarea":def.type==="select"?"select":"input");
    input.id=label.htmlFor;input.autocomplete="off";input.spellcheck=false;
    if(def.type==="area"){input.rows=5;input.placeholder="Pega o escribe aquí";}
    else if(def.type==="select"){
      for(const value of def.choices){const option=element("option",value);option.value=value;option.defaultSelected=value===def.sample;input.append(option);}
    }else{
      input.type=def.type||"text";
      if(def.type==="number"){input.min=String(def.min);input.max=String(def.max);input.step="1";input.defaultValue=def.sample;}
      if(def.accept)input.accept=def.accept;
      if(def.multiple||def.directory)input.multiple=true;
      if(def.directory)input.setAttribute("webkitdirectory","");
    }
    input.addEventListener("input",()=>{delete files[key];resetOutput();});
    inputs[key]=input;
    row.append(label,input);
    if(simpleFields[id].includes(key))fields.append(row);else advanced.append(row);
  }
  function values(){
    return Object.fromEntries(Object.entries(inputs).map(([key,node])=>{
      const def=defs[key];
      if(def.type!=="file")return [key,node.value];
      const picked=files[key]||[...node.files];
      if(picked.length>3000)throw Error("El máximo por operación es de 3000 archivos.");
      const max=largeFileIds.has(id)?Number.MAX_SAFE_INTEGER:def.multiple?12_000_000:64_000_000;
      if(picked.some(f=>f.size>max))throw Error("El archivo supera el límite de esta operación.");
      if(picked.reduce((n,f)=>n+f.size,0)>48_000_000&&def.multiple&&!largeFileIds.has(id))throw Error("El total de archivos supera los 48 MB.");
      return [key,def.multiple||def.directory?picked:picked[0]||null];
    }));
  }
  const reset=()=>{
    form.reset();for(const name of Object.keys(files))delete files[name];resetOutput();
  };
  async function example(){
    reset();
    const update=revision;
    const defaults=Object.fromEntries(Object.entries(defs).map(([key,def])=>[key,def.sample]));
    submit.disabled=true;
    status.textContent="Preparando ejemplo…";
    try{
      const data={...defaults,...await tool.sample?.()};
      if(update!==revision)return;
      for(const [key,value] of Object.entries(data))if(inputs[key]){
        if(defs[key].type==="file"&&Array.isArray(value))files[key]=value;
        else put(inputs[key],value);
      }
      submit.disabled=false;await execute();
    }catch(error){if(update===revision){submit.disabled=false;status.textContent="No se pudo cargar el ejemplo: "+error.message;}}
  }
  async function execute(){
    if(submit.disabled||!form.reportValidity())return;
    const id=++revision;
    const abort=new AbortController();
    controller=abort;
    submit.disabled=true;cancel.hidden=false;
    status.textContent="Procesando…";output.replaceChildren();
    const ctx={signal:abort.signal,check(){abort.signal.throwIfAborted();},progress(value,total){if(abort.signal.aborted)return;progress.hidden=false;progress.max=total||1;progress.value=value;}};
    try{
      const input=values();
      if(Object.values(input).some(value=>typeof value==="string"&&value.length>8_000_000))throw Error("El texto supera el límite de este editor.");
      await new Promise(resolve=>setTimeout(resolve,0));
      ctx.check();
      const data=await tool.run(input,ctx);
      if(id!==revision)return;
      for(const [key,value] of Object.entries(data.fill||{}))if(inputs[key])put(inputs[key],value);
      feedback(output,data,status);status.textContent="Resultado listo.";
    }catch(error){if(id===revision){status.textContent="Revisa la entrada: "+(error.message||String(error));output.append(element("p","Revisa el mensaje de diagnóstico en el formulario.","note"));}}
    finally{if(id===revision){controller=null;submit.disabled=false;cancel.hidden=true;progress.hidden=true;}}
  }
  form.addEventListener("submit",event=>event.preventDefault());
  form.addEventListener("keydown",event=>{
    if(event.key==="Enter"&&event.target.matches("input:not([type=file])")){
      event.preventDefault();execute();
    }
  });
  if(advanced.childElementCount)more.append(element("summary","Opciones avanzadas"),advanced);else more.hidden=true;
  const actions=element("div","","actions");
  actions.append(submit,action("Cargar ejemplo",example),action("Limpiar",reset),cancel);
  form.append(element("h2","Entrada"),fields,more,actions,status,progress);
  output.append(element("p","Carga el ejemplo o introduce los datos para empezar.","note"));
  host.replaceChildren(form,panel);
  window.addEventListener("pagehide",()=>controller?.abort(),{once:true});
}

