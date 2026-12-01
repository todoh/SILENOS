"use strict";

const DT=Object.create(null);
const D_MAX_ROWS=300000,D_MAX_CELLS=2000000,D_MAX_FILE=20000000;
const D_NUMBER=new Intl.NumberFormat("es-ES",{maximumFractionDigits:8});
const dCount=x=>D_NUMBER.format(x);
const dNL=s=>s.replace(/\r\n?|\u2028|\u2029/g,"\n");
const dString=x=>x===null||x===undefined?"":typeof x==="object"?JSON.stringify(x):String(x);
const dEscape=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const dText=(key,label,value="",type="text")=>({key,label,value,type});
const dArea=(key,label,value="")=>dText(key,label,value,"textarea");
const dCheck=(key,label,value=false)=>({key,label,value,type:"checkbox"});
const dSelect=(key,label,options,value=options[0])=>({key,label,value,options,type:"select"});
const dNum=(key,label,value,min,max)=>({key,label,value,min,max,type:"number"});
const dFile=(key,label,accept)=>({key,label,accept,type:"file"});
const dChoices=["Coma (,)","Punto y coma (;)","Tabulador","Barra (|)"];
const dDelimiter=(name,fallback=",")=>({[dChoices[0]]:",",[dChoices[1]]:";",[dChoices[2]]:"\t",[dChoices[3]]:"|"})[name]||fallback;
const dInputSep=(key="inputSep",label="Separador de entrada")=>dSelect(key,label,["Automático",...dChoices]);
const dCsvSource=(key="source",label="Pega o edita el CSV o TSV")=>dArea(key,label);
const dCSVFile=(key="source",label="Abrir CSV o TSV")=>dFile(key,label,".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain");
const dJsonSource=(key="source",label="Pega o edita el JSON")=>dArea(key,label);
const dJsonFile=(key="source",label="Abrir JSON")=>dFile(key,label,".json,application/json,text/plain");
const dOut=()=>[dSelect("outputSep","Separador de salida",dChoices),dCheck("bom","Añadir BOM UTF-8 para Excel"),dCheck("safe","Neutralizar fórmulas al abrir en hojas de cálculo",true)];
const dIn=()=>[dCSVFile(),dCsvSource(),dInputSep(),dCheck("header","La primera fila contiene encabezados",true)];
const dList=input=>input.trim().split(/[\n,]+/).map(s=>s.trim()).filter(Boolean);
const dPlainObject=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);
const dOwn=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const dMap=()=>Object.create(null);
const dJson=(value,spaces=2)=>JSON.stringify(value,null,spaces);
function dParseJSON(text,description="JSON"){
  try{return JSON.parse(text.replace(/^\uFEFF/,""));}
  catch(e){throw Error(description+": "+e.message);}
}
function dMetrics(summary,issues=[],warnings=[]){return {summary,issues,warnings};}
function dReadCsv(source,sep,limit=D_MAX_ROWS){
  const rows=[],lines=[],issues=[];
  let row=[],val="",quoted=false,closed=false,fieldStart=true,line=1,startLine=1,count=0,i=source.charCodeAt(0)===65279?1:0,lastBreak=false;
  function issue(message){if(issues.length<1000)issues.push(["Línea "+line,message]);}
  function field(){
    row.push(val);val="";quoted=false;closed=false;fieldStart=true;
    if(++count>D_MAX_CELLS)throw Error("El archivo supera el límite de 2 millones de celdas.");
  }
  function finish(){
    field();rows.push(row);lines.push(startLine);row=[];
    if(rows.length>limit&&limit===D_MAX_ROWS)throw Error("El archivo supera las 300 000 filas.");
  }
  for(;i<source.length&&rows.length<limit+1;i++){
    const c=source[i];lastBreak=false;
    if(quoted){
      if(c==='"'){
        if(source[i+1]==='"'){val+='"';i++;}else{quoted=false;closed=true;}
      }else if(c==="\r"||c==="\n"){
        val+="\n";if(c==="\r"&&source[i+1]==="\n")i++;line++;
      }else val+=c;
      continue;
    }
    if(c===sep){field();continue;}
    if(c==="\r"||c==="\n"){
      finish();if(c==="\r"&&source[i+1]==="\n")i++;line++;startLine=line;lastBreak=true;continue;
    }
    if(fieldStart&&c==='"'){quoted=true;fieldStart=false;continue;}
    if(closed&&c!==" "&&c!=="\t"){issue("Hay contenido después de la comilla de cierre.");closed=false;}
    if(c==='"'&&!closed)issue("Comilla dentro de un campo sin comillas.");
    fieldStart=false;val+=c;
  }
  if(quoted&&i===source.length)issue("Quedó una comilla sin cerrar.");
  if(rows.length<=limit&&i===source.length&&!lastBreak&&(source.length>(source.charCodeAt(0)===65279?1:0)))finish();
  return {rows,lines,issues};
}
function dDetect(source){
  const sample=source.slice(0,120000),tests=[",",";","\t","|"].map(sep=>{
    const read=dReadCsv(sample,sep,35),width=new Map();
    for(const r of read.rows)if(r.some(Boolean))width.set(r.length,(width.get(r.length)||0)+1);
    let best=0;
    for(const [n,count] of width)if(n>1)best=Math.max(best,count*8+Math.min(n,40)-read.issues.length*2);
    return [sep,best];
  });
  return tests.sort((a,b)=>b[1]-a[1])[0][0];
}
function dHeaders(raw,width){
  const used=new Set(),out=[];
  for(let i=0;i<width;i++){
    const original=dString(raw[i]).trim()||"Columna "+(i+1);
    let label=original,n=2;
    while(used.has(label))label=original+"_"+n++;
    used.add(label);out.push(label);
  }
  return out;
}
function dTable(text,sep,header=true){
  if(!text?.length)throw Error("Carga un archivo, pega datos o prueba el ejemplo.");
  const delimiter=sep==="Automático"||!sep?dDetect(text):dDelimiter(sep),parsed=dReadCsv(text,delimiter);
  if(!parsed.rows.length)throw Error("El archivo está vacío.");
  const expected=parsed.rows[0].length,width=parsed.rows.reduce((max,r)=>Math.max(max,r.length),0);
  if(width>500||width*parsed.rows.length>D_MAX_CELLS)throw Error("La tabla supera 500 columnas o 2 millones de celdas.");
  let uneven=0;
  parsed.rows.forEach((r,i)=>{
    if(r.length!==expected){
      uneven++;
      if(parsed.issues.length<1000)parsed.issues.push(["Línea "+parsed.lines[i],r.length+" celdas en vez de "+expected+"."]);
    }
  });
  const names=dHeaders(header?parsed.rows[0]:[],width);
  const rows=(header?parsed.rows.slice(1):parsed.rows).map(r=>Array.from({length:width},(_,i)=>r[i]??""));
  return {headers:names,rows,delimiter,width,issues:parsed.issues,uneven};
}
function dCSVCell(value,sep,safe){
  let s=dString(value);
  if(safe&&typeof value==="string"&&/^(?:[\t\r\n]|[\s\uFEFF]*[=+@-])/u.test(s)&&!/^[-+]\d+(?:[.,]\d+)?(?:[eE][+-]?\d+)?$/.test(s))s="'"+s;
  return s.includes(sep)||/["\n\r]|^\s|\s$/.test(s)?'"'+s.replaceAll('"','""')+'"':s;
}
function dCsv(headers,rows,v={},includeHeader=true){
  const sep=dDelimiter(v.outputSep),emit=r=>r.map(c=>dCSVCell(c,sep,v.safe)).join(sep);
  const chunks=includeHeader?[emit(headers)]:[];
  let size=chunks[0]?.length||0;
  for(const row of rows){
    const line=emit(row);size+=line.length+2;
    if(size>60000000)throw Error("El CSV resultante supera el tamaño máximo. Procesa los datos por partes.");
    chunks.push(line);
  }
  return (v.bom?"\uFEFF":"")+chunks.join("\r\n");
}
function dOutput(name,data,mime="text/plain"){return {name,data,mime};}
function dCsvOut(t,v,name="resultado",headers=true){return dOutput(name+".csv",dCsv(t.headers,t.rows,v,headers),"text/csv");}
function dResult(t,v,name,summary,warnings=[],files=[]){
  return {...dMetrics(summary||dCount(t.rows.length)+" filas · "+dCount(t.headers.length)+" columnas.",t.issues||[],warnings),
    table:t,files:[dCsvOut(t,v,name),...files]};
}
function dColumn(headers,selector){
  const s=String(selector).trim();
  if(!s)throw Error("Indica el nombre o número de la columna.");
  const named=headers.indexOf(s);
  if(named>=0)return named;
  if(/^#?\d+$/.test(s)){const i=Number(s.replace("#",""))-1;if(i>=0&&i<headers.length)return i;}
  throw Error("No existe la columna «"+s+"».");
}
function dColumns(headers,list,all=false){
  const selected=dList(list);
  if(!selected.length&&all)return headers.map((_,i)=>i);
  if(!selected.length)throw Error("Indica al menos una columna.");
  return [...new Set(selected.map(s=>dColumn(headers,s)))];
}
function dSource(v){return dTable(v.source,v.inputSep,v.header);}
function dBoundRows(count,width){
  if(count>D_MAX_ROWS||width>500||count*width>D_MAX_CELLS)throw Error("La transformación supera el límite de filas o celdas. Filtra los datos antes de continuar.");
}
function dNumberFormat(raw,mode="Punto decimal"){
  const text=String(raw).trim();
  if(!text)return null;
  const euro=mode==="Coma decimal",dec=euro?",":".",group=euro?".":",";
  const decimal=dec==="."?"\\.":",",thousands=group==="."?"\\.":",";
  const match=new RegExp("^([+-]?)(\\d+|\\d{1,3}(?:"+thousands+"\\d{3})+|\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+)(?:"+decimal+"(\\d+))?([eE][+-]?\\d+)?$").exec(text);
  if(!match){
    const leading=new RegExp("^([+-]?)"+decimal+"(\\d+)([eE][+-]?\\d+)?$").exec(text);
    if(!leading)return null;
    return {text:leading[1]+"0."+leading[2]+(leading[3]||""),leadingZeros:false};
  }
  const digits=match[2].replace(/[., \u00a0\u202f]/g,"");
  return {text:match[1]+digits+(match[3]?"."+match[3]:"")+(match[4]||""),leadingZeros:/^0\d/.test(digits)};
}
function dNumberVal(raw,mode){
  const parsed=dNumberFormat(raw,mode);
  if(!parsed)return null;
  const result=Number(parsed.text);
  return Number.isFinite(result)?result:null;
}
const dDecimalMode=()=>dSelect("decimal","Formato decimal de origen",["Punto decimal","Coma decimal"]);
function dQuoteList(name,items){return items.length?name+": "+items.slice(0,15).join(", ")+(items.length>15?"…":""):"";}
function dJsonRows(value,path){
  let list=path.trim()?dPath(value,path):value;
  if(!Array.isArray(list)){
    if(!path&&dPlainObject(list)){
      const arrays=Object.keys(list).filter(k=>Array.isArray(list[k]));
      if(arrays.length===1)list=list[arrays[0]];
      else if(arrays.length>1)throw Error("Indica la ruta del array que quieres exportar: "+arrays.slice(0,10).join(", ")+".");
      else list=[list];
    }else if(path)throw Error("La ruta elegida debe apuntar a un array.");
    else list=[list];
  }
  if(list.length>D_MAX_ROWS)throw Error("El JSON supera el límite de 300 000 registros.");
  return list;
}
function dPath(value,path){
  const tokens=path.startsWith("/")?path.slice(1).split("/").map(t=>t.replace(/~1/g,"/").replace(/~0/g,"~")):path.replace(/\[(\d+)\]/g,".$1").split(".").filter(Boolean);
  for(const token of tokens){
    if(value===null||typeof value!=="object"||!dOwn(value,token))throw Error("No existe la ruta «"+path+"».");
    value=value[token];
  }
  return value;
}
function dFlatRows(input,arrays,separator=".",maxDepth=60){
  const out=[];
  const escapePart=key=>String(key).split("\\").join("\\\\").split(separator).join("\\"+separator);
  let work=0;
  function flatten(node,key,depth){
    if(++work>D_MAX_CELLS||depth>maxDepth)throw Error("La estructura supera la profundidad o el tamaño que admite la herramienta.");
    if(Array.isArray(node)&&arrays==="Expandir en filas"&&node.length)return node.flatMap(item=>flatten(item,key,depth+1));
    if((dPlainObject(node)&&Object.keys(node).length)||(Array.isArray(node)&&arrays==="Numerar índices"&&node.length)){
      let variants=[dMap()];
      for(const [field,value] of Object.entries(node)){
        const path=key?key+separator+escapePart(field):escapePart(field);
        const next=flatten(value,path,depth+1);
        if(variants.length*next.length>D_MAX_ROWS)throw Error("La expansión de arrays genera demasiadas filas.");
        if(next.length===1)for(const row of variants)Object.assign(row,next[0]);
        else variants=variants.flatMap(row=>next.map(n=>Object.assign(dMap(),row,n)));
      }
      return variants;
    }
    return [Object.assign(dMap(),{[key||"valor"]:node})];
  }
  for(const item of input){
    const rows=flatten(item,"",0);
    if(out.length+rows.length>D_MAX_ROWS)throw Error("La expansión genera más de 300 000 registros.");
    for(const r of rows)out.push(r);
  }
  return out;
}
function dRecordsTable(records,columns=""){
  const source=records.map(r=>dPlainObject(r)?r:{valor:r});
  const keys=new Set();
  for(const item of source)for(const k of Object.keys(item)){keys.add(k);if(keys.size>500)throw Error("La salida tiene más de 500 campos distintos.");}
  const all=[...keys],headers=columns.trim()?dColumns(all,columns).map(i=>all[i]):all;
  dBoundRows(source.length,headers.length);
  return {headers,rows:source.map(record=>headers.map(key=>dOwn(record,key)?record[key]:""))};
}
function dSimpleDate(value,mode){
  const s=String(value).trim();
  let y,m,d,ambiguity=false;
  if(mode==="ISO (AAAA-MM-DD)"||mode==="Detectar"){
    const match=/^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
    if(match)[y,m,d]=match.slice(1).map(Number);
  }
  if(y===undefined&&mode!=="ISO (AAAA-MM-DD)"){
    const match=/^(\d{1,2})([./-])(\d{1,2})\2(\d{4})$/.exec(s);
    if(!match)return null;
    const a=Number(match[1]),b=Number(match[3]);y=Number(match[4]);
    if(mode==="MM/DD/AAAA") {m=a;d=b;}
    else if(mode==="DD/MM/AAAA"){d=a;m=b;}
    else if(a<=12&&b<=12&&a!==b)ambiguity=true;
    else if(b>12){m=a;d=b;}
    else{d=a;m=b;}
  }
  if(ambiguity)return {ambiguous:true};
  if(y<1||y>9999||m<1||m>12||d<1)return null;
  const leap=y%4===0&&(y%100!==0||y%400===0),max=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][m-1];
  if(!max||d>max)return null;
  return {y:String(y).padStart(4,"0"),m:String(m).padStart(2,"0"),d:String(d).padStart(2,"0")};
}
function dPositions(text){
  const n=text.trim().split(/[ ,;]+/).map(Number);
  if(n.length>498||n.some((v,i)=>!Number.isInteger(v)||v<1||(i&&v<=n[i-1])))throw Error("Indica posiciones enteras, positivas y crecientes, por ejemplo 5, 12.");
  return n;
}
function dFixed(text,positions){
  const out=[];let start=0;
  for(const end of positions){out.push(text.slice(start,end));start=end;}
  out.push(text.slice(start));return out;
}
function dSplit(value,separator,max){
  if(!separator)throw Error("Escribe un separador para dividir.");
  const sep=separator.replaceAll("\\t","\t"),out=[];
  let start=0,next;
  while((!max||out.length<max)&&(next=value.indexOf(sep,start))>=0){out.push(value.slice(start,next));start=next+sep.length;}
  out.push(value.slice(start));return out;
}
async function dZip(entries){
  const enc=new TextEncoder(),chunks=[],central=[];
  const table=Uint32Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=(i&1)?(i>>>1)^0xedb88320:i>>>1;return i;});
  let offset=0,dir=0;
  for(const {name,data} of entries){
    const filename=enc.encode(name),body=enc.encode(data);
    let crc=0xffffffff;
    for(const b of body)crc=(crc>>>8)^table[(crc^b)&255];
    crc=(crc^0xffffffff)>>>0;
    const a=new DataView(new ArrayBuffer(30)),c=new DataView(new ArrayBuffer(46));
    a.setUint32(0,0x04034b50,true);a.setUint16(4,20,true);a.setUint16(6,0x800,true);a.setUint16(12,33,true);
    a.setUint32(14,crc,true);a.setUint32(18,body.length,true);a.setUint32(22,body.length,true);a.setUint16(26,filename.length,true);
    c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x800,true);c.setUint16(14,33,true);
    c.setUint32(16,crc,true);c.setUint32(20,body.length,true);c.setUint32(24,body.length,true);c.setUint16(28,filename.length,true);c.setUint32(42,offset,true);
    chunks.push(a.buffer,filename,body);central.push(c.buffer,filename);offset+=30+filename.length+body.length;dir+=46+filename.length;
    if(offset>60000000)throw Error("El ZIP supera los 60 MB.");
  }
  const end=new DataView(new ArrayBuffer(22));end.setUint32(0,0x06054b50,true);end.setUint16(8,entries.length,true);end.setUint16(10,entries.length,true);end.setUint32(12,dir,true);end.setUint32(16,offset,true);
  return new Blob([...chunks,...central,end.buffer],{type:"application/zip"});
}
const dVendors={yaml:["vendor/yaml.js","DYaml"],schema:["vendor/schema.js","DSchema"],excel:["vendor/exceljs.min.js","ExcelJS"]};
const dBaseURL=typeof document!=="undefined"?new URL(".",document.currentScript.src):new URL(".",self.location.href);
const dLibraryCache=new Map();
function dLibrary(name){
  const [path,key]=dVendors[name];
  if(globalThis[key])return Promise.resolve(globalThis[key]);
  if(!dLibraryCache.has(name)){
    dLibraryCache.set(name,new Promise((resolve,reject)=>{
      const url=new URL(path+"?v=datos-1",dBaseURL).href;
      if(typeof importScripts==="function"){
        try{importScripts(url);if(!globalThis[key])throw Error();resolve(globalThis[key]);}
        catch{reject(Error("No se pudo cargar el módulo local de "+name+"."));}
      }else{
        const script=document.createElement("script");script.src=url;
        script.onload=()=>globalThis[key]?resolve(globalThis[key]):reject(Error("No se pudo iniciar "+name+"."));
        script.onerror=()=>reject(Error("No se pudo cargar el módulo local de "+name+"."));
        document.head.append(script);
      }
    }));
  }
  return dLibraryCache.get(name);
}
