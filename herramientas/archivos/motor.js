"use strict";

const AR=Object.create(null);
const A_LIMIT=200*1024*1024;
const A_COUNT=3000;
const aEncoder=new TextEncoder();
const aDecoder=new TextDecoder();
const aFmt=new Intl.NumberFormat("es-ES",{maximumFractionDigits:2});
const aSize=n=>n<1024?n+" B":n<1048576?aFmt.format(n/1024)+" KiB":aFmt.format(n/1048576)+" MiB";
const aField=(key,label,type,value,options)=>({key,label,type,value,options});
const aText=(k,l,v="")=>aField(k,l,"text",v);
const aArea=(k,l,v="")=>aField(k,l,"textarea",v);
const aSelect=(k,l,o,v=o[0])=>aField(k,l,"select",v,o);
const aCheck=(k,l,v=false)=>aField(k,l,"checkbox",v);
const aInput=(k="files",l="Añadir archivos",options={})=>({...aField(k,l,"files",[]),multiple:true,folder:true,...options});
const aSingle=(label,accept="",k="files")=>aInput(k,label,{multiple:false,folder:false,accept});
const aOutput=(name,data,type="application/octet-stream")=>({name,data,type});
const aJson=(name,o)=>aOutput(name,JSON.stringify(o,null,2),"application/json");
const aCSV=(name,rows)=>aOutput(name,rows.map(r=>r.map(x=>{
 const text=String(x??""),prefix=typeof x==="string"&&/^[\s\uFEFF]*[=+@-]/u.test(text)?"'":"";
 return '"'+prefix+text.replaceAll('"','""')+'"';
}).join(",")).join("\r\n"),"text/csv");
const aTable=(summary,headers,rows,extra={})=>({summary,headers,rows,...extra});
const aExt=name=>name.includes(".")&&!name.startsWith(".")?name.slice(name.lastIndexOf(".")+1):"";
const aLeaf=name=>String(name).split(/[\\/]/).at(-1);
const aStem=name=>name.replace(/\.[^.]+$/,"");
const aError=message=>{throw Error(message);};
const aDigits=n=>n.toString(16).toUpperCase().padStart(2,"0");
const aExample=(name,content,path=name)=>{const file=new File([content],name,{lastModified:1735689600000});return {path,file};};
const aDemo=()=>[aExample("informe.txt","SILENOS\r\nResumen de ejemplo.\r\n","documentos/informe.txt"),aExample("notas.txt","Uno\nDos\n","documentos/notas.txt"),aExample("logo.svg",'<svg xmlns="http://www.w3.org/2000/svg"/>',"imagen/logo.svg")];
function aRequire(list,min=1,max=A_COUNT){
 if(!list||list.length<min||list.length>max)throw Error("Selecciona entre "+min+" y "+max+" archivos.");
 return list;
}
function aTotal(list){return list.reduce((n,x)=>n+x.file.size,0);}
function aLimit(size,limit=A_LIMIT){if(size>limit)throw Error("La operación supera el límite de "+aSize(limit)+".");}
function aInt(value,min,max,label){
 if(!/^\d+$/.test(String(value).trim()))throw Error("Introduce un entero para "+label+".");
 const n=Number(value);if(!Number.isSafeInteger(n)||n<min||n>max)throw Error(label+" debe estar entre "+min+" y "+max+".");return n;
}
function aDate(n){return n?new Date(n).toISOString():"";}
function aSafePath(value){
 const s=String(value).replaceAll("\\","/");
 if(!s||s.startsWith("/")||/^[A-Za-z]:/.test(s)||/[\x00-\x1f\x7f]/.test(s)||s.length>2048)throw Error("Ruta no admitida: "+s.slice(0,120)+".");
 const p=s.split("/").filter(c=>c&&c!==".");
 if(!p.length||p.some(c=>c===".."))throw Error("Ruta no admitida: "+s.slice(0,120)+".");
 return p.join("/");
}
const aPortableKey=name=>name.normalize("NFC").toLowerCase().split("/").map(x=>x.replace(/[ .]+$/g,"")).join("/");
function aPortability(s){
 const issues=[];
 for(const part of s.split("/")){
  if(/[<>:"\\|?*\x00-\x1f]/.test(part))issues.push("Caracteres no permitidos en Windows");
  if(/[. ]$/.test(part))issues.push("Punto o espacio final");
  if(/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(part.trim()))issues.push("Nombre reservado en Windows");
  if(part.length>255||aEncoder.encode(part).length>255)issues.push("Componente de más de 255 caracteres o bytes");
  if(!part||part==="."||part==="..")issues.push("Componente de ruta no válido");
 }
 if(s.length>240)issues.push("Ruta larga para aplicaciones Windows antiguas");
 return [...new Set(issues)];
}
function aFixPath(s){
 return String(s).replaceAll("\\","/").split("/").map(part=>{
  let n=part.replace(/[<>:"\\|?*\x00-\x1f]/g,"_").replace(/[ .]+$/g,"");
  if(!n||n==="."||n==="..")n="_archivo";
  if(/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(n))n="_"+n;
  if(aEncoder.encode(n).length>240){n=Array.from(n).slice(0,60).join("");}
  return n;
 }).join("/");
}
function aDedupePaths(items){
 const used=new Set(),dirs=new Map();
 function unique(parent,name,isFile){
  const ext=isFile?aExt(name):"",stem=ext?name.slice(0,-ext.length-1):name;
  let result=parent+name;
  for(let n=2;used.has(aPortableKey(result));n++)result=parent+stem+" ("+n+")"+(ext?"."+ext:"");
  used.add(aPortableKey(result));return result;
 }
 return items.map(item=>{
  const original=aSafePath(item.path),parts=original.split("/"),fixed=aFixPath(original).split("/");
  let parent="",prefix="";
  for(let i=0;i<parts.length-1;i++){
   prefix+=parts[i]+"/";
   if(!dirs.has(prefix))dirs.set(prefix,unique(parent,fixed[i],false)+"/");
   parent=dirs.get(prefix);
  }
  return {...item,original:item.original||item.path,path:aSafePath(unique(parent,fixed.at(-1),true))};
 });
}
function aExtractionPath(name){
 const path=aSafePath(name);
 if(aPortability(path).some(issue=>!issue.startsWith("Ruta larga")))throw Error("Ruta de extracción no portable.");
 return path;
}
async function aBytes(blob,limit=A_LIMIT){aLimit(blob.size,limit);return new Uint8Array(await blob.arrayBuffer());}
const aHex=bytes=>Array.from(bytes,aDigits).join("");
async function aHash(blob){
 if(!globalThis.crypto?.subtle)throw Error("La verificación SHA-256 requiere HTTPS o localhost.");
 return aHex(new Uint8Array(await crypto.subtle.digest("SHA-256",await aBytes(blob)))).toLowerCase();
}
const aCRC32Table=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);return n;});
function aCRC32(bytes){
 let n=-1;for(const b of bytes)n=(n>>>8)^aCRC32Table[(n^b)&255];return (n^-1)>>>0;
}
async function aTransform(blob,format,decompress=false,max=A_LIMIT){
 const Type=decompress?globalThis.DecompressionStream:globalThis.CompressionStream;
 if(!Type)throw Error("Este navegador no admite "+format+".");
 let stream;
 try{stream=blob.stream().pipeThrough(new Type(format));}catch{throw Error("Este navegador no admite el método "+format+".");}
 const reader=stream.getReader(),chunks=[];let total=0;
 try{
  for(;;){
   const {value,done}=await reader.read();if(done)break;
   total+=value.length;aLimit(total,max);chunks.push(value);
  }
 }catch(e){try{await reader.cancel();}catch{/* Stream already closed. */}throw Error(decompress?"No se pudo descomprimir. El archivo puede estar dañado o superar "+aSize(max)+".":e.message);}
 finally{reader.releaseLock();}
 return new Blob(chunks);
}
function aSelection(v,candidates){
 const indexes=v.indexes;
 if(!Array.isArray(indexes))return candidates;
 const keys=new Set(indexes);return candidates.filter((_,i)=>keys.has(i));
}
function aParseSize(s,unit){
 const n=aInt(s,1,A_LIMIT,"Tamaño"),factor={B:1,KiB:1024,MiB:1048576}[unit];
 const size=n*factor;aLimit(size);return size;
}
const aEncodings=["Automática","UTF-8","UTF-16 LE","UTF-16 BE","Windows-1252","ISO-8859-1","Shift_JIS"];
function aGuess(bytes){
 if(bytes[0]===239&&bytes[1]===187&&bytes[2]===191)return ["UTF-8","BOM UTF-8"];
 if(bytes[0]===255&&bytes[1]===254)return ["UTF-16 LE","BOM UTF-16 LE"];
 if(bytes[0]===254&&bytes[1]===255)return ["UTF-16 BE","BOM UTF-16 BE"];
 const sample=Math.min(bytes.length&~1,4096);
 if(sample>=8){
  let even=0,odd=0;for(let i=0;i<sample;i+=2){even+=Number(bytes[i]===0);odd+=Number(bytes[i+1]===0);}
  if(even>sample*.3&&odd<sample*.05||odd>sample*.3&&even<sample*.05){
   const label=even>odd?"UTF-16 BE":"UTF-16 LE";
   return [label,"Patrón compatible con "+label+" sin BOM. Revisa la vista previa para confirmarlo."];
  }
 }
 try{new TextDecoder("utf-8",{fatal:true}).decode(bytes);return ["UTF-8","UTF-8 válido sin BOM; podría coincidir con otra codificación."];}
 catch{return ["Windows-1252","UTF-8 inválido. Windows-1252 es una alternativa, con detección ambigua."];}
}
function aDecode(bytes,encoding){
 const [guess,reason]=aGuess(bytes);const chosen=encoding==="Automática"?guess:encoding;
 let text;
 if(chosen==="ISO-8859-1"){
  const chunks=[];for(let i=0;i<bytes.length;i+=8192)chunks.push(String.fromCharCode(...bytes.subarray(i,i+8192)));text=chunks.join("");
 }else{
  const labels={"UTF-8":"utf-8","UTF-16 LE":"utf-16le","UTF-16 BE":"utf-16be","Windows-1252":"windows-1252",Shift_JIS:"shift_jis"};
  text=new TextDecoder(labels[chosen]).decode(bytes);
 }
 return {text,chosen,reason,replacement:(text.match(/\uFFFD/g)||[]).length};
}
function aEncode(text,encoding){
 if(encoding==="UTF-8"||encoding==="UTF-8 con BOM")return new Blob([encoding.endsWith("BOM")?"\uFEFF":"",text],{type:"text/plain"});
 const little=encoding==="UTF-16 LE",view=new DataView(new ArrayBuffer((text.length+1)*2));
 view.setUint16(0,0xfeff,little);
 for(let i=0;i<text.length;i++)view.setUint16((i+1)*2,text.charCodeAt(i),little);
 return new Blob([view.buffer],{type:"text/plain"});
}
