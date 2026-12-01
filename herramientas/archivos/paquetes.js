"use strict";

function aZipDate(value){
 const d=new Date(value||Date.now()),y=Math.max(1980,Math.min(2107,d.getFullYear()));
 return [(d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1),((y-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate()];
}
async function aZip(items,{method="Comprimir si reduce el tamaño",level,progress=()=>{}}={}){
 const list=aDedupePaths(aRequire(items));aLimit(aTotal(list)); 
 const body=[],central=[];let offset=0,cs=0;
 for(const [i,{path,file}] of list.entries()){
  const name=aEncoder.encode(path),bytes=await aBytes(file),crc=aCRC32(bytes),[time,date]=aZipDate(file.lastModified);
  let payload=file,type=0;
  if(method!=="Guardar sin compresión"&&file.size>0){
   let compressed;
   if(level){
    if(!globalThis.fflate&&typeof importScripts==="function")importScripts("vendor/fflate-0.8.3.min.js");
    if(!globalThis.fflate)throw Error("No se pudo cargar el compresor ZIP.");
    compressed=new Blob([globalThis.fflate.deflateSync(bytes,{level})]);
   }else compressed=await aTransform(file,"deflate-raw",false,A_LIMIT+65536);
   if(compressed.size<file.size){payload=compressed;type=8;}
  }
  const l=new DataView(new ArrayBuffer(30)),c=new DataView(new ArrayBuffer(46));
  l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint16(8,type,true);l.setUint16(10,time,true);l.setUint16(12,date,true);
  l.setUint32(14,crc,true);l.setUint32(18,payload.size,true);l.setUint32(22,file.size,true);l.setUint16(26,name.length,true);
  c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x800,true);c.setUint16(10,type,true);c.setUint16(12,time,true);c.setUint16(14,date,true);
  c.setUint32(16,crc,true);c.setUint32(20,payload.size,true);c.setUint32(24,file.size,true);c.setUint16(28,name.length,true);c.setUint32(42,offset,true);
  body.push(l.buffer,name,payload);central.push(c.buffer,name);offset+=30+name.length+payload.size;cs+=46+name.length;
  progress((i+1)/list.length,"Preparando ZIP…");
 }
 const end=new DataView(new ArrayBuffer(22));end.setUint32(0,0x06054b50,true);end.setUint16(8,list.length,true);end.setUint16(10,list.length,true);end.setUint32(12,cs,true);end.setUint32(16,offset,true);
 return new Blob([...body,...central,end.buffer],{type:"application/zip"});
}
const aCP437="ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ";
function aZipName(bytes,flags,extra){
 if(flags&2048)return aDecoder.decode(bytes);
 const v=new DataView(extra.buffer,extra.byteOffset,extra.byteLength);
 for(let i=0;i+4<=extra.length;){
  const type=v.getUint16(i,true),len=v.getUint16(i+2,true);i+=4;
  if(i+len>extra.length)break;
  if(type===0x7075&&len>5&&extra[i]===1&&v.getUint32(i+1,true)===aCRC32(bytes))return aDecoder.decode(extra.subarray(i+5,i+len));
  i+=len;
 }
 return Array.from(bytes,b=>b<128?String.fromCharCode(b):aCP437[b-128]).join("");
}
async function aInspectZIP(blob){
 const tailStart=Math.max(0,blob.size-65557),tail=await aBytes(blob.slice(tailStart));
 const end=new DataView(tail.buffer);let p=tail.length-22;
 while(p>=0&&(end.getUint32(p,true)!==0x06054b50||p+22+end.getUint16(p+20,true)!==tail.length))p--;
 if(p<0)throw Error("No se encontró el directorio central del ZIP.");
 if(end.getUint16(p+4,true)||end.getUint16(p+6,true)||end.getUint16(p+8,true)!==end.getUint16(p+10,true))throw Error("Los ZIP repartidos en varios discos no se admiten.");
 const n=end.getUint16(p+10,true),bytes=end.getUint32(p+12,true),at=end.getUint32(p+16,true);
 if(n>A_COUNT||bytes>24000000||at+bytes>tailStart+p)throw Error("El ZIP excede los límites o usa ZIP64.");
 const cd=await aBytes(blob.slice(at,at+bytes)),v=new DataView(cd.buffer),out=[];let i=0;
 for(let k=0;k<n;k++){
  if(i+46>cd.length||v.getUint32(i,true)!==0x02014b50)throw Error("El directorio central está incompleto.");
  const flags=v.getUint16(i+8,true),method=v.getUint16(i+10,true),crc=v.getUint32(i+16,true),size=v.getUint32(i+24,true),compressed=v.getUint32(i+20,true);
  const ln=v.getUint16(i+28,true),lx=v.getUint16(i+30,true),lc=v.getUint16(i+32,true),local=v.getUint32(i+42,true),next=i+46+ln+lx+lc;
  if(next>cd.length||local>=at||size===0xffffffff||compressed===0xffffffff)throw Error("El ZIP contiene una entrada incompleta o ZIP64.");
  const name=aZipName(cd.subarray(i+46,i+46+ln),flags,cd.subarray(i+46+ln,i+46+ln+lx));
  const unix=(v.getUint16(i+4,true)>>8)===3,mode=v.getUint32(i+38,true)>>>16;
  const dir=name.endsWith("/")||(unix&&(mode&0xf000)===0x4000),link=unix&&(mode&0xf000)===0xa000;
  let path,issue="";
  try{path=aExtractionPath(name);}catch{issue="Ruta insegura";}
  if(!issue&&(flags&65))issue="Cifrado";
  if(!issue&&link)issue="Enlace simbólico";
  if(!issue&&method!==0&&method!==8)issue="Método no admitido";
  out.push({name,path,size,compressed,method,flags,crc,local,dir,issue,dataLimit:at});i=next;
 }
 return out;
}
async function aUnzip(blob,entry){
 if(entry.issue||entry.dir)throw Error("La entrada no se puede extraer: "+entry.name+".");
 aLimit(entry.size);
 const head=new DataView(await blob.slice(entry.local,entry.local+30).arrayBuffer());
 if(head.byteLength!==30||head.getUint32(0,true)!==0x04034b50||head.getUint16(8,true)!==entry.method||(head.getUint16(6,true)&65))throw Error("Cabecera ZIP local no válida.");
 const start=entry.local+30+head.getUint16(26,true)+head.getUint16(28,true),end=start+entry.compressed;
 if(end>entry.dataLimit||start>end)throw Error("La entrada ZIP supera su área de datos.");
 const payload=blob.slice(start,end);
 const file=entry.method===0?payload:await aTransform(payload,"deflate-raw",true,entry.size);
 if(file.size!==entry.size||aCRC32(await aBytes(file))!==entry.crc)throw Error("El tamaño o CRC no coincide en "+entry.name+".");
 return {path:entry.path,file};
}
function aTarHeader(name,size,mtime,type="0"){
 const h=new Uint8Array(512),set=(at,width,s)=>{
  const b=aEncoder.encode(s);if(b.length>width)throw Error("Campo TAR demasiado largo.");h.set(b,at);
 };
 const num=(at,width,value)=>set(at,width,value.toString(8).padStart(width-1,"0")+"\0");
 set(0,100,name);num(100,8,420);num(108,8,0);num(116,8,0);num(124,12,size);num(136,12,mtime);
 h.fill(32,148,156);set(156,1,type);set(257,6,"ustar\0");set(263,2,"00");
 set(148,8,h.reduce((n,b)=>n+b,0).toString(8).padStart(6,"0")+"\0 ");return h;
}
function aPax(key,value){
 const tail=" "+key+"="+value+"\n";let n=aEncoder.encode(tail).length+1;
 while(n!==aEncoder.encode(tail).length+String(n).length)n=aEncoder.encode(tail).length+String(n).length;
 return aEncoder.encode(String(n)+tail);
}
async function aTar(items,gzip,progress=()=>{}){
 const list=aDedupePaths(aRequire(items));aLimit(aTotal(list));
 const pieces=[],pad=n=>new Uint8Array((512-n%512)%512);
 for(const [i,{file,path}] of list.entries()){
  const time=Math.max(0,Math.floor((file.lastModified||0)/1000)),needs=aEncoder.encode(path).length>100||/[^\x20-\x7e]/.test(path);
  if(needs){const pax=aPax("path",path);pieces.push(aTarHeader("PaxHeaders/"+i,pax.length,time,"x"),pax,pad(pax.length));}
  pieces.push(aTarHeader(needs?"archivo-"+i:path,file.size,time),file,pad(file.size));progress((i+1)/list.length,"Empaquetando TAR…");
 }
 pieces.push(new Uint8Array(1024));const tar=new Blob(pieces,{type:"application/x-tar"});
 return gzip?await aTransform(tar,"gzip",false,A_LIMIT+4000000):tar;
}
function aTarNumber(bytes){
 if(bytes[0]&128){
  if(bytes[0]&64)throw Error("Tamaño TAR negativo.");
  let n=bytes[0]&127;for(let i=1;i<bytes.length;i++)n=n*256+bytes[i];if(!Number.isSafeInteger(n))throw Error("Número TAR demasiado grande.");return n;
 }
 const text=aDecoder.decode(bytes).replace(/\0.*$/s,"").trim();if(!/^[0-7]*$/.test(text))throw Error("Campo numérico TAR no válido.");
 return parseInt(text||"0",8);
}
function aReadPax(bytes){
 const result=Object.create(null);
 for(let i=0;i<bytes.length;){
  const space=bytes.indexOf(32,i);
  if(space<0)throw Error("Cabecera PAX incompleta.");
  const prefix=aDecoder.decode(bytes.subarray(i,space));
  if(!/^\d+$/.test(prefix))throw Error("Longitud PAX inválida.");
  const len=Number(prefix),end=i+len;
  if(end<=space+1||end>bytes.length||bytes[end-1]!==10)throw Error("Registro PAX inválido.");
  const val=aDecoder.decode(bytes.subarray(space+1,end-1)),eq=val.indexOf("=");
  if(eq>0)result[val.slice(0,eq)]=val.slice(eq+1);i=end;
 }
 return result;
}
async function aTarEntries(file,progress=()=>{}){
 const capacity=A_LIMIT+8*1048576,sig=await aBytes(file.slice(0,2)),blob=sig[0]===31&&sig[1]===139?await aTransform(file,"gzip",true,capacity):file;
 const bytes=await aBytes(blob,capacity),out=[];let offset=0,pax={},global={},longName="",ended=false;
 function field(start,len){return aDecoder.decode(bytes.subarray(offset+start,offset+start+len)).replace(/\0.*$/s,"");}
 while(offset+512<=bytes.length){
  if(bytes.subarray(offset,offset+512).every(n=>n===0)){ended=true;break;}
  let checksum=0;for(let k=0;k<512;k++)checksum+=k>=148&&k<156?32:bytes[offset+k];
  if(checksum!==aTarNumber(bytes.subarray(offset+148,offset+156)))throw Error("La suma de control de una cabecera TAR no coincide.");
  const rawSize=aTarNumber(bytes.subarray(offset+124,offset+136)),kind=field(156,1)||"0",meta=["x","g","L","K"].includes(kind);
  const opts={...global,...pax},size=!meta&&opts.size!==undefined?Number(opts.size):rawSize,begin=offset+512,next=begin+Math.ceil(size/512)*512;
  if(!Number.isSafeInteger(size)||size<0||next>bytes.length)throw Error("El TAR contiene una entrada incompleta.");
  if(meta){
   aLimit(size,1000000);
   const data=bytes.subarray(begin,begin+size);
   if(kind==="x")pax=aReadPax(data);else if(kind==="g")global={...global,...aReadPax(data)};
   else if(kind==="L")longName=aDecoder.decode(data).replace(/\0.*$/s,"");
  }else{
   const prefix=field(257,6).startsWith("ustar")?field(345,155):"",name=opts.path||longName||(prefix?prefix+"/":"")+field(0,100);
   const dir=kind==="5";let path,issue="";
   try{path=aExtractionPath(name);}catch{issue="Ruta insegura";}
   if(!issue&&!dir&&kind!=="0"&&kind!=="7")issue=kind==="2"?"Enlace simbólico":kind==="1"?"Enlace duro":"Tipo especial";
   if(!issue&&Object.keys(opts).some(k=>k.startsWith("GNU.sparse")))issue="Archivo disperso";
   out.push({name,path,size,dir,issue,offset:begin});pax={};longName="";
   if(out.length>A_COUNT)throw Error("El TAR contiene más de "+A_COUNT+" entradas.");
  }
  offset=next;progress(offset/bytes.length,"Leyendo entradas TAR…");
 }
 if(!ended)throw Error("No se encontró el final del TAR.");
 return {blob,entries:out};
}
