"use strict";

const D_SAMPLE="id;nombre;region;importe;fecha\n001;Ana;Norte;12,50;31/12/2026\n002;Leo;Sur;8,00;03/04/2026\n003;Inés;Norte;;01/02/2026\n004;Noa;Sur;1.234,50;20/05/2026";
const dCSV=(fields,run,example={},opts={})=>({
  fields:[...dIn(),...fields,...(opts.output===false?[]:dOut())],
  example:{source:D_SAMPLE,...example},run,...opts
});
const dTableOf=(headers,rows,base={})=>({...base,headers,rows});
function dInspect(t){
  const delim={",":"coma",";":"punto y coma","\t":"tabulador","|":"barra"}[t.delimiter];
  return dCount(t.rows.length)+" filas de datos · "+t.headers.length+" columnas · Separador: "+delim+".";
}
DT["visor-csv"]=dCSV([],v=>{
  const t=dSource(v),summary=dInspect(t);
  return {...dMetrics(summary,t.issues,t.uneven?[dCount(t.uneven)+" filas tienen un número distinto de celdas."]:[]),table:t,
    files:[dOutput("informe-csv.json",dJson({filas:t.rows.length,columnas:t.headers,delimitador:t.delimiter,filasIrregulares:t.uneven,avisos:t.issues}),"application/json")]};
},{source:D_SAMPLE+"\n005;Eva;Este"},{output:false});
DT["editor-csv-tsv"]=dCSV([dSelect("fileType","Tipo de archivo de salida",["CSV","TSV"])],v=>{
  const table=dSource(v);
  return dEditorResult(table,v);
},{},{editor:true});
function dEditorResult(table,v){
  const tsv=v.fileType==="TSV",options=tsv?{...v,outputSep:"Tabulador"}:v;
  return {summary:dCount(table.rows.length)+" filas · "+table.headers.length+" columnas. Pulsa en una celda para editarla.",
    table,issues:table.issues||[],files:[dOutput("tabla-editada."+(tsv?"tsv":"csv"),dCsv(table.headers,table.rows,options,v.header),tsv?"text/tab-separated-values":"text/csv")]};
}
DT["csv-a-markdown"]=dCSV([dArea("align","Alineación por columna (izquierda, centro, derecha)","izquierda, izquierda, izquierda, derecha")],v=>{
  const table=dSource(v),align=dList(v.align),cell=s=>dEscape(s).replace(/\\/g,"\\\\").replace(/\|/g,"\\|").replace(/\n/g,"<br>");
  if(align.some(x=>!["izquierda","centro","derecha"].includes(x)))throw Error("Usa izquierda, centro o derecha para cada columna.");
  const line=r=>"| "+r.map(cell).join(" | ")+" |";
  const output=[line(table.headers),"| "+table.headers.map((_,i)=>({"izquierda":":---","centro":":---:","derecha":"---:"})[align[i]]||"---").join(" | ")+" |",...table.rows.map(line)].join("\n");
  return {summary:dInspect(table),table,issues:table.issues,files:[dOutput("tabla.md",output,"text/markdown")]};
},{},{output:false});
DT["csv-a-html"]=dCSV([dText("caption","Título visible de la tabla","Listado de datos"),dText("className","Clases CSS opcionales"),dCheck("complete","Exportar documento HTML completo",true)],v=>{
  const table=dSource(v),tag=(name,text,attr="")=>"<"+name+attr+">"+dEscape(text)+"</"+name+">";
  const fragment="<table"+(v.className.trim()?' class="'+dEscape(v.className.trim())+'"':"")+">\n"+
    (v.caption?tag("caption",v.caption)+"\n":"")+"<thead><tr>"+table.headers.map(h=>tag("th",h,' scope="col"')).join("")+"</tr></thead>\n<tbody>\n"+
    table.rows.map(row=>"<tr>"+row.map(c=>tag("td",c)).join("")+"</tr>").join("\n")+"\n</tbody>\n</table>";
  const result=v.complete?'<!doctype html>\n<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+dEscape(v.caption||"Tabla de datos")+"</title></head><body>\n"+fragment+"\n</body></html>":fragment;
  return {summary:dInspect(table),table,issues:table.issues,files:[dOutput("tabla.html",result,"text/html")]};
},{},{output:false});
DT["texto-a-csv"]={
  fields:[dFile("source","Abrir texto",".txt,.csv,text/plain"),dArea("source","Pega el texto que quieres separar"),
    dSelect("split","Separar por",["Espacios consecutivos","Delimitador","Posiciones fijas"]),dText("separator","Delimitador",";"),dText("positions","Posiciones de corte, por ejemplo 5, 12","5,12"),
    dCheck("trim","Quitar espacios de los bordes",true),dCheck("header","La primera fila contiene encabezados",true),...dOut()],
  example:{source:"Código  Artículo     Cantidad\n001     Cajas        24\n002     Etiquetas    18\n003     Carpetas"},
  run(v){
    if(!v.source.trim())throw Error("Pega el texto que quieres convertir.");
    const positions=v.split==="Posiciones fijas"?dPositions(v.positions):null;
    const input=dNL(v.source).split("\n");
    let count=0,width=0;
    const split=[];
    for(const [i,line] of input.entries()){
      if(!line.trim())continue;
      const cells=positions?dFixed(line,positions):v.split==="Delimitador"?dSplit(line,v.separator,500):line.trim().split(/(?:\t+| {2,})/);
      width=Math.max(width,cells.length);dBoundRows(++count,width);split.push({i,cells});
    }
    if(!split.length)throw Error("No se encontraron filas.");
    const expected=split[0].cells.length,issues=[];
    const rows=split.map(({cells,i})=>{
      if(cells.length!==expected&&issues.length<1000)issues.push(["Línea "+(i+1),cells.length+" celdas en vez de "+expected+"."]);
      return Array.from({length:width},(_,j)=>v.trim?(cells[j]||"").trim():cells[j]||"");
    });
    const headers=dHeaders(v.header?rows.shift():[],width);
    return dResult({headers,rows,issues},v,"texto-a-csv");
  }
};
DT["seleccionar-columnas-csv"]=dCSV([dArea("columns","Una columna por línea. Opcional: nombre → nuevo nombre"),dFile("config","Cargar configuración de columnas",".json,application/json")],v=>{
  const t=dSource(v),entries=v.columns.split("\n").map(x=>x.trim()).filter(Boolean);
  const selected=entries.map(line=>{
    const [from,...rest]=line.split("→");
    const i=dColumn(t.headers,from);
    return [i,rest.join("→").trim()||t.headers[i]];
  });
  if(!selected.length)throw Error("Indica qué columnas quieres conservar.");
  if(selected.length>500||new Set(selected.map(x=>x[0])).size!==selected.length)throw Error("Selecciona cada columna una sola vez.");
  const access=selected.map(([i])=>i);
  const table=dTableOf(dHeaders(selected.map(([,name])=>name),selected.length),t.rows.map(r=>access.map(i=>r[i])),t);
  const config=dOutput("seleccion-columnas.json",dJson({version:1,columns:v.columns}),"application/json");
  return dResult(table,v,"columnas-seleccionadas",null,[],[config]);
},{columns:"id\nimporte → total\nregion"},{loadConfig:true});
DT["dividir-columna-csv"]=dCSV([dText("column","Columna que quieres dividir","codigo"),dSelect("method","Método",["Delimitador","Posiciones fijas"]),dText("separator","Delimitador","-"),
  dText("positions","Posiciones de corte","2,5"),dNum("max","Número máximo de cortes (0 = sin límite)",0,0,499),dText("names","Nombres nuevos, separados por coma","pais,region,numero"),
  dCheck("trim","Quitar espacios",true),dCheck("keep","Conservar la columna original",true)],v=>{
  const t=dSource(v),k=dColumn(t.headers,v.column),pos=v.method==="Posiciones fijas"?dPositions(v.positions):null;
  let n=1;
  const newNames=dList(v.names);
  const parts=t.rows.map(row=>{
    const out=pos?dFixed(row[k],pos):dSplit(row[k],v.separator,v.max||500);
    n=Math.max(n,out.length);if(n>500)throw Error("La división supera 500 columnas.");
    return v.trim?out.map(x=>x.trim()):out;
  });
  const base=t.headers.filter((_,i)=>v.keep||i!==k),width=base.length+n;dBoundRows(t.rows.length,width);
  const headers=dHeaders([...base,...Array.from({length:n},(_,i)=>newNames[i]||t.headers[k]+"_"+(i+1))],width);
  const rows=t.rows.map((r,i)=>[...r.filter((_,j)=>v.keep||j!==k),...Array.from({length:n},(_,j)=>parts[i][j]||"")]);
  return dResult(dTableOf(headers,rows,t),v,"columna-dividida");
},{source:"id;codigo\n1;ES-25-001\n2;PT-17-002"});
DT["combinar-columnas-csv"]=dCSV([dText("template","Plantilla con campos entre llaves","{nombre} {apellido}"),dText("column","Nombre de la columna nueva","nombre_completo"),
  dText("empty","Texto para valores vacíos"),dCheck("trim","Condensar espacios de la salida",true),dCheck("keep","Conservar las columnas originales",true)],v=>{
  const t=dSource(v),keys=new Map();
  for(const m of v.template.matchAll(/\{([^{}]+)\}/g))keys.set(m[1],dColumn(t.headers,m[1]));
  if(!keys.size)throw Error("Incluye al menos una columna entre llaves.");
  const used=new Set(keys.values()),indexes=t.headers.map((_,i)=>i).filter(i=>v.keep||!used.has(i)),width=indexes.length+1;
  dBoundRows(t.rows.length,width);
  const headers=dHeaders([...indexes.map(i=>t.headers[i]),v.column||"combinada"],width);
  const rows=t.rows.map(r=>{
    const value=v.template.replace(/\{([^{}]+)\}/g,(_,k)=>r[keys.get(k)]||v.empty);
    return [...indexes.map(i=>r[i]),v.trim?value.replace(/\s+/g," ").trim():value];
  });
  return dResult(dTableOf(headers,rows,t),v,"columnas-combinadas");
},{source:"nombre;apellido;ciudad\nAna;Martín;León\nLeo;Pérez;Madrid"});
DT["transponer-csv"]=dCSV([dCheck("include","Incluir los encabezados en la matriz",true),dCheck("useFirst","Usar la primera fila resultante como encabezados")],v=>{
  const t=dSource(v),matrix=v.include?[t.headers,...t.rows]:t.rows;
  if(!matrix.length)throw Error("No hay filas que transponer.");
  dBoundRows(t.headers.length,matrix.length);
  const transposed=t.headers.map((_,i)=>matrix.map(r=>r[i]));
  const headers=dHeaders(v.useFirst?transposed.shift():[],matrix.length),table=dTableOf(headers,transposed,t);
  const result=dResult(table,v,"tabla-transpuesta",`${matrix.length} × ${t.headers.length} → ${t.headers.length} × ${matrix.length}.`);
  result.files=[dCsvOut(table,v,"tabla-transpuesta",v.useFirst)];
  return result;
},{source:"Enero;Febrero;Marzo\n30;20;15"});
DT["tabla-ancha-a-larga"]=dCSV([dText("keep","Columnas identificadoras","region"),dText("measure","Columnas a convertir (vacío = las demás)"),
  dText("key","Nombre de la columna de medidas","mes"),dText("value","Nombre de la columna de valores","valor"),dCheck("omit","Omitir celdas vacías")],v=>{
  const t=dSource(v),keep=v.keep.trim()?dColumns(t.headers,v.keep):[],ids=new Set(keep);
  const value=(v.measure.trim()?dColumns(t.headers,v.measure):t.headers.map((_,i)=>i)).filter(i=>!ids.has(i));
  if(!value.length)throw Error("Selecciona al menos una columna para convertir en filas.");
  dBoundRows(t.rows.length*value.length,keep.length+2);
  const rows=[];
  for(const r of t.rows)for(const i of value){if(!v.omit||r[i].trim())rows.push([...keep.map(k=>r[k]),t.headers[i],r[i]]);}
  return dResult(dTableOf(dHeaders([...keep.map(i=>t.headers[i]),v.key,v.value],keep.length+2),rows,t),v,"tabla-larga",t.rows.length+" filas de entrada → "+rows.length+" filas de salida.");
},{source:"region;Enero;Febrero;Marzo\nNorte;20;30;40\nSur;10;15;25"});
const dSecond=[dCSVFile("second","Abrir segundo CSV"),dCsvSource("second","Pega o edita el segundo CSV"),dInputSep("secondSep","Separador del segundo CSV"),dCheck("secondHeader","La segunda tabla tiene encabezados",true)];
const dKeyFields=[dText("leftKey","Claves de la primera tabla, separadas por coma","id"),dText("rightKey","Claves de la segunda tabla, separadas por coma","id"),
  dCheck("fold","Ignorar mayúsculas en las claves"),dCheck("trim","Quitar espacios en las claves",true)];
function dKey(row,indexes,v){
  return JSON.stringify(indexes.map(i=>{const s=v.trim?row[i].trim():row[i];return v.fold?s.toLocaleLowerCase("es"):s;}));
}
function dIndex(rows,keys,v){
  const index=new Map();
  for(const [i,row] of rows.entries()){const key=dKey(row,keys,v);if(!index.has(key))index.set(key,[]);index.get(key).push({i,row});}
  return index;
}
function dPair(v){
  const a=dSource(v),b=dTable(v.second,v.secondSep,v.secondHeader),left=dColumns(a.headers,v.leftKey),right=dColumns(b.headers,v.rightKey);
  if(left.length!==right.length)throw Error("Las dos tablas deben tener el mismo número de columnas clave.");
  const ai=dIndex(a.rows,left,v),bi=dIndex(b.rows,right,v);
  const issues=[...a.issues.map(([loc,msg])=>["Primera tabla · "+loc,msg]),...b.issues.map(([loc,msg])=>["Segunda tabla · "+loc,msg])].slice(0,1000);
  const duplicates=(m,side)=>[...m].filter(([,rows])=>rows.length>1).map(([k,rows])=>[side,k,rows.length]);
  return {a,b,left,right,ai,bi,issues,duplicateRows:[...duplicates(ai,"Primera"),...duplicates(bi,"Segunda")]};
}
DT["cruzar-csv-por-columna"]=dCSV([...dSecond,...dKeyFields,dSelect("mode","Tipo de unión",["Interior","Izquierda","Derecha","Completa"]),
  dSelect("duplicates","Si una clave se repite",["Combinar todas las coincidencias","Solo primera coincidencia de cada tabla","Pedir claves únicas"])],v=>{
  const {a,b,ai,bi,right,left,issues,duplicateRows}=dPair(v);
  if(v.duplicates==="Pedir claves únicas"&&duplicateRows.length)throw Error("Hay claves repetidas. Cambia la regla o elimina duplicados de las tablas.");
  const unique=v.duplicates==="Solo primera coincidencia de cada tabla",width=a.headers.length+b.headers.length;
  const headers=dHeaders([...a.headers,...b.headers.map(h=>a.headers.includes(h)?"segunda_"+h:h)],width),unmatched=[],rows=[];
  const keys=new Set([...ai.keys(),...bi.keys()]),emptyA=Array(a.headers.length).fill(""),emptyB=Array(b.headers.length).fill("");
  let matches=0;
  for(const key of keys){
    const X=ai.get(key)||[],Y=bi.get(key)||[];
    const x=unique?X.slice(0,1):X,y=unique?Y.slice(0,1):Y;
    if(!x.length||!y.length)unmatched.push([x.length?"Primera":"Segunda",key,x.length||y.length]);
    if(x.length&&y.length){
      dBoundRows(rows.length+x.length*y.length,width);
      for(const k of x)for(const p of y){rows.push([...k.row,...p.row]);matches++;}
    }else if(x.length&&["Izquierda","Completa"].includes(v.mode)){
      dBoundRows(rows.length+x.length,width);
      for(const k of x)rows.push([...k.row,...emptyB]);
    }else if(y.length&&["Derecha","Completa"].includes(v.mode)){
      dBoundRows(rows.length+y.length,width);
      for(const p of y)rows.push([...emptyA,...p.row]);
    }
  }
  const diagnostics=dOutput("informe-cruce.json",dJson({sinPareja:unmatched,duplicados:duplicateRows}),"application/json");
  return dResult({headers,rows,issues},v,"tablas-cruzadas",`${dCount(matches)} filas combinadas · ${dCount(unmatched.length)} claves sin pareja · ${dCount(duplicateRows.length)} claves repetidas.`,[],[diagnostics]);
},{source:"id;pedido;importe\n01;A01;14\n02;A02;20\n04;A04;50",second:"id;cliente\n01;Ana\n02;Leo\n03;Eva",mode:"Completa"});
DT["eliminar-duplicados-csv"]=dCSV([dText("columns","Columnas clave (vacío = fila completa)"),dSelect("keep","Conservar",["Primera aparición","Última aparición"]),dCheck("fold","Ignorar mayúsculas"),dCheck("trim","Quitar espacios al comparar",true)],v=>{
  const t=dSource(v),keys=dColumns(t.headers,v.columns,true),map=dIndex(t.rows,keys,v),indexes=new Set();
  for(const list of map.values())indexes.add(v.keep==="Última aparición"?list.at(-1).i:list[0].i);
  const rows=[],discarded=[];
  t.rows.forEach((row,i)=>(indexes.has(i)?rows:discarded).push(row));
  return dResult(dTableOf(t.headers,rows,t),v,"sin-duplicados",dCount(rows.length)+" filas conservadas · "+dCount(discarded.length)+" descartadas.",[],[dCsvOut({headers:t.headers,rows:discarded},v,"duplicados-descartados")]);
},{source:"correo;nombre\na@ejemplo.test;Ana\na@ejemplo.test;Ana Martín\nb@ejemplo.test;Leo",columns:"correo"});
const dDateOptions=["ISO (AAAA-MM-DD)","DD/MM/AAAA","MM/DD/AAAA"];
DT["normalizar-fechas-csv"]=dCSV([dText("columns","Columnas de fecha","fecha"),dSelect("from","Formato de origen",["Detectar",...dDateOptions]),dSelect("to","Formato de salida",dDateOptions)],v=>{
  const t=dSource(v),selected=dColumns(t.headers,v.columns),issues=[...t.issues];let changed=0,invalid=0;
  const rows=t.rows.map((r,i)=>{
    const out=r.slice();
    for(const j of selected)if(r[j].trim()){
      const date=dSimpleDate(r[j],v.from);
      if(!date||date.ambiguous){invalid++;if(issues.length<1000)issues.push(["Fila "+(i+1)+" · "+t.headers[j],(date?.ambiguous?"Fecha ambigua: ":"Fecha inválida: ")+r[j]]);continue;}
      const {y,m,d}=date;
      out[j]=v.to===dDateOptions[0]?`${y}-${m}-${d}`:v.to===dDateOptions[1]?`${d}/${m}/${y}`:`${m}/${d}/${y}`;
      if(out[j]!==r[j])changed++;
    }
    return out;
  });
  return dResult({...t,rows,issues},v,"fechas-normalizadas",dCount(changed)+" celdas modificadas · "+dCount(invalid)+" sin convertir.");
});
DT["convertir-decimales-csv"]=dCSV([dText("columns","Columnas numéricas","importe"),dSelect("from","Decimal de origen",["Coma decimal","Punto decimal"]),dSelect("to","Decimal de salida",["Punto decimal","Coma decimal"]),
  dCheck("preserve","Conservar números con ceros iniciales como texto",true)],v=>{
  const t=dSource(v),selected=dColumns(t.headers,v.columns),issues=[...t.issues];let changed=0,invalid=0,kept=0;
  const rows=t.rows.map((r,i)=>{
    const out=r.slice();
    for(const j of selected)if(r[j].trim()){
      const n=dNumberFormat(r[j],v.from);
      if(!n){invalid++;if(issues.length<1000)issues.push(["Fila "+(i+1)+" · "+t.headers[j],"Número inválido: "+r[j]]);continue;}
      if(n.leadingZeros&&v.preserve){kept++;continue;}
      out[j]=v.to==="Coma decimal"?n.text.replace(".",","):n.text;
      if(out[j]!==r[j])changed++;
    }
    return out;
  });
  return dResult({...t,rows,issues},v,"decimales-normalizados",dCount(changed)+" convertidas · "+dCount(kept)+" con ceros conservados · "+dCount(invalid)+" inválidas.");
});
DT["rellenar-celdas-vacias-csv"]=dCSV([dText("columns","Columnas (vacío = todas)","importe"),dSelect("mode","Rellenar con",["Valor fijo","Valor anterior","Promedio","Mediana","Moda"]),
  dText("value","Valor fijo","0"),dCheck("trim","Tratar espacios como vacío",true),dDecimalMode()],v=>{
  const t=dSource(v),selected=dColumns(t.headers,v.columns,true),rows=t.rows.map(r=>r.slice()),issues=[...t.issues];
  const empty=s=>v.trim?!s.trim():!s,stats=[],before=v.mode==="Valor anterior";
  let changed=0;
  for(const j of selected){
    const seen=rows.map(r=>r[j]).filter(s=>!empty(s));
    let pick=v.mode==="Valor fijo"?v.value:null,count=0;
    if(v.mode==="Promedio"||v.mode==="Mediana"){
      const data=seen.map(s=>dNumberVal(s,v.decimal)).filter(x=>x!==null);
      if(data.length){
        data.sort((a,b)=>a-b);const i=data.length>>1;
        const value=v.mode==="Mediana"?(data.length%2?data[i]:(data[i-1]+data[i])/2):data.reduce((s,n)=>s+n,0)/data.length;
        if(!Number.isFinite(value))throw Error("El cálculo excede el tamaño de un número finito.");
        pick=String(value);if(v.decimal==="Coma decimal")pick=pick.replace(".",",");
      }
    }else if(v.mode==="Moda"&&seen.length){
      const freq=new Map();let best=0;
      for(const s of seen){const n=(freq.get(s)||0)+1;freq.set(s,n);if(n>best){best=n;pick=s;}}
    }
    if(pick===null&&!before)issues.push([t.headers[j],"No hay valores válidos para calcular el relleno."]);
    for(const row of rows){
      if(empty(row[j])){if(pick!==null&&row[j]!==pick){row[j]=pick;count++;}}
      else if(before)pick=row[j];
    }
    changed+=count;stats.push(t.headers[j]+": "+count);
  }
  return dResult({...t,rows,issues},v,"celdas-rellenadas",dCount(changed)+" celdas rellenadas.",stats.slice(0,60));
},{decimal:"Coma decimal"});
DT["tabla-dinamica-csv"]=dCSV([dText("rowKey","Columnas que agrupan las filas","region"),dText("columnKey","Columna que agrupa las columnas","trimestre"),
  dText("measure","Columna de valores","importe"),dSelect("op","Cálculo",["Suma","Recuento","Promedio","Mínimo","Máximo"]),dDecimalMode(),dCheck("totals","Incluir totales",true)],v=>{
  const t=dSource(v),rowKeys=dColumns(t.headers,v.rowKey),column=v.columnKey.trim()?dColumn(t.headers,v.columnKey):null,measure=v.op==="Recuento"?null:dColumn(t.headers,v.measure);
  const groups=new Map(),columns=new Set(),totals=new Map(),all={n:0,sum:0,min:Infinity,max:-Infinity};
  const make=()=>({n:0,sum:0,min:Infinity,max:-Infinity});
  function add(o,x){o.n++;o.sum+=x;o.min=Math.min(o.min,x);o.max=Math.max(o.max,x);}
  let invalid=0;
  for(const r of t.rows){
    const col=column===null?v.op:r[column]||"(vacío)",parts=rowKeys.map(i=>r[i]),key=JSON.stringify(parts);
    columns.add(col);
    if(columns.size+rowKeys.length+Number(v.totals&&column!==null)>500)throw Error("Hay demasiados grupos de columnas.");
    if(!groups.has(key))groups.set(key,{parts,values:new Map(),total:make()});
    const row=groups.get(key),n=measure===null?1:dNumberVal(r[measure],v.decimal);
    if(n===null){invalid++;continue;}
    if(!row.values.has(col))row.values.set(col,make());
    if(!totals.has(col))totals.set(col,make());
    add(row.values.get(col),n);add(row.total,n);add(totals.get(col),n);add(all,n);
  }
  const labels=[...columns],totalColumn=v.totals&&column!==null;
  dBoundRows(groups.size+Number(v.totals),rowKeys.length+labels.length+Number(totalColumn));
  function read(o){
    if(!o?.n)return "";
    const x=({Suma:o.sum,Recuento:o.n,Promedio:o.sum/o.n,Mínimo:o.min,Máximo:o.max})[v.op];
    if(!Number.isFinite(x))throw Error("El resultado contiene un número fuera del rango admitido.");
    return x;
  }
  const rows=[...groups.values()].map(g=>[...g.parts,...labels.map(k=>read(g.values.get(k))),...(totalColumn?[read(g.total)]:[])]);
  if(v.totals)rows.push(["Total",...rowKeys.slice(1).map(()=>""),...labels.map(k=>read(totals.get(k))),...(totalColumn?[read(all)]:[])]);
  const cols=[...rowKeys.map(i=>t.headers[i]),...labels,...(totalColumn?["Total"]:[])];
  return dResult(dTableOf(dHeaders(cols,cols.length),rows,t),v,"tabla-dinamica",groups.size+" grupos de filas · "+labels.length+" grupos de columnas.",invalid?[dCount(invalid)+" registros sin valor numérico."]:[]);
},{source:"region;trimestre;importe\nNorte;T1;30\nNorte;T2;40\nSur;T1;20\nSur;T1;15"});
DT["comparar-csv"]=dCSV([...dSecond,...dKeyFields,dText("columns","Columnas comunes a comparar (vacío = todas)"),dSelect("duplicates","Si una clave se repite",["Pedir claves únicas","Comparar solo la primera aparición"])],v=>{
  const {a,b,left,ai,bi,issues,duplicateRows}=dPair(v);
  if(duplicateRows.length&&v.duplicates==="Pedir claves únicas")throw Error("Hay claves duplicadas. Elige cómo tratarlas antes de comparar.");
  const leftSet=new Set(left),common=v.columns.trim()?dColumns(a.headers,v.columns).map(i=>a.headers[i]):a.headers.filter(h=>b.headers.includes(h)&&!leftSet.has(a.headers.indexOf(h)));
  const indices=common.map(h=>[dColumn(a.headers,h),dColumn(b.headers,h),h]);
  const headers=["Estado","Clave","Columna","Anterior","Nuevo"],rows=[];
  const counters={Añadido:0,Eliminado:0,Modificado:0};
  const push=row=>{dBoundRows(rows.length+1,5);rows.push(row);};
  for(const key of new Set([...ai.keys(),...bi.keys()])){
    const x=ai.get(key)?.[0].row,y=bi.get(key)?.[0].row;
    if(!x||!y){
      const state=x?"Eliminado":"Añadido";counters[state]++;
      const detail=dJson(Object.fromEntries((x?a.headers:b.headers).map((h,i)=>[h,(x||y)[i]])),0);
      push([state,key,"",x?detail:"",y?detail:""]);continue;
    }
    let changed=false;
    for(const [i,j,h] of indices)if(x[i]!==y[j]){push(["Modificado",key,h,x[i],y[j]]);changed=true;}
    if(changed)counters.Modificado++;
  }
  const leftOnly=a.headers.filter(h=>!b.headers.includes(h)),rightOnly=b.headers.filter(h=>!a.headers.includes(h));
  const warnings=[dQuoteList("Solo en la primera tabla",leftOnly),dQuoteList("Solo en la segunda tabla",rightOnly),duplicateRows.length?duplicateRows.length+" claves repetidas: se usó la primera fila.":""].filter(Boolean);
  return dResult({headers,rows,issues},v,"diferencias",`${counters.Añadido} añadidos · ${counters.Eliminado} eliminados · ${counters.Modificado} registros modificados.`,warnings,
    [dOutput("diferencias.json",dJson({resumen:counters,soloPrimera:leftOnly,soloSegunda:rightOnly,diferencias:rows}),"application/json")]);
},{source:"id;producto;precio\n01;Lápiz;1.20\n02;Papel;3.00",second:"id;producto;precio\n01;Lápiz;1.50\n03;Goma;0.90"});
