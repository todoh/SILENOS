"use strict";

function dTypeMap(table,config){
  const modes=new Map();
  for(const line of config.split("\n").map(x=>x.trim()).filter(Boolean)){
    const tokens=line.split("=").map(x=>x.trim());
    if(tokens.length!==2||!["texto","numero","booleano"].includes(tokens[1]))throw Error("Indica un tipo por línea con la forma columna=texto, columna=numero o columna=booleano.");
    modes.set(dColumn(table.headers,tokens[0]),tokens[1]);
  }
  return modes;
}
DT["csv-a-json"]=dCSV([dSelect("mode","Tipos de datos",["Todo como texto","Detección conservadora","Tipos por columna"]),
  dArea("types","Tipos por columna, por ejemplo importe=numero","id=texto\nimporte=numero"),dDecimalMode(),dCheck("nulls","Convertir celdas vacías a null"),
  dNum("indent","Sangría JSON",2,0,8)],v=>{
  const t=dSource(v),modes=v.mode==="Tipos por columna"?dTypeMap(t,v.types):new Map(),issues=[...t.issues];
  let invalid=0,converted=0;
  function convert(value,i,j){
    if(!value.length&&v.nulls)return null;
    const s=value.trim(),mode=modes.get(j)||(v.mode==="Detección conservadora"?"auto":"texto");
    if(!s||mode==="texto")return value;
    if(mode==="booleano"||mode==="auto"){
      const normal=s.toLocaleLowerCase("es");
      if(["true","false","verdadero","falso","sí","si","no"].includes(normal)){
        converted++;return ["true","verdadero","sí","si"].includes(normal);
      }
    }
    if(mode==="numero"||mode==="auto"){
      const n=dNumberFormat(s,v.decimal),x=n?Number(n.text):NaN;
      const safe=Number.isFinite(x)&&(!Number.isInteger(x)||Number.isSafeInteger(x))&&n.text.replace(/[-+\.]/g,"").split(/[eE]/)[0].replace(/^0+/,"").replace(/0+$/,"").length<=16;
      if(safe&&(mode==="numero"||!n.leadingZeros&&!/[\s\u00a0\u202f]/u.test(s))){converted++;return x;}
    }
    if(mode!=="auto"){
      invalid++;if(issues.length<1000)issues.push(["Fila "+(i+1)+" · "+t.headers[j],"No se pudo convertir «"+value+"». Se conservó como texto."]);
    }
    return value;
  }
  const rows=t.rows.map((r,i)=>r.map((value,j)=>convert(value,i,j))),records=rows.map(row=>Object.fromEntries(t.headers.map((h,i)=>[h,row[i]])));
  return {...dMetrics(dCount(rows.length)+" registros JSON · "+dCount(converted)+" celdas convertidas"+(invalid?" · "+dCount(invalid)+" no convertidas":"")+".",issues),
    table:{headers:t.headers,rows},files:[dOutput("datos.json",dJson(records,v.indent),"application/json")]};
},{mode:"Tipos por columna",decimal:"Coma decimal"},{output:false});
const dJsonExample='{"pedidos":[{"id":"00125","cliente":{"nombre":"Ana","ciudad":"León"},"importe":12.5},{"id":"00126","cliente":{"nombre":"Leo","ciudad":"Soria"},"importe":21}]}';
const dArrays=["Conservar arrays como JSON","Numerar índices","Expandir en filas"];
DT["json-a-csv"]={
  fields:[dJsonFile(),dJsonSource(),dText("path","Ruta del array (por ejemplo pedidos o /pedidos)"),dText("columns","Campos a exportar (vacío = todos)"),
    dSelect("nested","Objetos y arrays anidados",["Conservar en una celda","Aplanar objetos","Numerar índices","Expandir en filas"]),...dOut()],
  example:{source:dJsonExample,path:"pedidos",nested:"Aplanar objetos"},
  run(v){
    const list=dJsonRows(dParseJSON(v.source),v.path),records=v.nested==="Conservar en una celda"?list:dFlatRows(list,v.nested);
    const t=dRecordsTable(records,v.columns);
    return dResult(t,v,"json-a-csv",dCount(records.length)+" registros · "+t.headers.length+" columnas.");
  }
};
DT["aplanar-json"]={
  fields:[dJsonFile(),dJsonSource(),dText("path","Ruta del array (opcional)"),dSelect("arrays","Tratamiento de arrays",dArrays),dSelect("sep","Separador en nombres de campos",[".","_","/"]),
    dSelect("format","Formato de salida",["JSON","CSV","JSON Lines"]),...dOut()],
  example:{source:'[{"id":7,"cliente":{"ciudad":"León"},"productos":[{"sku":"A01"},{"sku":"B02"}]}]',arrays:"Expandir en filas"},
  run(v){
    const raw=dParseJSON(v.source),list=v.path?dJsonRows(raw,v.path):Array.isArray(raw)?raw:[raw],records=dFlatRows(list,v.arrays,v.sep),t=dRecordsTable(records);
    const file=v.format==="CSV"?dCsvOut(t,v,"json-aplanado"):v.format==="JSON Lines"?dOutput("json-aplanado.jsonl",records.map(r=>dJson(r,0)).join("\n"),"application/x-ndjson"):
      dOutput("json-aplanado.json",dJson(records),"application/json");
    return {summary:dCount(list.length)+" registros → "+dCount(records.length)+" filas · "+t.headers.length+" campos.",table:t,files:[file]};
  }
};
DT["json-yaml"]={
  library:"yaml",
  fields:[dFile("source","Abrir JSON o YAML",".json,.yaml,.yml,.txt,text/plain,application/yaml,application/json"),dArea("source","Pega JSON o YAML"),
    dSelect("direction","Dirección",["YAML a JSON","JSON a YAML"]),dNum("indent","Sangría",2,1,8)],
  example:{source:"# Ajustes de la aplicación\nproyecto: SILENOS\nactivo: true\npuertos:\n  - 8080\n  - 8081\nlimite: null"},
  async run(v){
    if(!v.source.trim())throw Error("Carga o pega un archivo JSON o YAML.");
    if(v.source.length>2000000)throw Error("El texto supera los 2 millones de caracteres.");
    const yaml=await dLibrary("yaml");
    if(v.direction==="JSON a YAML"){
      const json=dParseJSON(v.source),output=yaml.stringify(json,{indent:Math.max(2,v.indent),lineWidth:0});
      return {summary:"Documento YAML generado.",files:[dOutput("datos.yaml",output,"application/yaml")]};
    }
    const docs=yaml.parseAllDocuments(v.source,{version:"1.2",prettyErrors:true,uniqueKeys:true});
    if(!docs.length)throw Error("El archivo YAML no contiene documentos.");
    const errors=docs.flatMap(d=>d.errors);
    if(errors.length)throw Error(errors.slice(0,3).map(e=>e.message).join("\n"));
    const warnings=[];
    if(docs.length>1)warnings.push("Cada documento YAML se incluyó como un elemento del array JSON.");
    if(docs.some(d=>d.comment||d.commentBefore||d.contents?.comment)||/(^|\n)\s*#|\s#/.test(v.source))warnings.push("Los comentarios de YAML se omiten en JSON.");
    for(const warning of docs.flatMap(d=>d.warnings).slice(0,30))warnings.push(warning.message);
    if(docs.some(d=>d.warnings.some(w=>w.code==="TAG_RESOLVE_FAILED")))throw Error("Hay etiquetas YAML que JSON no puede representar. Elimina o sustituye las etiquetas personalizadas.");
    let count=0;
    function plain(node,depth=0){
      if(++count>300000||depth>100)throw Error("El documento YAML es demasiado grande o profundo.");
      if(node instanceof Map){
        const object=dMap();
        for(const [key,value] of node){
          if(typeof key!=="string")throw Error("JSON requiere que las claves sean cadenas de texto. Pon entre comillas las claves no textuales.");
          object[key]=plain(value,depth+1);
        }
        return object;
      }
      if(Array.isArray(node))return node.map(x=>plain(x,depth+1));
      if(typeof node==="number"&&!Number.isFinite(node))throw Error("JSON no puede representar NaN o infinito.");
      return node;
    }
    const all=docs.map(d=>plain(d.toJS({maxAliasCount:50,mapAsMap:true})));
    return {summary:docs.length+" documentos convertidos.",warnings,files:[dOutput("datos.json",dJson(all.length===1?all[0]:all,v.indent),"application/json")]};
  }
};
DT["validador-json-schema"]={
  library:"schema",
  fields:[dJsonFile(),dJsonSource(),dJsonFile("schema","Abrir esquema JSON"),dJsonSource("schema","Pega el esquema JSON"),
    dSelect("draft","Versión del esquema",["Según $schema o 2020-12","2020-12","2019-09","Draft-07"]),dCheck("formats","Comprobar formatos como fecha, correo y URI",true)],
  example:{source:'[{"id":"A01","importe":12.5},{"importe":"pendiente"}]',schema:'{"type":"array","items":{"type":"object","required":["id","importe"],"properties":{"id":{"type":"string"},"importe":{"type":"number","minimum":0}},"additionalProperties":false}}'},
  async run(v){
    const data=dParseJSON(v.source,"Datos JSON"),schema=dParseJSON(v.schema,"Esquema JSON");
    if(!dPlainObject(schema)&&typeof schema!=="boolean")throw Error("El esquema debe ser un objeto JSON o un booleano.");
    const library=await dLibrary("schema");
    const declared=dPlainObject(schema)&&schema.$schema!==undefined?String(schema.$schema):"";
    const detected=declared.includes("2020-12/schema")?"2020-12":declared.includes("2019-09/schema")?"2019-09":declared.includes("draft-07/schema")?"Draft-07":"";
    if(declared&&!detected)throw Error("La versión declarada en $schema no está admitida. Usa 2020-12, 2019-09 o draft-07.");
    const draft=v.draft==="Según $schema o 2020-12"?detected||"2020-12":v.draft;
    if(detected&&detected!==draft)throw Error("La versión elegida difiere de la declaración $schema.");
    const validate=library.validator(draft,v.formats).compile(schema),valid=validate(data);
    const issues=(validate.errors||[]).slice(0,2000).map(e=>{
      const path=e.instancePath||"/";
      const suffix=e.keyword==="required"?" «"+e.params.missingProperty+"»":e.keyword==="additionalProperties"||e.keyword==="unevaluatedProperties"?" «"+(e.params.additionalProperty||e.params.unevaluatedProperty)+"»":"";
      const translated=({required:"Falta la propiedad obligatoria",additionalProperties:"Propiedad adicional no permitida",unevaluatedProperties:"Propiedad no permitida",type:"Tipo incorrecto",format:"Formato incorrecto",minimum:"Valor inferior al mínimo",maximum:"Valor superior al máximo",pattern:"No coincide con el patrón"})[e.keyword];
      return [path,(translated||e.message||e.keyword)+suffix+(e.keyword==="type"?" · se espera "+e.params.type:e.keyword==="format"?" · "+e.params.format:""),e.keyword,e.schemaPath];
    });
    const total=(validate.errors||[]).length;
    return {summary:valid?"JSON válido según el esquema "+draft+".":dCount(total)+" errores de validación · "+draft+".",
      table:{headers:["Ruta","Error","Regla","Ruta en el esquema"],rows:issues},warnings:total>issues.length?["El informe incluye los primeros 2000 errores."]:[],
      files:[dOutput("informe-json-schema.json",dJson({valido:valid,version:draft,totalErrores:total,errores:issues.map(([ruta,error,regla,esquema])=>({ruta,error,regla,esquema}))}),"application/json")]};
  }
};
const dFirstNames=["Aina","Leo","Inés","Noa","Hugo","Clara","Saúl","Vera","Lía","Eric","Nora","Izan","Alba","Lucas","Mara","Gabriel"];
const dLastNames=["Vega","Robles","Luna","Olmo","Vidal","Serra","Vela","Ríos","Campos","Aguilar","Mora","Salas","Arias","Sol","Cano","Lago"];
function dPRNG(seed){
  let hash=2166136261;
  for(const char of seed){hash^=char.codePointAt(0);hash=Math.imul(hash,16777619);}
  return ()=>{
    hash=(hash+0x6d2b79f5)|0;
    let t=Math.imul(hash^hash>>>15,1|hash);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296;
  };
}
function dFakeRules(spec){
  const rules=[],used=new Set();
  const types=new Set(["id","nombre","email","entero","decimal","booleano","fecha","lista","texto","uuid"]);
  for(const line of spec.split("\n").map(s=>s.trim()).filter(Boolean)){
    const [name,type,...rest]=line.split("|").map(x=>x.trim()),args=rest.join("|");
    if(!name||name.length>200||used.has(name)||!types.has(type))throw Error("Campo incorrecto o duplicado: "+line.slice(0,150)+". Usa columna | tipo | opciones.");
    if(args.length>1000)throw Error("Las opciones de cada campo admiten hasta 1000 caracteres.");
    used.add(name);let range;
    if(args&&["entero","decimal","fecha"].includes(type)){
      const tokens=args.split("..");
      if(type==="fecha"){
        if(tokens.length!==2||tokens.some(t=>!dSimpleDate(t,"ISO (AAAA-MM-DD)")))throw Error("Usa un rango de fechas AAAA-MM-DD..AAAA-MM-DD para "+name+".");
        range=tokens.map(t=>Date.parse(t+"T00:00:00Z")/86400000);
      }else{
        if(tokens.length!==2||tokens.some(t=>!t||!Number.isFinite(Number(t))))throw Error("Usa un rango mínimo..máximo para "+name+".");
        range=tokens.map(Number);
        if(type==="entero"){range=[Math.ceil(range[0]),Math.floor(range[1])];if(range.some(x=>!Number.isSafeInteger(x)))throw Error("El rango entero de "+name+" es demasiado grande.");}
      }
      if(range[0]>range[1]||!Number.isFinite(range[1]-range[0]))throw Error("El rango de "+name+" está invertido o es demasiado grande.");
    }
    if(type==="lista"&&!dList(args).length)throw Error("Añade elementos a la lista de "+name+".");
    rules.push({name,type,args,range});
  }
  if(!rules.length||rules.length>100)throw Error("Define de 1 a 100 columnas.");
  return rules;
}
DT["generador-datos-prueba"]={
  fields:[dArea("fields","Una columna por línea: nombre | tipo | opciones","id | id\nnombre | nombre\ncorreo | email\nimporte | decimal | 1..100\nfecha | fecha | 2025-01-01..2026-12-31\nregion | lista | Norte, Sur, Este, Oeste"),
    dNum("count","Filas",100,1,50000),dText("seed","Semilla reproducible","silenos-42"),dNum("missing","Celdas vacías (%)",0,0,90),...dOut()],
  example:{count:12},
  run(v){
    const fields=dFakeRules(v.fields);dBoundRows(v.count,fields.length);
    const rand=dPRNG(v.seed),integer=(a,b)=>a+Math.floor(rand()*(b-a+1)),one=list=>list[integer(0,list.length-1)];
    function fake(rule,i){
      if(v.missing&&rule.type!=="id"&&rand()*100<v.missing)return null;
      const {type,args}=rule;
      if(type==="id")return (args||"")+String(i+1);
      if(type==="nombre")return one(dFirstNames)+" "+one(dLastNames);
      if(type==="email")return "usuario-"+String(i+1).padStart(4,"0")+"@ejemplo.test";
      if(type==="booleano")return rand()<.5;
      if(type==="texto")return args||one(["Registro de prueba","Datos de muestra","Entrada simulada","Elemento ficticio"]);
      if(type==="lista")return one(dList(args));
      if(type==="uuid")return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,c=>(c==="x"?integer(0,15):integer(8,11)).toString(16));
      if(type==="fecha"){
        const [a,b]=rule.range||[20089,20818];
        return new Date(integer(a,b)*86400000).toISOString().slice(0,10);
      }
      const [a,b]=rule.range||[0,1000];
      return type==="entero"?integer(a,b):Math.round((a+rand()*(b-a))*100)/100;
    }
    const headers=fields.map(f=>f.name),rows=Array.from({length:v.count},(_,i)=>fields.map(f=>fake(f,i))),records=rows.map(row=>Object.fromEntries(headers.map((h,i)=>[h,row[i]])));
    return dResult({headers,rows},v,"datos-ficticios",dCount(v.count)+" registros reproducibles con la semilla «"+v.seed+"».",
      ["Tipos disponibles: id, nombre, email, entero, decimal, booleano, fecha, lista, texto y uuid."],
      [dOutput("datos-ficticios.json",dJson(records),"application/json"),dOutput("datos-ficticios.jsonl",records.map(r=>dJson(r,0)).join("\n"),"application/x-ndjson")]);
  }
};
const dBookExample=()=>({excelSample:true,range:""});
DT["excel-a-csv"]={
  library:"excel",
  fields:[dFile("workbook","Abrir archivo Excel XLSX",".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
    dSelect("sheet","Hoja a exportar",[]),dText("range","Rango opcional, por ejemplo A1:D40"),dCheck("all","Descargar todas las hojas en ZIP"),dCheck("formatted","Aplicar formatos numéricos comunes y ceros iniciales",true),...dOut()],
  example:dBookExample(),
  async run(v,progress){
    if(!v.workbook&&!v.excelSample)throw Error("Selecciona un archivo XLSX o prueba el ejemplo.");
    const Excel=await dLibrary("excel"),book=new Excel.Workbook();
    if(v.workbook){
      const raw=await v.workbook.arrayBuffer();dAssertXlsx(raw);
      progress?.(.25,"Abriendo hojas de cálculo…");
      await book.xlsx.load(raw);
    }else{
      const sales=book.addWorksheet("Ventas");sales.addRows([["Código","Producto","Cantidad","Importe"],[125,"Cuaderno",2,12.5],[126,"Lápiz",4,6]]);
      sales.getCell("A2").numFmt="00000";sales.getCell("A3").numFmt="00000";
      sales.getCell("D4").value={formula:"SUM(D2:D3)",result:18.5};
      book.addWorksheet("Inventario").addRows([["Artículo","Disponibles"],["Cuaderno",30],["Lápiz",80]]);
    }
    const sheets=book.worksheets,names=sheets.map(s=>s.name);
    if(!sheets.length)throw Error("El libro no contiene hojas.");
    const sheet=sheets.find(s=>s.name===v.sheet)||sheets[0],issues=[];
    function extract(s,selectedRange){
      const range=dXlsxRange(selectedRange,s),rows=[];
      const rowCount=Math.max(0,range.bottom-range.top+1),width=Math.max(0,range.right-range.left+1);
      dBoundRows(rowCount,width);
      for(let r=range.top;r<=range.bottom;r++){
        const line=s.findRow(r),row=[];
        for(let c=range.left;c<=range.right;c++){
          const cell=line?.findCell(c),value=cell?.value;
          if(value&&typeof value==="object"&&("formula" in value||"sharedFormula" in value)&&value.result===undefined&&issues.length<1000)
            issues.push([s.name+" · "+cell.address,"La fórmula carece de un resultado guardado."]);
          row.push(dExcelValue(cell,v.formatted));
        }
        rows.push(row);
      }
      return {headers:dHeaders([],width),rows};
    }
    const table=extract(sheet,v.range),file=dCsvOut(table,v,dFileStem(sheet.name),false),files=[file];
    if(v.all){
      if(sheets.length>100)throw Error("El ZIP admite hasta 100 hojas.");
      const entries=[];let cells=0;
      for(const [i,s] of sheets.entries()){
        const t=s===sheet&&!v.range?table:extract(s,"");
        cells+=t.headers.length*t.rows.length;
        if(cells>D_MAX_CELLS)throw Error("El conjunto supera los 2 millones de celdas.");
        entries.push(dCsvOut(t,v,String(i+1)+"-"+dFileStem(s.name),false));
        progress?.(.4+.55*(i+1)/sheets.length,"Preparando hojas…");
      }
      files.unshift(dOutput("hojas-de-excel.zip",await dZip(entries),"application/zip"));
    }
    return {summary:sheet.name+" · "+dCount(table.rows.length)+" filas · "+table.headers.length+" columnas · "+names.length+" hojas.",
      table,issues,files,choices:{sheet:{options:names,value:sheet.name}}};
  }
};
function dFileStem(value){return value.replace(/[\\/:*?"<>|\u0000-\u001f]/g,"-").trim().slice(0,90)||"hoja";}
function dAssertXlsx(raw){
  const v=new DataView(raw);
  if(v.byteLength<22||v.getUint32(0,true)!==0x04034b50)throw Error("El archivo no es un libro XLSX válido.");
  let end=v.byteLength-22;
  while(end>=Math.max(0,v.byteLength-65557)){
    if(v.getUint32(end,true)===0x06054b50&&end+22+v.getUint16(end+20,true)===v.byteLength)break;
    end--;
  }
  if(end<Math.max(0,v.byteLength-65557)||v.getUint16(end+4,true)||v.getUint16(end+6,true))throw Error("No se pudo leer el directorio del archivo XLSX.");
  const count=v.getUint16(end+10,true),size=v.getUint32(end+12,true);
  let offset=v.getUint32(end+16,true),total=0;
  const last=offset+size;
  if(count>2000||last>end)throw Error("El libro supera el límite de elementos ZIP.");
  const decoder=new TextDecoder();let workbook=false;
  for(let i=0;i<count;i++){
    if(offset+46>last||v.getUint32(offset,true)!==0x02014b50)throw Error("El archivo XLSX está incompleto.");
    const length=v.getUint16(offset+28,true),extra=v.getUint16(offset+30,true),comment=v.getUint16(offset+32,true);
    if(offset+46+length+extra+comment>last||v.getUint16(offset+8,true)&1)throw Error("Este libro no se puede abrir o está cifrado.");
    const name=decoder.decode(new Uint8Array(raw,offset+46,length));
    if(name==="xl/workbook.xml")workbook=true;
    const uncompressed=v.getUint32(offset+24,true);total+=uncompressed;
    if(total>120000000||uncompressed>35000000)throw Error("El libro supera el límite de tamaño al descomprimir.");
    offset+=46+length+extra+comment;
  }
  if(!workbook)throw Error("El archivo no contiene un libro XLSX.");
}
function dXlsxRange(value,sheet){
  if(!value.trim())return {top:1,left:1,bottom:sheet.rowCount,right:sheet.columnCount};
  const m=value.trim().toUpperCase().match(/^\$?([A-Z]{1,3})\$?([1-9]\d{0,6})(?:\s*:\s*\$?([A-Z]{1,3})\$?([1-9]\d{0,6}))?$/);
  if(!m)throw Error("Escribe un rango como A1:D40 o una celda como B2.");
  const col=s=>[...s].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0),left=col(m[1]),right=col(m[3]||m[1]),top=Number(m[2]),bottom=Number(m[4]||m[2]);
  if(left>right||top>bottom||right>16384||bottom>1048576)throw Error("El rango no es válido en Excel.");
  return {top,left,right,bottom};
}
function dExcelValue(cell,formatted){
  if(!cell)return "";
  let value=cell.value;
  if(value&&typeof value==="object"&&("formula" in value||"sharedFormula" in value))value=value.result;
  if(value===undefined||value===null)return "";
  if(value instanceof Date)return value.toISOString().replace(/T00:00:00\.000Z$/,"");
  if(typeof value==="object"){
    if(value.richText)return value.richText.map(t=>t.text).join("");
    if(value.hyperlink)return value.text||value.hyperlink;
    if(value.error)return value.error;
  }
  if(formatted&&typeof value==="number"&&cell.numFmt){
    const fmt=cell.numFmt.split(";")[0];
    if(/^0{2,25}$/.test(fmt)&&Number.isInteger(value)&&value>=0)return String(value).padStart(fmt.length,"0");
    const number=fmt.match(/^(#,##)?0(?:\.(0{1,15}))?(%)?$/);
    if(number){
      const digits=number[2]?.length||0;
      const output=new Intl.NumberFormat("en-US",{useGrouping:Boolean(number[1]),minimumFractionDigits:digits,maximumFractionDigits:digits}).format(number[3]?value*100:value);
      return output+(number[3]?"%":"");
    }
  }
  return value;
}
