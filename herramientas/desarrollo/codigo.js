import * as prettier from "prettier/standalone";
import {createTwoFilesPatch, diffLines, diffWordsWithSpace} from "diff";
import {area,select,field,result,bytes} from "./motor.js";

const indentation=select("Espacios por nivel","2",["2","4","8"]);
const yesNo = (label,sample="No") => select(label,sample,["No","Sí"]);
const language=select("Lenguaje","JavaScript",["JavaScript","TypeScript"]);
const parsers = {
  HTML:["html",()=>[import("prettier/plugins/html")],"html"],
  CSS:["css",()=>[import("prettier/plugins/postcss")],"css"],
  JavaScript:["babel",()=>[import("prettier/plugins/babel"),import("prettier/plugins/estree")],"js"],
  TypeScript:["typescript",()=>[import("prettier/plugins/typescript"),import("prettier/plugins/estree")],"ts"]
};
function compare(a,b,ignoreWhitespace=false) {
  const changes=diffLines(a,b,{ignoreWhitespace,maxEditLength:12000,timeout:650});
  if(!changes)throw Error("La comparación supera el límite de tiempo o de cambios. Prueba con fragmentos más pequeños.");
  return changes.map(({value,added,removed})=>({value,kind:added?"added":removed?"removed":"same"}));
}
function formatTool(label,sample,kind) {
  return {fields:{source:area(label,sample),indent:indentation,...(!kind?{lang:language,quotes:select("Comillas","Dobles",["Dobles","Simples"]),semi:yesNo("Punto y coma","Sí")}:{})},action:"Formatear",
    async run(v) {
      const [parser,load,ext]=parsers[kind||v.lang];
      const plugins=await Promise.all(load());
      const text=await prettier.format(v.source,{parser,plugins,tabWidth:+v.indent,htmlWhitespaceSensitivity:"strict",singleQuote:v.quotes==="Simples",semi:v.semi!=="No"});
      return result(text,"formateado."+ext,{diff:compare(v.source,text)});
    }};
}
export const codeTools={
  "formatear-json":{fields:{source:area("JSON",'{"proyecto":"SILENOS","publicado":true,"etiquetas":["web","CSS"]}',".json"),indent:indentation,mode:select("Salida","Indentado",["Indentado","Compacto"])},action:"Validar y formatear",
    async run(v) {
      const value=JSON.parse(v.source);
      const plugins=await Promise.all(parsers.JavaScript[1]());
      const pretty=await prettier.format(v.source,{parser:"json",plugins,tabWidth:+v.indent});
      const text=v.mode==="Compacto"?v.source.replace(/"(?:\\.|[^"\\])*"|[\u0020\t\r\n]+/g,match=>match[0]==='"'?match:""):pretty;
      return result(text,"formateado.json",{tree:value,hasTree:true,message:"JSON válido. Abre el árbol y selecciona una ruta para copiarla."});
    }},
  "formatear-html":formatTool("HTML",'<main><h1>Hola</h1><p>Una <strong>vista</strong> rápida.</p></main>',"HTML"),
  "formatear-css":formatTool("CSS",'.tarjeta{display:grid;gap:12px;color:#2457d6}@media(max-width:600px){.tarjeta{display:block}}',"CSS"),
  "formatear-javascript":formatTool("Código JavaScript o TypeScript",'const saludo=(nombre)=>{return "Hola, "+nombre};\nconsole.log(saludo("Nora"));'),
  "formatear-sql":{fields:{source:area("Consulta SQL","with activos as (select id, nombre from usuarios where activo=true) select * from activos order by nombre;"),dialect:select("Dialecto","sql",["sql","postgresql","mysql","sqlite","transactsql","bigquery","snowflake","plsql"]),indent:indentation},action:"Formatear SQL",
    async run(v){
      const {format}=await import("sql-formatter");
      return result(format(v.source,{language:v.dialect,tabWidth:+v.indent,keywordCase:"upper"}),"consulta.sql");
    }},
  "minificar-codigo":{fields:{source:area("Código fuente","const nombre = 'SILENOS';\nconsole.log(nombre);"),lang:select("Lenguaje","JavaScript",["JavaScript","CSS","HTML"])},action:"Minificar",
    async run(v) {
      const {minifySource}=await import("./minificacion.js");
      const [text,ext]=await minifySource(v.lang,v.source);
      const before=bytes(v.source).length, after=bytes(text).length;
      return result(text,"codigo.min."+ext,{message:before+" → "+after+" bytes · Ahorro: "+(before?((before-after)/before*100).toFixed(1):"0")+" %"});
    }},
  "comparar-codigo":{fields:{source:area("Original","const color = 'azul';\nconst ancho = 240;\n"),changed:area("Modificado","const color = 'verde';\nconst ancho = 240;\nconst activo = true;\n"),spaces:yesNo("Ignorar espacios"),view:select("Vista","En paralelo",["En paralelo","Unificada"])},action:"Comparar",
    run(v) {
      const options={ignoreWhitespace:v.spaces==="Sí",maxEditLength:12000};
      const diff=compare(v.source,v.changed,options.ignoreWhitespace);
      const patch=createTwoFilesPatch("original","modificado",v.source,v.changed,"","",{...options,timeout:650});
      if(patch===undefined)throw Error("No se pudo generar el parche. Prueba con fragmentos más pequeños.");
      return result(patch,"cambios.patch",{diff,parallel:v.view==="En paralelo",inline:diffWordsWithSpace,message:diff.every(chunk=>chunk.kind==="same")?"No hay diferencias con estas opciones.":"Cambios detectados. Puedes descargar el parche."});
    }},
  "probar-regex":{fields:{source:area("Texto de prueba","Pedido AB-104\nPedido CD-205\nSin referencia"),pattern:field("Expresión regular","(?<serie>[A-Z]{2})-(?<numero>\\d+)"),flags:field("Opciones: g i m s u v y d","g"),replacement:field("Reemplazo","$<numero> ($<serie>)")},action:"Buscar coincidencias",
    run(v) {
      return new Promise((resolve,reject)=>{
        const worker=new Worker(new URL("../regex-worker.js",location.href));
        const timer=setTimeout(()=>finish(Error("La expresión superó el límite de tiempo.")),1100);
        function finish(error,out){clearTimeout(timer);worker.terminate();if(error)reject(error);else resolve(result(out.replaced,"reemplazo.txt",{message:out.matches.length+" coincidencias"+(out.limited?" mostradas (límite alcanzado).":"."),matches:out.matches,original:v.source}));}
        worker.onmessage=({data})=>finish(data.error?Error(data.error):null,data);
        worker.onerror=()=>finish(Error("No se pudo ejecutar el analizador de expresiones."));
        worker.postMessage(v);
      });
    }}
};

