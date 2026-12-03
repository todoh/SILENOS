export const text=(label,sample="",options={})=>({label,sample,...options});
export const area=(label,sample="",options={})=>text(label,sample,{type:"area",...options});
export const file=(label,options={})=>text(label,"",{type:"file",...options});
export const choose=(label,choices,sample=choices[0])=>text(label,sample,{type:"select",choices});
export const password=(label,sample="")=>text(label,sample,{type:"password"});
export const number=(label,sample,min,max)=>text(label,String(sample),{type:"number",min,max});
export const result=(output,options={})=>({output,...options});
export const enc=value=>new TextEncoder().encode(value);
export const dec=value=>new TextDecoder("utf-8",{fatal:true}).decode(value);
export const hex=value=>Array.from(new Uint8Array(value),x=>x.toString(16).padStart(2,"0")).join("");
export function fromHex(value){
  const s=value.replace(/\s+/g,"");
  if(!/^(?:[a-f0-9]{2})*$/i.test(s))throw Error("El valor hexadecimal debe contener pares de dígitos.");
  return Uint8Array.from(s.match(/../g)||[],x=>parseInt(x,16));
}
export function b64(value,url=false){
  const bytes=new Uint8Array(value);
  let raw="";
  for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
  const result=btoa(raw);
  return url?result.replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,""):result;
}
export function from64(value){return Uint8Array.from(atob(value.replace(/\s+/g,"").replace(/-/g,"+").replace(/_/g,"/")),x=>x.charCodeAt(0));}
export const asBytes=(value,format)=>format==="Hexadecimal"?fromHex(value):format==="Base64"?from64(value):enc(value);
export const pretty=value=>JSON.stringify(value,null,2);
export const json=(value,options={})=>result(pretty(value),{name:"informe.json",...options});
export const rows=value=>value.split(/\r?\n/);
export const nonempty=value=>rows(value).map(x=>x.trim()).filter(Boolean);
export const read=file=>file?file.text():Promise.resolve("");
export const readBytes=async file=>new Uint8Array(await file.arrayBuffer());
export const getFile=(v,key)=>{if(!v[key])throw Error("Selecciona el archivo requerido.");return v[key];};
export const input=async (v,key,fallback)=>v[key]?readBytes(v[key]):enc(v[fallback]||"");
export const concat=(...arrays)=>{
  const output=new Uint8Array(arrays.reduce((n,x)=>n+x.length,0));
  let offset=0;
  for(const a of arrays){output.set(a,offset);offset+=a.length;}
  return output;
};
export function equal(a,b){
  if(a.length!==b.length)return false;
  let diff=0;
  for(let i=0;i<a.length;i++)diff|=a[i]^b[i];
  return diff===0;
}
export const digest=async (algorithm,bytes)=>new Uint8Array(await crypto.subtle.digest(algorithm,bytes));
export const date=value=>{
  const parsed=value?new Date(value):new Date();
  if(!Number.isFinite(+parsed))throw Error("Introduce una fecha ISO válida.");
  return parsed;
};
export function bounded(value,min,max,label){
  const n=Number(value);
  if(!Number.isInteger(n)||value===""||n<min||n>max)throw Error(label+" debe estar entre "+min+" y "+max+".");
  return n;
}
export function pemBlocks(value,type){
  const re=/-----BEGIN ([A-Z0-9 ]+)-----\s*([A-Za-z0-9+/=\r\n\t ]+?)\s*-----END \1-----/g;
  return [...value.matchAll(re)].filter(x=>!type||x[1]===type).map(x=>({type:x[1],value:x[0],bytes:from64(x[2])}));
}
export const label=(passed,test,detail="")=>({estado:passed===null?"No comprobado":passed?"Válido":"No válido",prueba:test,detalle:detail});
export const tick=()=>new Promise(r=>setTimeout(r,0));

