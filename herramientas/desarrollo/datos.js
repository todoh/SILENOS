import {decode,encode} from "he";
import {JSONPath} from "jsonpath-plus";
import {area,field,select,result,json,bytes,utf8,binary,base64,lines,webURL} from "./motor.js";

function params(text) {
  const values=new URLSearchParams();
  lines(text).filter(Boolean).forEach((line,i)=>{
    const at=line.indexOf("=");
    if(at<0) throw Error("Escribe nombre=valor en la línea "+(i+1)+".");
    values.append(line.slice(0,at),line.slice(at+1));
  });
  return values;
}
function tokenize(command) {
  const tokens=[];
  let token="", quote="", started=false;
  for(let i=0;i<command.length;i++){
    const c=command[i];
    if(c==="\\"&&quote!=="'"){
      const next=command[++i];
      if(next===undefined) throw Error("Barra invertida incompleta.");
      if(next==="\r"&&command[i+1]==="\n"){i++;continue;}
      if(next==="\n")continue;
      if(quote&& !['"','\\','$','\x60'].includes(next))token+="\\";
      token+=next;started=true;continue;
    }
    if(quote){if(c===quote)quote="";else token+=c;continue;}
    if(c==="'"||c==='"'){quote=c;started=true;continue;}
    if(/\s/.test(c)){if(started)tokens.push(token);token="";started=false;continue;}
    if(/[|;&<>]/.test(c))throw Error("Pega un solo comando y escribe los caracteres especiales entre comillas.");
    token+=c;started=true;
  }
  if(quote)throw Error("Falta cerrar una comilla.");
  if(started)tokens.push(token);
  return tokens;
}
function convertCurl(v) {
  const args=tokenize(v.source);
  if(!/^curl(?:\.exe)?$/i.test(args.shift()||""))throw Error("Empieza el comando con curl.");
  let target="", method="", body=[], get=false, jsonBody=false, follow=false;
  const headers=[];
  const setURL=value=>{if(target)throw Error("Solo se admite una URL por comando.");target=value;};
  for(let index=0;index<args.length;index++){
    let flag=args[index], inline;
    const eq=flag.indexOf("=");
    if(flag.startsWith("--")&&eq>=0){inline=flag.slice(eq+1);flag=flag.slice(0,eq);}
    if(/^-[XHdbu].+/.test(flag)){inline=flag.slice(2);flag=flag.slice(0,2);}
    const read=()=>{const value=inline??args[++index];if(value===undefined)throw Error("Falta el valor para "+flag+".");return value;};
    switch(flag){
      case "--url":setURL(read());break;
      case "-X":case "--request":method=read();break;
      case "-G":case "--get":get=true;break;
      case "-I":case "--head":method="HEAD";break;
      case "-L":case "--location":follow=true;break;
      case "-H":case "--header":{
        const value=read(), at=value.indexOf(":");
        if(at<1)throw Error("La cabecera debe tener el formato Nombre: valor.");
        headers.push([value.slice(0,at).trim(),value.slice(at+1).trim()]);break;
      }
      case "-b":case "--cookie":{
        const value=read();
        if(!value.includes("="))throw Error("Las cookies leídas desde archivos quedan fuera de la conversión.");
        headers.push(["Cookie",value]);break;
      }
      case "-u":case "--user":{
        const value=read();
        headers.push(["Authorization","Basic "+base64(bytes(value.includes(":")?value:value+":"))]);break;
      }
      case "-d":case "--data":case "--data-raw":case "--data-binary":case "--data-urlencode":case "--json":{
        const value=read();
        if(value.startsWith("@")&&flag!=="--data-raw")throw Error("Introduce un cuerpo en línea para convertirlo.");
        if(flag==="--json")jsonBody=true;
        const split=value.indexOf("=");
        body.push(flag==="--data-urlencode"?(split>=0?value.slice(0,split+1)+encodeURIComponent(value.slice(split+1)):encodeURIComponent(value)):value);break;
      }
      default:if(flag.startsWith("-"))throw Error("Opción de cURL incompatible: "+flag);setURL(flag);
    }
  }
  const url=webURL(target);
  let payload=body.join(jsonBody?"":"&");
  if(get&&payload){url.search+=(url.search?"&":"?")+payload;payload="";}
  if(body.length&&!get){
    if(!headers.some(([name])=>name.toLowerCase()==="content-type"))headers.push(["Content-Type",jsonBody?"application/json":"application/x-www-form-urlencoded"]);
    if(jsonBody&&!headers.some(([name])=>name.toLowerCase()==="accept"))headers.push(["Accept","application/json"]);
  }
  method=(method||(body.length&&!get?"POST":"GET")).toUpperCase();
  if(!/^[A-Z][A-Z0-9!#$%&'*+.^_|~-]*$/.test(method)||["CONNECT","TRACE","TRACK"].includes(method))throw Error("Método HTTP incompatible con fetch.");
  if(["GET","HEAD"].includes(method)&&body.length&&!get)throw Error("fetch no admite cuerpo con "+method+".");
  const sensitive=/authorization|cookie|(?:^|[-_])(?:key|token|secret)(?:$|[-_])/i;
  if(v.hide==="Sí"){
    headers.forEach(pair=>{if(sensitive.test(pair[0]))pair[1]="<credencial>";});
    const redact=query=>[...query].map(([key,value])=>[key,sensitive.test(key)?"<credencial>":value]);
    if([...url.searchParams.keys()].some(key=>sensitive.test(key)))url.search=new URLSearchParams(redact(url.searchParams)).toString();
    if(payload&&jsonBody){
      try{
        const redactJSON=value=>Array.isArray(value)?value.map(redactJSON):value&&typeof value==="object"?Object.fromEntries(Object.entries(value).map(([key,item])=>[key,sensitive.test(key)?"<credencial>":redactJSON(item)])):value;
        const parsed=JSON.parse(payload);
        const redacted=redactJSON(parsed);
        if(JSON.stringify(parsed)!==JSON.stringify(redacted))payload=JSON.stringify(redacted);
      }catch{throw Error("El cuerpo --json debe contener JSON válido para ocultar sus credenciales.");}
    }else if(payload&&headers.some(([name,value])=>name.toLowerCase()==="content-type"&&value.startsWith("application/x-www-form-urlencoded"))){
      const query=new URLSearchParams(payload);
      if([...query.keys()].some(key=>sensitive.test(key)))payload=new URLSearchParams(redact(query)).toString();
    }
  }
  const options={method,redirect:follow?"follow":"manual"};
  if(headers.length)options.headers=headers;
  if(body.length&&!get)options.body=payload;
  const note=headers.some(([name])=>/^(cookie|host|origin|content-length|referer|sec-)/i.test(name))?" El navegador restringe algunas cabeceras; revisa las opciones de fetch.":"";
  return result("const respuesta = await fetch("+JSON.stringify(url.href)+", "+JSON.stringify(options,null,2)+");\nconsole.log(respuesta.status, await respuesta.text());\n","peticion.mjs",{message:"Conversión local. El código generado queda sujeto a CORS en el navegador."+note});
}
export const dataTools={
 "analizar-url":{fields:{source:field("URL","https://ejemplo.com:8443/catalogo?tag=web&tag=css#productos"),query:area("Parámetros editados (uno por línea, nombre=valor)",""),mode:select("Acción","Analizar",["Analizar","Reconstruir"])},action:"Procesar URL",run(v){
   const url=webURL(v.source);
   if(v.mode==="Reconstruir")url.search=params(v.query).toString();
   return result(url.href,"url.txt",{message:[url.protocol,url.hostname,url.port||"(puerto por defecto)",url.pathname,url.hash||"(sin fragmento)"].join(" · "),table:[["Parámetro","Valor"],...url.searchParams],fill:{query:[...url.searchParams].map(([key,value])=>key+"="+value).join("\n")}});
 }},
 "codificar-url":{fields:{source:area("Texto o URL","café con leche + pan & aceite"),mode:select("Operación","Codificar",["Codificar","Decodificar"]),kind:select("Modo","Componente",["Componente","URL completa","Formulario"])},action:"Convertir",run(v){
   const encodeMode=v.mode==="Codificar";
   const text=v.kind==="URL completa"?(encodeMode?encodeURI:decodeURI)(v.source):encodeMode?
      (v.kind==="Formulario"?new URLSearchParams([["v",v.source]]).toString().slice(2):encodeURIComponent(v.source)):
      decodeURIComponent(v.kind==="Formulario"?v.source.replace(/\+/g," "):v.source);
   return result(text,"url.txt",{message:"En formularios, + representa un espacio. Un signo + literal se codifica como %2B."});
 }},
 "convertir-base64":{fields:{source:area("Texto, Base64 o archivo","Hola, SILENOS ☀","*"),mode:select("Operación","Codificar",["Codificar","Decodificar texto","Decodificar archivo"]),kind:select("Alfabeto de salida","Estándar",["Estándar","URL-safe"])},action:"Convertir",run(v,files){
   if(v.mode==="Codificar"){
     const encoded=base64(files.source||bytes(v.source));
     return result(v.kind==="URL-safe"?encoded.replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""):encoded,"base64.txt");
   }
   const output=binary(v.source.replace(/\s+/g,""));
   return v.mode==="Decodificar archivo"?result(output.length+" bytes decodificados.","archivo.bin",{file:output}):result(utf8(output),"texto.txt");
 }},
 "entidades-html":{fields:{source:area("Texto o entidades",'<p>“Año & café”</p>'),mode:select("Operación","Codificar",["Codificar","Decodificar"]),kind:select("Entidades","Con nombre",["Con nombre","Decimales","Hexadecimales"])},action:"Convertir",run(v){
   return result(v.mode==="Decodificar"?decode(v.source):encode(v.source,{useNamedReferences:v.kind==="Con nombre",decimal:v.kind==="Decimales"}),"entidades.txt");
 }},
 "decodificar-jwt":{fields:{source:area("JWT de tres segmentos","eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkZW1vIiwiZXhwIjoyMDAwMDAwMDAwfQ.ZGVtbw")},action:"Decodificar",run(v){
   const token=v.source.trim().split(".");
   if(token.length!==3||!token[0]||!token[1]||token.some(part=>!/^[A-Za-z0-9_-]*$/.test(part)))throw Error("Introduce un JWT compacto de tres segmentos Base64URL.");
   const [header,payload]=token.slice(0,2).map(part=>JSON.parse(utf8(binary(part))));
   if(!header||!payload||typeof header!=="object"||typeof payload!=="object"||Array.isArray(header)||Array.isArray(payload))throw Error("La cabecera y el payload deben ser objetos JSON.");
   const dates=Object.fromEntries(["iat","nbf","exp"].filter(name=>Number.isFinite(payload[name])).map(name=>{const date=new Date(payload[name]*1000);return [name,isNaN(date)?"Fuera de rango":date.toISOString()];}));
   return json({cabecera:header,payload,fechasUTC:dates},{message:"Firma sin verificar. La decodificación no confirma la autenticidad del token."});
 }},
 "probar-jsonpath":{fields:{source:area("JSON",'{"productos":[{"nombre":"Lámpara","precio":15},{"nombre":"Mesa","precio":65}]}'),path:field("Consulta JSONPath","$.productos[?(@.precio < 20)].nombre")},action:"Evaluar",run(v){
   const found=JSONPath({path:v.path,json:JSON.parse(v.source),resultType:"all",eval:"safe"});
   return json(found.map(({path,value})=>({ruta:path,valor:value})),{message:found.length+" coincidencias."});
 }},
 "curl-a-fetch":{fields:{source:area("Comando cURL", "curl 'https://ejemplo.com/api/items' -H 'Authorization: Bearer ejemplo' --json '{\"nombre\":\"Lámpara\"}'"),hide:select("Ocultar credenciales conocidas","Sí",["Sí","No"])},action:"Generar fetch",run:convertCurl},
 "inspeccionar-cabeceras-http":{fields:{source:area("Cabeceras HTTP","HTTP/2 302\nCache-Control: max-age=3600, private\nAccess-Control-Allow-Origin: https://ejemplo.com\nSet-Cookie: sesion=demo; Path=/; Secure; HttpOnly; SameSite=Lax\nLocation: /inicio")},action:"Inspeccionar",run(v){
   const input=lines(v.source.trim());
   const start=/^(?:HTTP\/\S+ \d{3}|[A-Z]+ \S+ HTTP\/)/.test(input[0])?input.shift():"Cabeceras HTTP";
   const table=[["Cabecera","Valor","Detalle"]];
   for(const line of input.filter(Boolean)){
     const match=line.match(/^(:?[^:\s]+):\s*(.*)$/);
     if(!match)throw Error("Cabecera no reconocida: "+line);
     const [,name,value]=match;
     const key=name.toLowerCase();
     const description=key==="set-cookie"?value.split(";").slice(1).map(s=>s.trim()).join(" · ")||"Sin atributos":
       key==="cache-control"?value.split(",").map(s=>s.trim()).join(" · "):
       key.startsWith("access-control-")?"CORS":
       key==="location"?"Destino de redirección o recurso":
       key==="vary"?"Cabeceras usadas para distinguir respuestas en caché":"";
     table.push([name,value,description]);
   }
   return json({lineaInicial:start,cabeceras:table.slice(1).map(([nombre,valor,detalle])=>({nombre,valor,detalle}))},{table,message:start});
 }}
};

