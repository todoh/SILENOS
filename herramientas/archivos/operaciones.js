"use strict";

const aZipMode=aSelect("method","Método ZIP",["Comprimir si reduce el tamaño","Guardar sin compresión"]);
const aZipNameField=aText("output","Nombre del ZIP","archivos.zip");
const aZIPName=s=>aLeaf(aFixPath(s.trim()||"archivos")).replace(/\.zip$/i,"")+".zip";
function aListFiles(items){
 const changed=items.some(x=>x.original&&x.original!==x.path);
 return {headers:[...(changed?["Ruta original"]:[]),"Ruta de salida","Tamaño","Última modificación"],
  rows:items.map(x=>[...(changed?[x.original||x.path]:[]),x.path,aSize(x.file.size),aDate(x.file.lastModified)])};
}
const aBaseTool=(fields,run,example)=>({fields,run,example:example||(()=>({files:aDemo()}))});
function aRenameItems(v,change){
 const items=aRequire(v.files),renamed=items.map((x,i)=>{
  const name=aLeaf(x.path),newName=change(name,x,i);
  if(!newName||/[\\/]/.test(newName))throw Error("Introduce un nombre de archivo sin barras.");
  return {...x,path:x.path.slice(0,x.path.length-name.length)+aLeaf(aFixPath(newName)),original:x.path};
 });
 return aDedupePaths(renamed);
}
async function aZipResult(v,items,progress,name){
 const selected=aSelection(v,items);
 if(!selected.length)throw Error("Selecciona al menos un archivo.");
 const level=v.level?Number.parseInt(v.level,10):undefined;
 const blob=await aZip(selected,{method:v.method,level,progress});
 return aOutput(aZIPName(name||v.output),blob,"application/zip");
}
AR["crear-zip"]=aBaseTool([aInput(),aZipMode,aSelect("level","Nivel si se aplica compresión",["1 · Rápido","6 · Equilibrado","9 · Máximo"],"6 · Equilibrado"),aZipNameField],async(v,p)=>{
 const list=aDedupePaths(aRequire(v.files)),total=aTotal(list),table=aListFiles(list);
 aLimit(total);
 if(!v.build)return {...aTable(list.length+" archivos · "+aSize(total)+" originales.",table.headers,table.rows),build:"Crear ZIP",select:true};
 const file=await aZipResult(v,list,p);
 return {...aTable("ZIP de "+aSize(file.data.size)+" a partir de "+aSize(aTotal(aSelection(v,list)))+".",table.headers,table.rows),files:[file],build:"Crear ZIP",select:true};
});
const aArchiveExample=async(tar=false)=>{
 const blob=tar?await aTar(aDemo(),true):await aZip(aDemo());
 return {files:[aExample(tar?"ejemplo.tar.gz":"ejemplo.zip",blob)]};
};
function aZipRows(list){
 return list.map(e=>[e.name,aSize(e.size),aSize(e.compressed),e.method===0?"Almacenado":e.method===8?"Deflate":String(e.method),e.crc.toString(16).padStart(8,"0"),e.issue||(e.dir?"Carpeta":"Disponible")]);
}
const aZipHeaders=["Ruta","Original","Comprimido","Método","CRC-32","Estado"];
AR["inspeccionar-contenido-zip"]=aBaseTool([aSingle("Abrir archivo ZIP",".zip,application/zip")],async(v)=>{
 const file=aRequire(v.files,1,1)[0].file,list=await aInspectZIP(file),rows=aZipRows(list);
 return aTable(list.length+" entradas · "+aSize(file.size)+" de ZIP. Lectura del directorio central.",aZipHeaders,rows,{files:[aCSV("inventario-zip.csv",[aZipHeaders,...rows])]});
},()=>aArchiveExample());
function aExtractor(tar){
 return aBaseTool([aSingle(tar?"Abrir TAR o TAR.GZ":"Abrir ZIP",tar?".tar,.tgz,.gz":".zip,application/zip")],async(v,p)=>{
  const file=aRequire(v.files,1,1)[0].file;
  const pack=tar?await aTarEntries(file,p):{entries:await aInspectZIP(file),blob:file};
  const {entries,blob}=pack,available=entries.filter(x=>!x.dir&&!x.issue);
  const headers=["Ruta","Tamaño","Estado"],rows=entries.map(e=>[e.name,aSize(e.size),e.issue||(e.dir?"Carpeta":"Disponible")]);
  const indexes=entries.flatMap((e,i)=>e.dir||e.issue?[]:[i]),notes=entries.length-available.length?[entries.length-available.length+" entradas son carpetas o no se pueden extraer."]:[];
  const basis=aTable(available.length+" archivos extraíbles · "+aSize(available.reduce((n,x)=>n+x.size,0))+" en total.",headers,rows,{notes,build:available.length?"Extraer selección":"",select:indexes});
  if(!v.build)return basis;
  const chosen=aSelection(v,entries).filter(x=>!x.dir&&!x.issue);if(!chosen.length)throw Error("No hay archivos seleccionados.");
  aLimit(chosen.reduce((n,x)=>n+x.size,0));
  const extracted=[];
  for(const [i,e] of chosen.entries()){
   extracted.push(tar?{path:e.path,file:blob.slice(e.offset,e.offset+e.size)}:await aUnzip(blob,e));p((i+1)/chosen.length,"Extrayendo archivos…");
  }
  const files=extracted.length===1?[aOutput(aLeaf(extracted[0].path),extracted[0].file)]:
   [aOutput("archivos-extraidos.zip",await aZip(extracted,{method:"Guardar sin compresión",progress:p}),"application/zip")];
  return {...basis,summary:extracted.length+" archivos extraídos.",files};
 },()=>aArchiveExample(tar));
}
AR["extraer-zip"]=aExtractor(false);
AR["extraer-tar"]=aExtractor(true);
AR["crear-tar"]=aBaseTool([aInput(),aSelect("format","Formato",["TAR.GZ","TAR"]),aText("output","Nombre del paquete","archivos")],async(v,p)=>{
 const list=aDedupePaths(aRequire(v.files)),table=aListFiles(list),basis=aTable(list.length+" archivos · "+aSize(aTotal(list))+".",table.headers,table.rows,{build:"Crear "+v.format,select:true});
 if(!v.build)return basis;
 const selected=aSelection(v,list);const gzip=v.format==="TAR.GZ",blob=await aTar(selected,gzip,p);
 const name=aLeaf(aFixPath(v.output||"archivos")).replace(/\.(?:tar\.gz|tgz|tar)$/i,"")+(gzip?".tar.gz":".tar");
 return {...basis,summary:v.format+" creado · "+aSize(blob.size)+".",files:[aOutput(name,blob,gzip?"application/gzip":"application/x-tar")]};
});
AR["comprimir-gzip"]=aBaseTool([aInput("files","Añadir archivos",{folder:false})],async(v,p)=>{
 const list=aRequire(v.files);aLimit(aTotal(list));const rows=[],files=[];
 for(const [i,x] of list.entries()){
  const blob=await aTransform(x.file,"gzip",false,A_LIMIT+65536),name=aLeaf(aFixPath(x.path))+".gz";
  rows.push([x.path,aSize(x.file.size),aSize(blob.size)]);files.push(aOutput(name,blob,"application/gzip"));
  p((i+1)/list.length,"Comprimiendo Gzip…");
 }
 return aTable(files.length+" archivos comprimidos.",["Archivo","Antes","Después"],rows,{files});
});
AR["descomprimir-gzip"]=aBaseTool([aSingle("Abrir Gzip",".gz,.tgz,application/gzip"),aText("output","Nombre de salida (opcional)")],async(v)=>{
 const {file}=aRequire(v.files,1,1)[0],sig=await aBytes(file.slice(0,2));
 if(sig[0]!==31||sig[1]!==139)throw Error("El archivo no tiene la firma Gzip.");
 const blob=await aTransform(file,"gzip",true),name=aLeaf(aFixPath(v.output.trim()||file.name.replace(/\.tgz$/i,".tar").replace(/\.gz$/i,"")||"archivo"));
 const tar=(await blob.slice(257,262).text())==="ustar"||name.endsWith(".tar");
 return aTable("Archivo recuperado: "+aSize(blob.size)+".",["Nombre","Peso comprimido","Peso original"],[[name,aSize(file.size),aSize(blob.size)]],{notes:tar?["El resultado es un TAR. Puedes abrirlo con el extractor TAR."]:[],files:[aOutput(name,blob,tar?"application/x-tar":undefined)]});
},async()=>({files:[aExample("ejemplo.txt.gz",await aTransform(new Blob(["Línea de prueba\n"]),"gzip"))]}));
function aRenameResult(v,items,p,name){
 const rows=items.map(x=>[x.original,x.path,aSize(x.file.size)]),basis=aTable(items.length+" rutas propuestas.",["Ruta original","Ruta de salida","Tamaño"],rows,{build:"Descargar lote ZIP",select:true});
 return v.build?aZipResult(v,items,p,name).then(file=>({...basis,files:[file],summary:"Lote preparado · "+aSize(file.data.size)+"."})):basis;
}
AR["renombrar-archivos-en-lote"]=aBaseTool([aInput(),aText("find","Buscar texto literal","informe"),aText("replace","Reemplazar por","resumen"),aText("prefix","Prefijo"),aText("suffix","Sufijo"),
 aSelect("case","Mayúsculas y minúsculas",["Conservar","Minúsculas","Mayúsculas"]),aCheck("extension","Conservar extensión",true),aZipMode],(v,p)=>{
 const items=aRenameItems(v,name=>{
  const ext=v.extension?aExt(name):"",target=ext?name.slice(0,-ext.length-1):name;
  let s=v.find?target.replaceAll(v.find,v.replace):target;
  if(v.case==="Minúsculas")s=s.toLocaleLowerCase("es");else if(v.case==="Mayúsculas")s=s.toLocaleUpperCase("es");
  return v.prefix+s+v.suffix+(ext?"."+ext:"");
 });
 return aRenameResult(v,items,p,"renombrados");
});
const aOrder=new Intl.Collator("es",{numeric:true,sensitivity:"base"});
AR["numerar-archivos-en-lote"]=aBaseTool([aInput(),aSelect("order","Orden",["Nombre ascendente","Nombre descendente","Como se añadieron","Fecha de modificación"]),aText("prefix","Prefijo","archivo-"),
 aText("start","Número inicial","1"),aText("step","Incremento","1"),aText("digits","Cantidad mínima de cifras","3"),aZipMode],(v,p)=>{
 const order=v.files.slice(),start=aInt(v.start,0,99999999,"Inicio"),step=aInt(v.step,1,999999,"Incremento"),digits=aInt(v.digits,1,12,"Cifras");
 if(v.order.startsWith("Nombre"))order.sort((a,b)=>aOrder.compare(a.path,b.path)*(v.order.endsWith("descendente")?-1:1));
 if(v.order.startsWith("Fecha"))order.sort((a,b)=>a.file.lastModified-b.file.lastModified||aOrder.compare(a.path,b.path));
 const items=aRenameItems({...v,files:order},(name,_,i)=>{const e=aExt(name);return v.prefix+String(start+i*step).padStart(digits,"0")+(e?"."+e:"");});
 return aRenameResult(v,items,p,"numerados");
});
AR["organizar-archivos-por-extension"]=aBaseTool([aInput(),aArea("rules","Reglas: extensión = carpeta, una por línea","txt = Textos\nsvg = Imágenes"),aText("none","Carpeta para archivos sin extensión","Sin extensión"),aZipMode],(v,p)=>{
 const rules=new Map();
 for(const rule of v.rules.split(/\r?\n/).filter(s=>s.trim())){
  const [ext,...rest]=rule.split("="),folder=rest.join("=").trim();
  if(!ext.trim()||!folder)throw Error("Escribe una regla con el formato extensión = carpeta.");
  rules.set(ext.trim().toLowerCase().replace(/^\./,""),aSafePath(folder));
 }
 const items=aDedupePaths(aRequire(v.files).map(x=>{
  const name=aLeaf(x.path),ext=aExt(name).toLowerCase(),directory=rules.get(ext)||(ext||v.none||"Sin extensión");
  return {...x,original:x.path,path:aSafePath(directory)+"/"+aLeaf(aFixPath(name))};
 }));
 return aRenameResult(v,items,p,"organizados");
});
async function aEqual(a,b){
 if(a.size!==b.size)return false;
 for(let i=0;i<a.size;i+=1048576){
  const [x,y]=await Promise.all([aBytes(a.slice(i,i+1048576)),aBytes(b.slice(i,i+1048576))]);
  for(let j=0;j<x.length;j++)if(x[j]!==y[j])return false;
 }
 return true;
}
AR["buscar-archivos-duplicados"]=aBaseTool([aInput(),aSelect("keep","Conservar por defecto",["Primera copia","Más reciente","Nombre más corto"]),aZipMode],async(v,p)=>{
 const list=aRequire(v.files),sizes=new Map();aLimit(aTotal(list)); 
 for(const [i,x] of list.entries()){const s=x.file.size;if(!sizes.has(s))sizes.set(s,[]);sizes.get(s).push(i);}
 const groups=new Map();
 for(const bucket of sizes.values())if(bucket.length>1){
  const hash=new Map();
  for(const i of bucket){
   const id=await aHash(list[i].file);if(!hash.has(id))hash.set(id,[]);
   const candidates=hash.get(id);let match;
   for(const g of candidates)if(await aEqual(list[g[0]].file,list[i].file)){match=g;break;}
   if(match)match.push(i);else candidates.push([i]);
   p((i+1)/list.length,"Comparando contenidos…");
  }
  for(const all of hash.values())for(const g of all)if(g.length>1)groups.set(groups.size+1,g);
 }
 const labels=new Map(),keep=new Set(list.map((_,i)=>i));
 for(const [group,ids] of groups){
  const sorted=ids.slice();
  if(v.keep==="Más reciente")sorted.sort((a,b)=>list[b].file.lastModified-list[a].file.lastModified);
  if(v.keep==="Nombre más corto")sorted.sort((a,b)=>list[a].path.length-list[b].path.length);
  for(const id of sorted){labels.set(id,group);if(id!==sorted[0])keep.delete(id);}
 }
 const rows=list.map((x,i)=>[x.path,aSize(x.file.size),labels.get(i)||"—",keep.has(i)?"Conservar":"Copia idéntica"]);
 const headers=["Ruta","Tamaño","Grupo","Sugerencia"],basis=aTable(groups.size+" grupos duplicados · "+(list.length-keep.size)+" copias adicionales.",headers,rows,{select:true,defaultIndexes:[...keep],build:"Descargar selección depurada",files:[aCSV("informe-duplicados.csv",[headers,...rows])]});
 if(v.build){const indexes=v.indexes??[...keep];const file=await aZipResult({...v,indexes},list,p,"sin-duplicados");basis.files.unshift(file);}
 return basis;
},()=>({files:[...aDemo(),aExample("copia.txt","Uno\nDos\n","copias/copia.txt")]}));
AR["comparar-archivos-binarios"]=aBaseTool([aSingle("Primer archivo","","first"),aSingle("Segundo archivo","","second")],async(v,p)=>{
 const a=aRequire(v.first,1,1)[0].file,b=aRequire(v.second,1,1)[0].file,max=Math.max(a.size,b.size);
 aLimit(max);
 let count=0,start=-1,first=-1,ranges=0;const rows=[];
 function close(end){if(start<0)return;ranges++;if(rows.length<10000)rows.push([start,"0x"+start.toString(16).toUpperCase(),end-1,end-start]);start=-1;}
 for(let offset=0;offset<max;offset+=1048576){
  const [x,y]=await Promise.all([aBytes(a.slice(offset,offset+1048576)),aBytes(b.slice(offset,offset+1048576))]);
  for(let j=0;j<Math.max(x.length,y.length);j++){
   if(x[j]!==y[j]){if(first<0)first=offset+j;if(start<0)start=offset+j;count++;}
   else if(start>=0)close(offset+j);
  }
  p((offset+1048576)/max,"Comparando bytes…");
 }
 close(max);
 const headers=["Inicio decimal","Inicio hexadecimal","Fin inclusivo","Bytes"];
 return aTable(first<0?"Los archivos son idénticos.":count+" bytes distintos · primer cambio en "+first+" (0x"+first.toString(16).toUpperCase()+") · "+ranges+" tramos.",headers,rows,{notes:["Los desplazamientos comienzan en cero. La comparación permanece alineada por posición.",...(ranges>10000?["Se muestran los primeros 10 000 tramos."]:[])],files:[aCSV("diferencias-binarias.csv",[headers,...rows])]});
},()=>({first:[aExample("original.txt","SILENOS")],second:[aExample("cambio.txt","SILENAS!")]}));
AR["dividir-archivo-por-tamano"]=aBaseTool([aSingle("Archivo que quieres dividir"),aText("size","Tamaño de cada parte","16"),aSelect("unit","Unidad",["B","KiB","MiB"])],async(v,p)=>{
 const file=aRequire(v.files,1,1)[0].file,size=aParseSize(v.size,v.unit),count=Math.max(1,Math.ceil(file.size/size));aLimit(file.size);
 if(count>A_COUNT-1)throw Error("Usa un tamaño que produzca menos de "+A_COUNT+" partes.");
 const name=aLeaf(aFixPath(file.name)),files=[],parts=[];
 for(let i=0;i<count;i++){
  const partName=name+".parte-"+String(i+1).padStart(Math.max(3,String(count).length),"0"),data=file.slice(i*size,(i+1)*size);
  files.push(aOutput(partName,data));parts.push({name:partName,size:data.size,sha256:await aHash(data)});
  p((i+1)/(count+1),"Verificando partes…");
 }
 const manifest={version:1,name,size:file.size,parts,sha256:await aHash(file)},meta=aJson(name+".manifiesto.json",manifest);
 const outputs=files.map(x=>({path:x.name,file:x.data}));outputs.push({path:meta.name,file:new Blob([meta.data])});
 const archive=await aZip(outputs,{method:"Guardar sin compresión",progress:p});
 return aTable(count+" partes listas · "+aSize(file.size)+".",["Parte","Tamaño","SHA-256"],parts.map(x=>[x.name,aSize(x.size),x.sha256]),{files:[aOutput(name+".partes.zip",archive,"application/zip"),meta,...(count<=20?files:[])]});
},()=>({files:[aDemo()[0]]}));
function aReadManifest(source){
 const data=JSON.parse(source);
 if(data?.version!==1||!Array.isArray(data.parts)||!data.parts.length||data.parts.length>=A_COUNT||typeof data.name!=="string"||!Number.isSafeInteger(data.size)||data.size<0)
  throw Error("El manifiesto no tiene el formato generado por el divisor.");
 const names=new Set();
 for(const x of data.parts){
  if(!x||typeof x.name!=="string"||x.name!==aLeaf(x.name)||names.has(x.name)||!Number.isSafeInteger(x.size)||x.size<0||!/^[0-9a-f]{64}$/i.test(x.sha256))throw Error("El manifiesto contiene una parte no válida o repetida.");
  names.add(x.name);
 }
 if(!/^[0-9a-f]{64}$/i.test(data.sha256)||data.parts.reduce((n,x)=>n+x.size,0)!==data.size)throw Error("El tamaño o la huella global del manifiesto no es válido.");
 aLimit(data.size);return data;
}
AR["unir-partes-de-archivo"]=aBaseTool([aInput("files","Añadir fragmentos",{folder:false}),aSingle("Manifiesto JSON opcional",".json,application/json","manifest"),
 aArea("order","Orden manual: un nombre por línea (opcional)"),aText("name","Nombre para la salida sin manifiesto","archivo-reconstruido.bin")],async(v,p)=>{
 const list=aRequire(v.files),names=new Map(),rows=[];aLimit(aTotal(list));
 for(const {file} of list){if(names.has(file.name))throw Error("Hay un fragmento repetido: "+file.name+".");names.set(file.name,file);}
 const manifest=v.manifest?.[0]?.file;
 if(manifest)aLimit(manifest.size,12000000);
 const meta=manifest?aReadManifest(await manifest.text()):null;
 const order=meta?meta.parts.map(x=>x.name):v.order.trim()?v.order.split(/\r?\n/).map(s=>s.trim()).filter(Boolean):[...names.keys()].sort(aOrder.compare);
 if(order.length!==list.length||new Set(order).size!==order.length||order.some(name=>!names.has(name))){
  const missed=order.filter(name=>!names.has(name));
  throw Error(missed.length?"Faltan partes: "+missed.slice(0,15).join(", ")+".":"Hay partes extra o repetidas en el orden.");
 }
 for(const [i,name] of order.entries()){
  const file=names.get(name),part=meta?.parts[i];
  if(part&&(file.size!==part.size||await aHash(file)!==part.sha256.toLowerCase()))throw Error("No coincide la verificación de "+name+".");
  rows.push([i+1,name,aSize(file.size),part?"Correcta":"Sin referencia"]);p((i+1)/order.length,"Uniendo partes…");
 }
 const blob=new Blob(order.map(name=>names.get(name)));
 if(meta&&(blob.size!==meta.size||await aHash(blob)!==meta.sha256.toLowerCase()))throw Error("La verificación del archivo completo no coincide.");
 return aTable(aSize(blob.size)+" reconstruidos"+(meta?" y verificados.":". Sin manifiesto para validar la integridad."),["Orden","Parte","Tamaño","Verificación"],rows,{files:[aOutput(aLeaf(aFixPath(meta?.name||v.name||"archivo.bin")),blob)]});
},async()=>{
 const contents=[aExample("parte-001","SIL"),aExample("parte-002","ENOS")],blob=new Blob(contents.map(x=>x.file));
 const parts=await Promise.all(contents.map(async ({file})=>({name:file.name,size:file.size,sha256:await aHash(file)})));
 const manifest={version:1,name:"archivo-reconstruido.txt",size:blob.size,parts,sha256:await aHash(blob)};
 return {files:contents.reverse(),manifest:[aExample("manifiesto.json",JSON.stringify(manifest))]};
});
async function aSignature(file){
 const bytes=await aBytes(file.slice(0,8192)),ascii=(from,n)=>aDecoder.decode(bytes.subarray(from,from+n)),has=(...items)=>items.every((n,i)=>n===bytes[i]);
 let label="Sin firma reconocida";
 if(has(137,80,78,71,13,10,26,10))label="PNG";
 else if(has(255,216,255))label="JPEG";
 else if(["GIF87a","GIF89a"].includes(ascii(0,6)))label="GIF";
 else if(ascii(0,5)==="%PDF-")label="PDF";
 else if(has(80,75,3,4)||has(80,75,5,6)){
  label="ZIP o formato basado en ZIP";
  try{
   const list=await aInspectZIP(file),names=new Set(list.map(x=>x.name));
   if(names.has("xl/workbook.xml"))label="Excel XLSX (ZIP)";
   else if(names.has("word/document.xml"))label="Word DOCX (ZIP)";
   else if(names.has("ppt/presentation.xml"))label="PowerPoint PPTX (ZIP)";
   else if(names.has("META-INF/container.xml"))label="EPUB u otro contenedor con META-INF";
  }catch{/* El encabezado identifica el contenedor aunque esté incompleto. */}
 }else if(has(31,139,8))label="Gzip";
 else if(ascii(257,5)==="ustar")label="TAR (USTAR)";
 else if(has(55,122,188,175,39,28))label="7-Zip";
 else if(ascii(0,6)==="Rar!\x1a\x07")label="RAR";
 else if(ascii(0,4)==="RIFF"){const suffix=ascii(8,4);label=suffix==="WEBP"?"WebP":suffix==="WAVE"?"WAV":suffix==="AVI "?"AVI":"RIFF";}
 else if(ascii(4,4)==="ftyp")label="MP4, HEIF u otro contenedor ISO BMFF";
 else if(ascii(0,4)==="OggS")label="Ogg";
 else if(ascii(0,4)==="fLaC")label="FLAC";
 else if(ascii(0,3)==="ID3")label="Audio con etiqueta ID3 (habitualmente MP3)";
 else if(has(26,69,223,163))label="Contenedor EBML (Matroska o WebM)";
 else if(ascii(0,2)==="BM")label="BMP";
 else if(has(73,73,42,0)||has(77,77,0,42))label="TIFF";
 else if(has(127,69,76,70))label="ELF";
 else if(ascii(0,2)==="MZ")label="Ejecutable DOS o Windows";
 else if(ascii(0,16)==="SQLite format 3\0")label="SQLite";
 else if(has(0,97,115,109))label="WebAssembly";
 return {label,first:aHex(bytes.slice(0,16))};
}
AR["identificar-formato-archivo"]=aBaseTool([aInput("files","Añadir archivos",{folder:false})],async(v,p)=>{
 const list=aRequire(v.files),rows=[];
 for(const [i,x] of list.entries()){const r=await aSignature(x.file);rows.push([x.path,aExt(x.file.name)||"—",r.label,r.first]);p((i+1)/list.length,"Leyendo firmas…");}
 const headers=["Archivo","Extensión","Firma probable","Primeros bytes"];
 return aTable(rows.length+" archivos inspeccionados.",headers,rows,{notes:["La firma identifica un formato probable. La comprobación no valida todo el archivo."],files:[aCSV("firmas.csv",[headers,...rows])]});
},()=>({files:[aExample("archivo.txt","%PDF-1.7\n")]}));
const aUnits={B:1n,kB:1000n,MB:1000000n,GB:1000000000n,TB:1000000000000n,KiB:1024n,MiB:1048576n,GiB:1073741824n,TiB:1099511627776n};
function aRatio(n,d){
 let a=n,b=d;while(b)[a,b]=[b,a%b];const g=a||1n;
 const whole=n/d;let r=n%d,part="";
 for(let j=0;j<12&&r;j++){r*=10n;part+=r/d;r%=d;}
 return {decimal:String(whole)+(part?","+part:"")+(r?"…":""),exact:d/g===1n?String(n/g):(n/g)+"/"+(d/g)};
}
AR["convertir-mb-mib-gb-gib"]=aBaseTool([aText("value","Cantidad","1"),aSelect("from","Unidad de origen",Object.keys(aUnits),"MiB"),aSelect("to","Unidad de destino",Object.keys(aUnits),"MB")],v=>{
 const m=v.value.trim().match(/^(\d{1,100})(?:[.,](\d{1,40}))?$/);
 if(!m)throw Error("Escribe una cantidad positiva o cero, con coma o punto decimal.");
 const dec=m[2]||"",n=BigInt(m[1]+dec)*aUnits[v.from],d=10n**BigInt(dec.length),result=aRatio(n,d*aUnits[v.to]);
 const headers=["Unidad","Valor decimal","Valor exacto"],rows=Object.entries(aUnits).map(([unit,factor])=>{const r=aRatio(n,d*factor);return [unit,r.decimal,r.exact];});
 return aTable(v.value+" "+v.from+" = "+result.decimal+" "+v.to+".",headers,rows,{notes:["kB, MB y GB usan potencias de 1000. KiB, MiB y GiB usan potencias de 1024."],files:[aCSV("equivalencias.csv",[headers,...rows])]});
},()=>({}));
async function aInventory(list,hash,p){
 aRequire(list);if(hash)aLimit(aTotal(list));const out=[],seen=new Set();
 for(const [i,{path,file}] of list.entries()){
  const key=aSafePath(path);if(seen.has(key))throw Error("La ruta se repite: "+key+".");seen.add(key);
  out.push({path:key,size:file.size,modified:file.lastModified||0,...(hash?{sha256:await aHash(file)}:{})});p((i+1)/list.length,"Preparando inventario…");
 }
 return out.sort((a,b)=>aOrder.compare(a.path,b.path));
}
AR["inventario-de-carpeta"]=aBaseTool([aInput(),aCheck("hash","Calcular SHA-256 de cada archivo")],async(v,p)=>{
 const list=await aInventory(v.files,v.hash,p),headers=["Ruta","Bytes","Última modificación","SHA-256"],rows=list.map(x=>[x.path,x.size,aDate(x.modified),x.sha256||""]);
 return aTable(list.length+" archivos · "+aSize(list.reduce((n,x)=>n+x.size,0))+".",headers,rows,{files:[aCSV("inventario.csv",[headers,...rows]),aJson("inventario.json",{version:1,files:list})]});
});
async function aImportedInventory(file){
 aLimit(file.size,12000000);
 const data=JSON.parse(await file.text());
 if(data?.version!==1||!Array.isArray(data.files)||data.files.length>A_COUNT)throw Error("Usa un inventario JSON generado por SILENOS.");
 const seen=new Set();
 return data.files.map(row=>{
  if(typeof row?.path!=="string"||!Number.isSafeInteger(row.size)||row.size<0||!Number.isFinite(row.modified)||row.modified<0||row.modified>8640000000000000||
     (row.sha256!==undefined&&!/^[0-9a-f]{64}$/i.test(row.sha256)))throw Error("El inventario contiene una entrada inválida.");
  const path=aSafePath(row.path);if(seen.has(path))throw Error("El inventario tiene rutas repetidas.");seen.add(path);
  return {path,size:row.size,modified:row.modified,sha256:row.sha256?.toLowerCase()};
 });
}
AR["comparar-carpetas"]=aBaseTool([aInput("first","Añadir archivos de la carpeta anterior"),aSingle("O abrir el inventario anterior",".json","indexA"),
 aInput("second","Añadir archivos de la carpeta nueva"),aSingle("O abrir el inventario nuevo",".json","indexB"),aCheck("hash","Calcular huellas para archivos cargados",true),
 aCheck("dates","Comparar fecha si faltan huellas",true),aCheck("same","Mostrar coincidencias")],async(v,p)=>{
 const [a,b]=await Promise.all([
  v.indexA?.length?aImportedInventory(v.indexA[0].file):aInventory(v.first,v.hash,p),
  v.indexB?.length?aImportedInventory(v.indexB[0].file):aInventory(v.second,v.hash,p)
 ]);
 const left=new Map(a.map(x=>[x.path,x])),right=new Map(b.map(x=>[x.path,x])),counts={Añadido:0,Eliminado:0,Modificado:0,Coincidente:0};
 const rows=[];
 for(const key of [...new Set([...left.keys(),...right.keys()])].sort(aOrder.compare)){
  const x=left.get(key),y=right.get(key);let criterium,state;
  if(!x||!y){state=x?"Eliminado":"Añadido";criterium="Ruta";}
  else{
   const useHash=x.sha256&&y.sha256,match=x.size===y.size&&(useHash?x.sha256===y.sha256:!v.dates||x.modified===y.modified);
   state=match?"Coincidente":"Modificado";criterium=useHash?"Tamaño y SHA-256":v.dates?"Tamaño y fecha":"Tamaño";
  }
  counts[state]++;
  if(state!=="Coincidente"||v.same)rows.push([state,key,x?.size??"",y?.size??"",criterium]);
 }
 const headers=["Estado","Ruta","Bytes antes","Bytes después","Criterio"];
 return aTable(counts.Añadido+" añadidos · "+counts.Eliminado+" eliminados · "+counts.Modificado+" modificados.",headers,rows,{notes:["Sin SHA-256, una coincidencia de metadatos no garantiza que el contenido sea idéntico."],files:[aCSV("comparacion-carpetas.csv",[headers,...rows]),aJson("comparacion-carpetas.json",{summary:counts,changes:rows})]});
},()=>({first:[aExample("A.txt","V1"),aExample("B.txt","Eliminar")],second:[aExample("A.txt","V2"),aExample("C.txt","Añadir")]}));
function aHexPosition(text,max){
 const s=String(text).trim();
 if(!/^(?:\d+|0x[0-9a-f]+)$/i.test(s))throw Error("Usa una posición decimal o hexadecimal, por ejemplo 0x20.");
 const n=Number(s);if(!Number.isSafeInteger(n)||n<0||n>max)throw Error("La posición queda fuera del archivo.");return n;
}
function aNeedle(text){
 const s=text.replace(/\s+/g,"");if(!/^(?:[0-9a-f]{2}){1,256}$/i.test(s))throw Error("Introduce de 1 a 256 bytes hexadecimales completos.");
 return Uint8Array.from(s.match(/../g),x=>parseInt(x,16));
}
async function aSearchBytes(file,needle,p){
 const prefix=new Uint16Array(needle.length),positions=[];let count=0;
 for(let i=1,k=0;i<needle.length;i++){
  while(k&&needle[i]!==needle[k])k=prefix[k-1];
  if(needle[i]===needle[k])k++;prefix[i]=k;
 }
 let found=0;
 for(let start=0;start<file.size;start+=1048576){
  const bytes=await aBytes(file.slice(start,start+1048576));
  for(let i=0;i<bytes.length;i++){
   while(found&&bytes[i]!==needle[found])found=prefix[found-1];
   if(bytes[i]===needle[found])found++;
   if(found===needle.length){count++;if(positions.length<200)positions.push(start+i-found+1);found=prefix[found-1];}
  }
  p((start+1048576)/file.size,"Buscando secuencia…");
 }
 return {count,positions};
}
AR["visor-hexadecimal"]=aBaseTool([aSingle("Abrir archivo"),aText("at","Posición de inicio decimal o hexadecimal","0"),aText("length","Bytes por página o fragmento","256"),
 aText("search","Buscar bytes hexadecimales (opcional)","53 49")],async(v,p)=>{
 const file=aRequire(v.files,1,1)[0].file,at=aHexPosition(v.at,file.size),n=aInt(v.length,1,4096,"Tamaño de página"),blob=file.slice(at,at+n),bytes=await aBytes(blob);
 const lines=[];
 for(let i=0;i<bytes.length;i+=16){
  const line=bytes.subarray(i,i+16),address=(at+i).toString(16).toUpperCase().padStart(8,"0"),hex=Array.from(line,aDigits).join(" ").padEnd(47," ");
  lines.push(address+"  "+hex+"  |"+Array.from(line,b=>b>=32&&b<127?String.fromCharCode(b):".").join("")+"|");
 }
 let found={count:0,positions:[]};
 if(v.search.trim()){aLimit(file.size);found=await aSearchBytes(file,aNeedle(v.search),p);}
 const notes=v.search.trim()?[found.count+" coincidencias en todo el archivo. Se muestran hasta 200."]:[];
 return aTable("Desde "+at+" · "+bytes.length+" de "+file.size+" bytes.",["Posición decimal","Posición hexadecimal"],found.positions.map(x=>[x,"0x"+x.toString(16).toUpperCase()]),{
  notes,preview:lines.join("\n"),page:{key:"at",prev:Math.max(0,at-n),next:Math.min(file.size,at+n),at},jumpKey:"at",
  files:[aOutput("fragmento-"+at+".bin",blob),aOutput("vista-hexadecimal.txt",lines.join("\n"),"text/plain")]
 });
},()=>({files:[aDemo()[0]]}));
AR["detectar-codificacion-archivo"]=aBaseTool([aSingle("Abrir archivo de texto"),aSelect("encoding","Codificación para la vista previa",aEncodings)],async(v)=>{
 const file=aRequire(v.files,1,1)[0].file;const bytes=await aBytes(file,30*1048576);
 const [guess,reason]=aGuess(bytes),result=aDecode(bytes,v.encoding),headers=["Interpretación","Sustituciones en la muestra","Vista previa"];
 const sample=bytes.slice(0,65536),alternatives=[...new Set([guess,result.chosen,"UTF-8","Windows-1252","ISO-8859-1"])];
 const rows=alternatives.map(enc=>{const x=aDecode(sample,enc);return [enc,x.replacement,x.text.slice(0,130)];});
 return aTable("Lectura seleccionada: "+result.chosen+".",headers,rows,{notes:[reason,"Caracteres de sustitución en la lectura: "+result.replacement+"."],preview:result.text.slice(0,12000),files:[aOutput("vista-previa.txt",result.text.slice(0,12000),"text/plain")]});
},()=>({files:[aExample("acentos.txt","Café, niño y pingüino.\n")]}));
function aLineCounts(s){const crlf=(s.match(/\r\n/g)||[]).length;return [crlf,(s.match(/\n/g)||[]).length-crlf,(s.match(/\r/g)||[]).length-crlf];}
const aDest=["UTF-8","UTF-8 con BOM","UTF-16 LE","UTF-16 BE"];
function aTextBatch(lines){
 return aBaseTool([aInput("files","Añadir archivos de texto"),aSelect("source","Codificación de origen",aEncodings),
  ...(lines?[aSelect("mode","Finales de línea",["LF","CRLF"]),aSelect("end","Salto al final del archivo",["Conservar","Añadir","Quitar"])]:[]),
  aSelect("destination","Codificación de salida",aDest)],async(v,p)=>{
  const files=aRequire(v.files);aLimit(aTotal(files),50*1048576);
  const rows=[],outputs=[];let preview="";
  for(const [i,{path,file}] of files.entries()){
   const decoded=aDecode(await aBytes(file,30*1048576),v.source),before=aLineCounts(decoded.text);
   if(decoded.text.includes("\0"))throw Error(file.name+" contiene caracteres nulos. Comprueba la codificación o selecciona un archivo de texto.");
   let text=decoded.text;
   if(lines){
    text=text.replace(/\r\n?|\n/g,"\n");
    if(v.end==="Añadir"&&!text.endsWith("\n"))text+="\n";
    else if(v.end==="Quitar")text=text.replace(/\n+$/,"");
    if(v.mode==="CRLF")text=text.replaceAll("\n","\r\n");
   }
   if(i===0)preview=text.slice(0,12000);
   const data=aEncode(text,v.destination);outputs.push({path,file:data});
   rows.push([path,decoded.chosen,v.destination,decoded.replacement,...(lines?before:[]),aSize(data.size)]);
   p((i+1)/files.length,"Convirtiendo archivos de texto…");
  }
  const headers=["Ruta","Lectura","Salida","Sustituciones",...(lines?["CRLF de origen","LF de origen","CR de origen"]:[]),"Tamaño final"];
  const zip=await aZip(outputs,{progress:p});
  return aTable(rows.length+" archivos convertidos.",headers,rows,{preview,files:[aOutput(lines?"finales-de-linea.zip":"texto-convertido.zip",zip,"application/zip"),
   ...(outputs.length===1?[aOutput(aLeaf(aFixPath(outputs[0].path)),outputs[0].file,"text/plain")]:[])]});
 },()=>({files:[aExample("texto.txt","Café\r\nLínea dos\nLínea tres\r")],...(lines?{}:{destination:"UTF-8 con BOM"})}));
}
AR["convertir-crlf-lf"]=aTextBatch(true);
AR["convertir-archivos-a-utf8"]=aTextBatch(false);
AR["analizar-tamanos-de-archivos"]=aBaseTool([aInput(),aSelect("group","Agrupar por",["Extensión","Carpeta","Archivo"])],v=>{
 const files=aRequire(v.files),total=aTotal(files),sorted=files.slice().sort((a,b)=>b.file.size-a.file.size||aOrder.compare(a.path,b.path)),groups=new Map();
 for(const x of sorted){
  const key=v.group==="Archivo"?x.path:v.group==="Carpeta"?x.path.split("/").slice(0,-1).join("/")||"(raíz)":aExt(aLeaf(x.path)).toLowerCase()||"(sin extensión)";
  const g=groups.get(key)||{n:0,size:0};g.n++;g.size+=x.file.size;groups.set(key,g);
 }
 const headers=[v.group,"Archivos","Bytes","Peso","Proporción (%)"],rows=[...groups].sort((a,b)=>b[1].size-a[1].size).map(([k,g])=>[k,g.n,g.size,aSize(g.size),total?(g.size/total*100).toFixed(2):0]);
 return aTable(aSize(total)+" · El mayor es "+sorted[0].path+" ("+aSize(sorted[0].file.size)+").",headers,rows,{files:[aCSV("tamanos-agrupados.csv",[headers,...rows]),aCSV("tamanos-por-archivo.csv",[["Ruta","Bytes"],...sorted.map(x=>[x.path,x.file.size])])]});
});
function aGlob(pattern,caseSensitive){
 if(pattern.length>200)throw Error("El patrón supera los 200 caracteres.");
 const literal=value=>value.replace(/[|\\{}()[\]^$+?.*]/g,"\\$&");
 const parts=pattern.split(/(\*+|\?)/);
 if(parts.length>45)throw Error("El patrón tiene demasiados comodines.");
 return new RegExp("^"+parts.map(x=>x==="*"?"[^/]*":x==="?"?"[^/]":/^\*{2,}$/.test(x)?".*":literal(x)).join("")+"$",caseSensitive?"u":"iu");
}
function aGlobList(text,strict){
 const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);if(lines.length>40)throw Error("Usa hasta 40 patrones.");
 return lines.map(pattern=>({full:pattern.includes("/"),re:aGlob(pattern,strict)}));
}
AR["filtrar-archivos-por-patron"]=aBaseTool([aInput(),aArea("include","Incluir patrones, uno por línea","*.txt"),aArea("exclude","Excluir patrones, uno por línea"),
 aText("min","Mínimo en bytes (opcional)"),aText("max","Máximo en bytes (opcional)"),aCheck("case","Distinguir mayúsculas"),aZipMode],(v,p)=>{
 const include=aGlobList(v.include,v.case),exclude=aGlobList(v.exclude,v.case),test=(tests,path)=>tests.some(x=>x.re.test(x.full?path:aLeaf(path)));
 const min=v.min.trim()?aInt(v.min,0,Number.MAX_SAFE_INTEGER,"Mínimo"):0,max=v.max.trim()?aInt(v.max,0,Number.MAX_SAFE_INTEGER,"Máximo"):Infinity;
 if(min>max)throw Error("El mínimo no puede superar el máximo.");
 const items=aDedupePaths(aRequire(v.files).filter(x=>x.file.size>=min&&x.file.size<=max&&(!include.length||test(include,x.path))&&!test(exclude,x.path)));
 const headers=["Ruta","Peso"],rows=items.map(x=>[x.path,aSize(x.file.size)]),basis=aTable(items.length+" coincidencias de "+v.files.length+".",headers,rows,{build:items.length?"Descargar selección ZIP":"",select:true,files:[aCSV("coincidencias.csv",[headers,...rows])]});
 if(v.build)return aZipResult(v,items,p,"seleccion").then(file=>({...basis,files:[file,...basis.files]}));
 return basis;
});
AR["comprobar-nombres-de-archivos"]=aBaseTool([aInput(),aArea("paths","O escribe rutas, una por línea","CON.txt\nDocumentos/Informe.txt\nDocumentos/informe.txt")],v=>{
 const pathList=v.paths.split(/\r?\n/).filter(s=>s.length>0).map(path=>path.replaceAll("\\","/")),inputs=[...v.files.map(x=>x.path),...pathList];
 if(!inputs.length||inputs.length>A_COUNT)throw Error("Introduce entre 1 y "+A_COUNT+" rutas.");
 const counts=new Map();for(const s of inputs){const key=aPortableKey(s);counts.set(key,(counts.get(key)||0)+1);}
 const used=new Set(),rows=inputs.map(path=>{
  const issues=aPortability(path);
  if(counts.get(aPortableKey(path))>1)issues.push("Colisión al ignorar mayúsculas o normalizar el nombre");
  let fixed=aFixPath(path),base=fixed,ext=aExt(aLeaf(fixed));if(ext)base=fixed.slice(0,-ext.length-1);
  for(let i=2;used.has(aPortableKey(fixed));i++)fixed=base+" ("+i+")"+(ext?"."+ext:"");
  used.add(aPortableKey(fixed));
  if(aPortability(fixed).some(x=>x.startsWith("Ruta larga")))issues.push("La propuesta aún puede requerir una ruta más corta");
  return [path,issues.join(" · ")||"Sin incidencias",fixed];
 });
 const headers=["Nombre original","Incidencias","Propuesta"];
 return aTable(rows.filter(r=>r[1]!=="Sin incidencias").length+" rutas requieren revisión.",headers,rows,{files:[aCSV("compatibilidad-nombres.csv",[headers,...rows])]});
},()=>({files:[]}));
