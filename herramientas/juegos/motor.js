export const field=(label,sample="",options={})=>({label,sample,...options});
export const area=(label,sample="",options={})=>field(label,sample,{type:"area",...options});
export const select=(label,choices,sample=choices[0],options={})=>field(label,sample,{type:"select",choices,...options});
export const csv=(label,sample,columns)=>area(label,sample,{file:true,help:"Columnas: "+columns});
export const advanced=x=>({...x,advanced:true});
export const yes=(label,sample="No")=>select(label,["No","Sí"],sample);
export const report=(title,metrics=[],table=[],extra={})=>({title,metrics,table,...extra});
export const lines=value=>value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
export const total=values=>values.reduce((a,b)=>a+b,0);
export const mean=values=>values.length?total(values)/values.length:0;
export const pct=value=>(value*100).toFixed(2)+" %";
export const fmt=(value,digits=2)=>Number.isFinite(value)?value.toFixed(digits):"—";
export const enc=value=>new TextEncoder().encode(value);
export const hex=value=>[...new Uint8Array(value)].map(x=>x.toString(16).padStart(2,"0")).join("");
export const hash=async value=>hex(await crypto.subtle.digest("SHA-256",typeof value==="string"?enc(value):value));
export const newSeed=()=>hex(crypto.getRandomValues(new Uint8Array(16)));
export function number(value,label,min=-1e9,max=1e9){
  const raw=String(value??"").trim();
  const n=Number(raw.replace(",","."));
  if(!raw||!/^[-+]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(raw)||!Number.isFinite(n)||n<min||n>max)throw Error(label+": introduce un número entre "+min+" y "+max+".");
  return n;
}
export function integer(value,label,min,max){
  const n=number(value,label,min,max);
  if(!Number.isInteger(n))throw Error(label+": introduce un entero.");
  return n;
}
export const optional=(value,label,min=0,max=1e9)=>String(value??"").trim()?number(value,label,min,max):0;
export const unique=value=>[...new Set(value)];
export function keyMap(rows,key){
  const index=new Map();
  for(const row of rows){
    if(!row[key]||index.has(row[key]))throw Error("Identificador vacío o duplicado: "+row[key]+".");
    index.set(row[key],row);
  }
  return index;
}
export function grouped(items,key){
  const m=new Map();
  for(const item of items){const k=key(item);if(!m.has(k))m.set(k,[]);m.get(k).push(item);}
  return m;
}
export function parse(text,required){
  const source=text.replace(/^\uFEFF/,"").replace(/^(?:[ \t]*\r?\n)+/,"");
  if(!source.trim())throw Error("Introduce una tabla: "+required.join(", ")+".");
  const header=source.split(/\r?\n/,1)[0],sep=header.includes(";")?";":header.includes("\t")?"\t":",";
  const data=[];let row=[],value="",quoted=false,closed=false;
  for(let i=0;i<source.length;i++){
    const c=source[i];
    if(quoted){
      if(c==='"'&&source[i+1]==='"'){value+='"';i++;}
      else if(c==='"'){quoted=false;closed=true;}
      else value+=c;
      continue;
    }
    if(c===sep){row.push(value);value="";closed=false;continue;}
    if(c==="\r"||c==="\n"){
      row.push(value);if(row.some(x=>x.trim()))data.push(row);row=[];value="";closed=false;
      if(c==="\r"&&source[i+1]==="\n")i++;
      if(data.length>15001)throw Error("El máximo es de 15 000 filas.");
      continue;
    }
    if(closed){if(c===" ")continue;throw Error("Celda CSV mal cerrada.");}
    if(c==='"'){if(value.trim())throw Error("Comillas inesperadas.");value="";quoted=true;}else value+=c;
  }
  if(quoted)throw Error("Faltan comillas de cierre.");
  row.push(value);if(row.some(x=>x.trim()))data.push(row);
  const fields=data.shift().map(x=>x.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/\s+/g,"_"));
  const absent=required.filter(x=>!fields.includes(x));
  if(absent.length)throw Error("Faltan columnas: "+absent.join(", ")+".");
  if(fields.some(x=>!x)||new Set(fields).size!==fields.length)throw Error("Cabeceras vacías o duplicadas.");
  return data.map((r,i)=>{
    if(r.length!==fields.length)throw Error("Número de columnas incorrecto en la fila "+(i+2)+".");
    return Object.fromEntries(fields.map((key,j)=>[key,r[j].trim()]));
  });
}
export function csvExport(rows){
  return "\uFEFF"+rows.map(row=>row.map(value=>{
    let s=String(value??"");
    if(/^\s*[=+\-@]/.test(s)&&!/^[+-]?\d+(?:\.\d+)?$/.test(s))s="'"+s;
    return '"'+s.replace(/"/g,'""')+'"';
  }).join(";")).join("\r\n")+"\r\n";
}
export const esc=value=>String(value??"").replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[x]));
export function seeded(seed){
  let x=2166136261;
  for(const c of String(seed)){x^=c.codePointAt(0);x=Math.imul(x,16777619)>>>0;}
  return () => {
    x=(x+0x6D2B79F5)>>>0;
    let t=x;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);
    return ((t^t>>>14)>>>0)/4294967296;
  };
}
export function shuffle(items,rng){
  const out=[...items];
  for(let i=out.length-1;i>0;i--){
    const j=Math.floor(rng()*(i+1));[out[i],out[j]]=[out[j],out[i]];
  }
  return out;
}
export const pick=(items,rng)=>items[Math.floor(rng()*items.length)];
export const pairKey=(a,b)=>JSON.stringify([a,b].sort());
export const jsonFile=(name,value)=>[name,JSON.stringify(value,null,2)];
export function panelState(name,initial,verify){
  const key="silenos-juegos:"+name;
  let storage=null;
  try{storage=localStorage;}catch{}
  let data=initial;
  try{const raw=storage?.getItem(key);if(raw){const saved=JSON.parse(raw);if(verify(saved))data=saved;}}catch{}
  return {get value(){return data;},set(value){data=value;try{storage?.setItem(key,JSON.stringify(value));}catch{}},persistent:!!storage};
}
export function readJson(raw,label="JSON"){
  try{return JSON.parse(raw);}catch{throw Error(label+": el contenido no es JSON válido.");}
}

