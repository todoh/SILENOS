import {createSHA256,createSHA512,createBLAKE3} from "hash-wasm";
import {importJWK,importSPKI} from "jose";
import {text,area,file,choose,result,json,enc,hex,fromHex,from64,asBytes,input,equal,digest,concat,nonempty,label,read,bounded} from "./motor.js";
const algorithms={"SHA-256":createSHA256,"SHA-512":createSHA512,BLAKE3:createBLAKE3};
const formats=["UTF-8","Hexadecimal","Base64"];
const sampleHash="ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
async function hashes(blob,value,selected,ctx){
  const calculators=await Promise.all(selected.map(a=>algorithms[a]()));
  if(blob){
    const reader=blob.stream().getReader();
    let done=0;
    try{
      while(true){
        ctx.check();
        const item=await reader.read();
        if(item.done)break;
        for(const calc of calculators)calc.update(item.value);
        done+=item.value.length;ctx.progress(done,blob.size);
      }
    }finally{await reader.cancel();reader.releaseLock();}
  }else for(const calc of calculators)calc.update(value);
  return Object.fromEntries(calculators.map((calc,i)=>[selected[i],calc.digest("hex")]));
}
function safePath(value){
  const path=value.replace(/\\/g,"/").replace(/^\.\//,"");
  if(!path||path.startsWith("/")||/[\r\n\x00]/.test(path)||path.split("/").some(part=>part===".."||part==="."||!part))throw Error("Ruta de manifiesto no válida: "+value);
  return path;
}
function manifest(text){
  const records=new Map();
  for(const [index,line] of text.split(/\r?\n/).entries()){
    if(!line.trim()||line.startsWith("#"))continue;
    const match=line.match(/^([a-f0-9]{64}) [ *](.+)$/i);
    if(!match)throw Error("Línea "+(index+1)+" del manifiesto no válida.");
    const path=safePath(match[2]);
    if(records.has(path))throw Error("Ruta repetida: "+path);
    records.set(path,match[1].toLowerCase());
  }
  return records;
}
const leaf=value=>digest("SHA-256",concat(Uint8Array.of(0),value));
const node=(left,right)=>digest("SHA-256",concat(Uint8Array.of(1),left,right));
const pivot=size=>2**(BigInt(size-1).toString(2).length-1);
async function tree(values,idx){
  if(values.length===1)return {root:await leaf(values[0]),proof:[]};
  const split=pivot(values.length);
  const a=await tree(values.slice(0,split),idx<split?idx:-1);
  const b=await tree(values.slice(split),idx>=split?idx-split:-1);
  const proof=idx<0?[]:idx<split?[...a.proof,hex(b.root)]:[...b.proof,hex(a.root)];
  return {root:await node(a.root,b.root),proof};
}
export async function inclusion(hash,index,size,proof){
  if(!Number.isSafeInteger(size)||!Number.isSafeInteger(index)||index<0||index>=size||proof.length>64||proof.some(x=>x.length!==32))return null;
  let consumed=0;
  async function visit(i,n){
    if(n===1)return hash;
    const mid=pivot(n);
    const child=i<mid?await visit(i,mid):await visit(i-mid,n-mid);
    const other=proof[consumed++];
    if(!other)throw Error("Prueba de inclusión incompleta.");
    return i<mid?node(child,other):node(other,child);
  }
  const value=await visit(index,size);
  return consumed===proof.length?value:null;
}
export {node,leaf};

function derToRaw(raw,width){
  let i=0;
  const length=()=>{const n=raw[i++];if(n<128)return n;if(n!==129)throw Error("Longitud DER no admitida.");const next=raw[i++];if(next<128)throw Error("Longitud DER no canónica.");return next;};
  if(raw[i++]!==48)throw Error("Firma DER no válida.");
  const size=length();
  if(size!==raw.length-i)throw Error("Longitud DER incorrecta.");
  function integer(){
    if(raw[i++]!==2)throw Error("Firma DER sin entero.");
    const len=length(),v=raw.slice(i,i+len);i+=len;
    if(v.length!==len||!v.length||(v[0]&128)||v.length>1&&v[0]===0&&!(v[1]&128))throw Error("Entero DER inválido.");
    const value=v[0]===0?v.slice(1):v;
    if(value.length>width)throw Error("La firma no corresponde a la curva.");
    const out=new Uint8Array(width);out.set(value,width-value.length);return out;
  }
  const combined=concat(integer(),integer());
  if(i!==raw.length)throw Error("Firma DER con datos adicionales.");
  return combined;
}
function rawToDER(raw){
  const half=raw.length/2;
  const integer=value=>{
    let start=0;
    while(start<value.length-1&&value[start]===0)start++;
    const tail=value.slice(start);
    const bytes=tail[0]&128?concat(Uint8Array.of(0),tail):tail;
    return concat(Uint8Array.of(2,bytes.length),bytes);
  };
  const joined=concat(integer(raw.slice(0,half)),integer(raw.slice(half)));
  return concat(joined.length<128?Uint8Array.of(48,joined.length):Uint8Array.of(48,129,joined.length),joined);
}
export const signatureParams={
  Ed25519:{alg:"EdDSA",verify:"Ed25519",length:64},
  "ECDSA P-256":{alg:"ES256",verify:{name:"ECDSA",hash:"SHA-256"},length:64},
  "ECDSA P-384":{alg:"ES384",verify:{name:"ECDSA",hash:"SHA-384"},length:96},
  "ECDSA P-521":{alg:"ES512",verify:{name:"ECDSA",hash:"SHA-512"},length:132}
};
export async function importSignatureKey(value,alg){
  const key=value.trim().startsWith("{")?await importJWK(JSON.parse(value),alg,{extractable:true}):await importSPKI(value.trim(),alg,{extractable:true});
  if(!(key instanceof CryptoKey)||key.type!=="public")throw Error("Importa una clave pública compatible con el algoritmo indicado.");
  return key;
}
export {derToRaw};
export const integrity={
 "hash-archivos":{fields:{source:area("Texto","abc"),archive:file("Archivo opcional"),format:choose("Interpretar texto como",formats),algo:choose("Algoritmo",["SHA-256","SHA-512","BLAKE3","Todos"]),expected:text("Hash hexadecimal esperado",sampleHash)},action:"Calcular y comparar",run:async(v,ctx)=>{
   const selected=v.algo==="Todos"?Object.keys(algorithms):[v.algo];
   const values=await hashes(v.archive,asBytes(v.source,v.format),selected,ctx);
   const expected=v.expected.trim();
   if(expected&&!/^(?:[a-f0-9]{64}|[a-f0-9]{128})$/i.test(expected))throw Error("El hash esperado debe tener 64 o 128 caracteres hexadecimales.");
   const matches=Object.entries(values).filter(([,h])=>expected&&equal(fromHex(expected),fromHex(h))).map(([a])=>a);
   return json({archivo:v.archive?.name||null,hashes:values,coincide:expected?matches:null},{checks:expected?[label(matches.length>0,"Comparación con el hash publicado",matches.join(", "))]:[]});
 }},
 "manifiesto-sha256":{fields:{archives:file("Archivos",{multiple:true}),folder:file("Carpeta opcional",{directory:true}),manifest:area("Manifiesto SHA256SUMS",sampleHash+"  ejemplo.txt"),list:file("Abrir manifiesto"),mode:choose("Operación",["Verificar","Generar"])},action:"Procesar archivos",run:async(v,ctx)=>{
   const list=[...v.archives,...v.folder];
   const expected=manifest(v.list?await read(v.list):v.manifest);
   if(!list.length)throw Error("Selecciona archivos o una carpeta, o carga el ejemplo.");
   const seen=new Map();
   for(const f of list){
     const path=safePath(f.webkitRelativePath||f.name);
     if(seen.has(path))throw Error("Hay dos archivos con la misma ruta: "+path);
     seen.set(path,(await hashes(f,"",["SHA-256"],ctx))["SHA-256"]);
   }
   if(v.mode==="Generar")return result([...seen].map(([path,hash])=>hash+"  "+path).sort((a,b)=>a.slice(66).localeCompare(b.slice(66))).join("\n")+"\n",{name:"SHA256SUMS"});
   const findings=[...expected].map(([path,hash])=>({ruta:path,estado:!seen.has(path)?"Ausente":seen.get(path)===hash?"Coincide":"Modificado",esperado:hash,real:seen.get(path)||null}));
   for(const [path,hash] of seen)if(!expected.has(path))findings.push({ruta:path,estado:"Adicional",real:hash});
   return json(findings,{checks:[label(findings.every(x=>x.estado==="Coincide"),"Archivos frente al manifiesto")]});
 },sample:()=>({archives:[new File(["abc"],"ejemplo.txt")]} )},
 "hmac":{fields:{source:area("Mensaje","Hi There"),archive:file("Archivo opcional"),key:text("Clave de prueba","0b".repeat(20)),format:choose("Formato de la clave",formats,"Hexadecimal"),message:choose("Formato del mensaje",formats),algo:choose("Algoritmo",["SHA-256","SHA-512"]),expected:text("Etiqueta esperada en hexadecimal","b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7")},action:"Calcular HMAC",run:async v=>{
   const body=v.archive?await input(v,"archive","source"):asBytes(v.source,v.message);
   const raw=asBytes(v.key,v.format);
   if(!raw.length)throw Error("La clave no puede estar vacía.");
   const key=await crypto.subtle.importKey("raw",raw,{name:"HMAC",hash:v.algo},false,["sign","verify"]);
   const tag=new Uint8Array(await crypto.subtle.sign("HMAC",key,body));
   const signature=v.expected.trim()?fromHex(v.expected):null;
   const valid=signature?await crypto.subtle.verify("HMAC",key,signature,body):null;
   return json({etiqueta:hex(tag),bytes:body.length,BOM:body[0]===0xef&&body[1]===0xbb&&body[2]===0xbf,CRLF:v.source?.split("\r\n").length-1||0},{checks:signature?[label(valid,"Etiqueta HMAC")]:[]});
 }},
 "verificar-firma":{fields:{source:area("Mensaje","Prueba pública SILENOS"),archive:file("Archivo opcional"),key:area("Clave pública PEM o JWK"),signature:area("Firma"),sigFormat:choose("Codificación",["Base64","Hexadecimal"]),encoding:choose("Formato ECDSA",["Crudo","DER"]),algo:choose("Algoritmo",Object.keys(signatureParams))},action:"Verificar firma",sample:async()=>{
   const pair=await crypto.subtle.generateKey("Ed25519",true,["sign","verify"]);
   const signature=await crypto.subtle.sign("Ed25519",pair.privateKey,enc("Prueba pública SILENOS"));
   const {b64}=await import("./motor.js");
   return {key:JSON.stringify(await crypto.subtle.exportKey("jwk",pair.publicKey)),signature:b64(signature)};
 },run:async v=>{
   const params=signatureParams[v.algo],key=await importSignatureKey(v.key,params.alg);
   const received=asBytes(v.signature,v.sigFormat);
   const signature=v.algo!=="Ed25519"&&v.encoding==="DER"?derToRaw(received,params.length/2):received;
   if(signature.length!==params.length)throw Error("Longitud de firma incorrecta.");
   const ok=await crypto.subtle.verify(params.verify,key,signature,await input(v,"archive","source"));
   const fingerprint=hex(await digest("SHA-256",await crypto.subtle.exportKey("spki",key)));
   return json({algoritmo:v.algo,huellaSPKI:fingerprint,...(v.algo==="Ed25519"?{}:{crudo:hex(signature),DER:hex(rawToDER(signature))})},{checks:[label(ok,"Firma del contenido")]});
 }},
 "pruebas-merkle":{fields:{mode:choose("Operación",["Crear prueba","Verificar prueba"]),values:area("Entradas en orden (una por línea)","alfa\nbeta\ngamma"),index:text("Índice (desde cero)","1"),line:text("Contenido de la hoja a verificar","beta"),proof:area("Prueba JSON")},action:"Procesar árbol Merkle",run:async v=>{
   if(v.mode==="Crear prueba"){
     const values=nonempty(v.values);
     if(!values.length||values.length>4096)throw Error("Introduce entre 1 y 4096 entradas.");
     const index=bounded(v.index,0,values.length-1,"Índice");
     const out=await tree(values.map(enc),index);
     const proof={indice:index,tamano:values.length,raiz:hex(out.root),nodos:out.proof,hoja:values[index]};
     return json(proof,{fill:{proof:JSON.stringify(proof),line:values[index]},checks:[label(true,"Prueba generada",out.proof.length+" nodos hermanos")]});
   }
   const x=JSON.parse(v.proof);
   if(!Array.isArray(x.nodos))throw Error("Falta la lista de nodos.");
   const found=await inclusion(await leaf(enc(v.line)),x.indice,x.tamano,x.nodos.map(fromHex));
   return json({raizCalculada:found?hex(found):null,nodos:x.nodos.length},{checks:[label(!!found&&equal(found,fromHex(x.raiz)),"Inclusión contra la raíz")]});
 }}
};

