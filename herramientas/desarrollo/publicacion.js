import {parse,converter,formatHex,wcagContrast} from "culori";
import {area,field,select,result,html,items,webURL,bytes,zip} from "./motor.js";

const integer=(value,min,max,label)=>{
  if(value===""||!Number.isInteger(+value)||+value<min||+value>max)throw Error(label+" debe estar entre "+min+" y "+max+".");
  return +value;
};
const escapeEnd=(value,tag)=>value.replace(new RegExp("</"+tag,"gi"),match=>"<\\"+match.slice(1));
const previewPolicy='<meta http-equiv="Content-Security-Policy" content="default-src \x27none\x27; script-src \x27unsafe-inline\x27; style-src \x27unsafe-inline\x27; img-src data:; form-action \x27none\x27; base-uri \x27none\x27;">';
function documentHTML(markup,css="",js="",policy="") {
  return '<!doctype html>\n<html lang="es">\n<head>\n<meta charset="utf-8">\n'+policy+
    '\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Vista previa</title>\n'+
    (css?"<style>\n"+escapeEnd(css,"style")+"\n</style>\n":"")+"</head>\n<body>\n"+markup+
    (js?"\n<script>\n"+escapeEnd(js,"script")+"\n</script>":"")+"\n</body>\n</html>";
}
function layoutResult(css,selectors,body) {
  const markup='<div class="contenedor">\n'+body+'\n</div>';
  const full=css+selectors;
  return result(markup+"\n<style>\n"+full+"\n</style>\n","distribucion.html",{preview:documentHTML(markup,full+"\nbody{font:16px system-ui;margin:16px}.contenedor>div{background:#e2ebff;color:#183369;border:1px solid #82a2ed;border-radius:8px;padding:12px;box-sizing:border-box}"),resize:true});
}
function csvFirstColumn(value){
  const rows=[];
  let row=[],cell="",quoted=false;
  for(let i=0;i<value.length;i++){
    const c=value[i];
    if(quoted){
      if(c==='"'&&value[i+1]==='"'){cell+='"';i++;}
      else if(c==='"')quoted=false;
      else cell+=c;
    }else if(c==='"'&&cell==="")quoted=true;
    else if(c===","){row.push(cell);cell="";}
    else if(c==="\n"||c==="\r"){
      row.push(cell);rows.push(row[0]);row=[];cell="";
      if(c==="\r"&&value[i+1]==="\n")i++;
    }else cell+=c;
  }
  if(quoted)throw Error("Falta cerrar una comilla en el CSV.");
  if(row.length||cell)rows.push(row.length?row[0]:cell);
  if(/^url$/i.test(rows[0]?.trim()))rows.shift();
  return rows.map(x=>x.trim()).filter(Boolean);
}
const xmlSet=urls=>'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
  urls.map(url=>"  <url><loc>"+html(url)+"</loc></url>").join("\n")+"\n</urlset>\n";
const variants=value=>{
  const seen=new Set();
  return items(value).map(line=>{
    const row=line.match(/^(\d+)\s+(https?:\/\/\S+)$/);
    if(!row||row[1]<1)throw Error("Escribe cada variante como ancho URL, por ejemplo 640 https://ejemplo.com/640.jpg.");
    const width=+row[1],url=webURL(row[2]).href;
    if(/,/.test(url))throw Error("Codifica las comas de la URL como %2C para incluirla en srcset.");
    if(seen.has(width))throw Error("Ancho repetido: "+width+".");
    seen.add(width);return {width,url};
  }).sort((a,b)=>a.width-b.width);
};
const editNum=(label,sample)=>field(label,sample,"number");
const stretch=["stretch","flex-start","center","flex-end","baseline"];
const justify=["flex-start","center","flex-end","space-between","space-around","space-evenly"];
const mapSchema={"Artículo":"Article","Organización":"Organization","Producto":"Product","Rutas de navegación":"BreadcrumbList"};
export const publishingTools={
 "editor-html-css-js":{fields:{markup:area("HTML",'<main><h1>Hola, SILENOS</h1><button id="saludo">Saludar</button><p id="mensaje"></p></main>',".html"),css:area("CSS","body { font: 18px system-ui; padding: 2rem; background: #e8efff; color: #223b73; }\nbutton { padding: .6rem 1rem; }",".css"),js:area("JavaScript",'document.querySelector("#saludo").onclick = () => { document.querySelector("#mensaje").textContent = "¡Funciona!"; };',".js")},action:"Ejecutar vista previa",run(v){
   const source=documentHTML(v.markup,v.css,v.js);
   const external=documentHTML(v.markup).replace("</head>",'<link rel="stylesheet" href="estilo.css">\n<script src="app.js" defer></script>\n</head>');
   return result(source,"index.html",{preview:documentHTML(v.markup,v.css,v.js,previewPolicy),scripts:true,resize:true,additional:[["proyecto-web.zip",zip({"index.html":external,"estilo.css":v.css,"app.js":v.js})]],message:"Vista aislada. Admite recursos incrustados como data: y ejecuta el JavaScript al pulsar el botón."});
 }},
 "generar-flexbox":{fields:{direction:select("Dirección","row",["row","row-reverse","column","column-reverse"]),wrap:select("Salto de línea","wrap",["nowrap","wrap","wrap-reverse"]),justify:select("Distribución","space-between",justify),align:select("Alineación","stretch",stretch),gap:editNum("Separación (px)","12"),count:editNum("Elementos","4")},action:"Generar Flexbox",run(v){
   const count=integer(v.count,1,30,"Elementos"),gap=integer(v.gap,0,120,"Separación");
   return layoutResult(".contenedor {\n  display: flex;\n  flex-direction: "+v.direction+";\n  flex-wrap: "+v.wrap+";\n  justify-content: "+v.justify+";\n  align-items: "+v.align+";\n  gap: "+gap+"px;\n}", "\n.contenedor > div { min-inline-size: 4rem; }",Array.from({length:count},(_,i)=>"  <div>Elemento "+(i+1)+"</div>").join("\n"));
 }},
 "generar-css-grid":{fields:{columns:editNum("Columnas","3"),rows:editNum("Filas","2"),gap:editNum("Separación (px)","10"),areas:area("Áreas opcionales (un nombre o . por celda)","cabecera cabecera cabecera\nmenu contenido contenido")},action:"Generar Grid",run(v){
   const columns=integer(v.columns,1,12,"Columnas"),rows=integer(v.rows,1,12,"Filas"),gap=integer(v.gap,0,120,"Separación");
   const grid=items(v.areas).map(row=>row.split(/\s+/));
   if(grid.length&&(grid.length!==rows||grid.some(row=>row.length!==columns)))throw Error("Escribe "+rows+" filas de "+columns+" celdas, o deja las áreas vacías.");
   const names=[...new Set(grid.flat())].filter(name=>name!==".");
   for(const name of names){
     if(!/^[a-zA-Z_][\w-]*$/.test(name)||/^(auto|span|initial|inherit|unset|revert|revert-layer|default)$/i.test(name))throw Error("Nombre de área no válido: "+name);
     const cells=grid.flatMap((row,y)=>row.flatMap((entry,x)=>entry===name?[[x,y]]:[]));
     const xs=cells.map(c=>c[0]),ys=cells.map(c=>c[1]);
     if((Math.max(...xs)-Math.min(...xs)+1)*(Math.max(...ys)-Math.min(...ys)+1)!==cells.length)throw Error("El área «"+name+"» debe ser rectangular.");
   }
   const css=".contenedor {\n  display: grid;\n  grid-template-columns: repeat("+columns+", minmax(0, 1fr));\n  grid-template-rows: repeat("+rows+", minmax(3rem, auto));\n  gap: "+gap+"px;"+(grid.length?"\n  grid-template-areas:\n"+grid.map(row=>'    "'+row.join(" ")+'"').join("\n")+";":"")+"\n}";
   const selectors=names.map(name=>"\n.area-"+name+" { grid-area: "+name+"; }").join("");
   const body=grid.length?names.map(name=>'  <div class="area-'+name+'">'+name+'</div>'):Array.from({length:rows*columns},(_,i)=>"  <div>"+(i+1)+"</div>");
   return layoutResult(css,selectors,body.join("\n"));
 }},
 "generar-srcset":{fields:{sources:area("Imágenes de respaldo (ancho URL)","640 https://picsum.photos/id/1018/640/360\n1280 https://picsum.photos/id/1018/1280/720"),optional:area("Variantes AVIF o WebP (ancho URL)",""),format:select("Formato de las variantes","image/webp",["image/webp","image/avif"]),sizes:field("Atributo sizes","(max-width: 700px) 100vw, 700px"),alt:field("Texto alternativo","Montañas junto a un lago")},action:"Generar HTML",run(v){
   const fallback=variants(v.sources),optional=variants(v.optional);
   if(!fallback.length||!v.sizes.trim())throw Error("Indica una imagen de respaldo y el atributo sizes.");
   const set=list=>html(list.map(({url,width})=>url+" "+width+"w").join(", "));
   const img='<img src="'+html(fallback[0].url)+'" srcset="'+set(fallback)+'" sizes="'+html(v.sizes)+'" alt="'+html(v.alt)+'">';
   const text=optional.length?'<picture>\n  <source type="'+v.format+'" srcset="'+set(optional)+'" sizes="'+html(v.sizes)+'">\n  '+img+'\n</picture>':img;
   return result(text,"imagen-responsive.html",{imageMarkup:text,resize:true,message:"La vista previa solicita las imágenes a las URLs indicadas cuando pulsas Cargar imágenes."});
 }},
 "colores-css-contraste":{fields:{color:field("Color de texto","#2649a0"),background:field("Color de fondo","oklch(97% 0.02 250)")},action:"Convertir y comprobar",run(v){
   const input=parse(v.color),bg=parse(v.background);
   if(!input||!bg)throw Error("Introduce colores CSS válidos, por ejemplo #2649a0 o oklch(97% 0.02 250).");
   if([input,bg].some(x=>(x.alpha??1)<1))throw Error("Usa colores opacos para medir el contraste sin depender de un fondo adicional.");
   const fgHex=formatHex(input),bgHex=formatHex(bg);
   const ratio=wcagContrast(fgHex,bgHex);
   const fg=converter("rgb")(parse(fgHex)),hsl=converter("hsl")(parse(fgHex)),ok=converter("oklch")(input);
   const f=n=>+(n||0).toFixed(4);
   const conversions=[["HEX",fgHex],["RGB", "rgb("+[fg.r,fg.g,fg.b].map(n=>Math.round(n*255)).join(" ")+")"],["HSL","hsl("+f(hsl.h)+" "+f(hsl.s*100)+"% "+f(hsl.l*100)+"%)"],["OKLCH","oklch("+f(ok.l*100)+"% "+f(ok.c)+" "+f(ok.h)+")"]];
   return result(":root {\n  --texto: "+fgHex+";\n  --fondo: "+bgHex+";\n}","colores.css",{table:[["Formato del texto","Valor"],...conversions],swatch:[fgHex,bgHex],message:ratio.toFixed(2)+":1 · AA texto normal "+(ratio>=4.5?"cumple":"no cumple")+" · AA texto grande "+(ratio>=3?"cumple":"no cumple")+" · AAA texto normal "+(ratio>=7?"cumple":"no cumple")+". Contraste medido en sRGB."});
 }},
 "generar-metadatos-seo":{fields:{title:field("Título","Herramientas web de SILENOS"),description:area("Descripción","Edita código y genera componentes web con herramientas que funcionan en el navegador."),url:field("URL canónica","https://www.silenos.es/herramientas/desarrollo/"),image:field("URL de imagen social (opcional)",""),type:select("Tipo Open Graph","website",["website","article"])},action:"Generar etiquetas",run(v){
   if(!v.title.trim()||!v.description.trim())throw Error("Completa el título y la descripción.");
   const url=webURL(v.url).href,image=v.image.trim()?webURL(v.image).href:"";
   const props={"og:type":v.type,"og:title":v.title,"og:description":v.description,"og:url":url,...(image?{"og:image":image}:{})};
   const tags=["<title>"+html(v.title)+"</title>",'<meta name="description" content="'+html(v.description)+'">','<link rel="canonical" href="'+html(url)+'">',...Object.entries(props).map(([name,value])=>'<meta property="'+name+'" content="'+html(value)+'">'),
   '<meta name="twitter:card" content="'+(image?"summary_large_image":"summary")+'">','<meta name="twitter:title" content="'+html(v.title)+'">','<meta name="twitter:description" content="'+html(v.description)+'">',...(image?['<meta name="twitter:image" content="'+html(image)+'">']:[])];
   return result(tags.join("\n"),"metadatos.html",{card:[v.title,v.description,url],message:"Título: "+[...v.title].length+" caracteres · Descripción: "+[...v.description].length+" caracteres."});
 }},
 "generar-robots-txt":{fields:{rules:area("Grupos y reglas robots.txt","User-agent: *\nDisallow: /privado/\nAllow: /privado/ayuda$\n\nUser-agent: Googlebot-Image\nDisallow: /borradores/"),sitemap:field("URL de sitemap (opcional)","https://www.silenos.es/sitemap.xml"),robot:field("Agente para la prueba","Googlebot"),path:field("Ruta para la prueba","/privado/ayuda")},action:"Generar y probar",run(v){
   const groups=[];
   let group=null;
   const cleaned=items(v.rules).map((line,i)=>{
     const match=line.match(/^(User-agent|Allow|Disallow)\s*:\s*([^#]*)(?:#.*)?$/i);
     if(!match)throw Error("Regla "+(i+1)+" no reconocida. Usa User-agent, Allow o Disallow.");
     return [match[1].toLowerCase(),match[2].trim()];
   });
   for(const [key,value] of cleaned){
     if(key==="user-agent"){
       if(!/^(?:\*|[A-Za-z0-9_-]+)$/.test(value))throw Error("Agente de usuario no válido.");
       if(!group||group.rules.length){group={agents:[],rules:[]};groups.push(group);}
       group.agents.push(value);
     }else{
       if(!group)throw Error("Declara User-agent antes de las reglas.");
       if(value&&!value.startsWith("/"))throw Error("Las reglas deben empezar con /.");
       group.rules.push([key,value]);
     }
   }
   const user=v.robot.trim().toLowerCase();
   if(!v.path.startsWith("/")||!user)throw Error("Indica un agente y una ruta que empiece por /.");
   const specific=groups.filter(g=>g.agents.some(a=>a.toLowerCase()===user));
   const candidates=specific.length?specific:groups.filter(g=>g.agents.includes("*"));
   const normalize=s=>s.replace(/%([a-f0-9]{2})|[^\x00-\x7F]+/gi,(match,hex)=>hex?(/[A-Za-z0-9._~-]/.test(String.fromCharCode(parseInt(hex,16)))?String.fromCharCode(parseInt(hex,16)):"%"+hex.toUpperCase()):encodeURIComponent(match));
   const path=normalize(v.path.split("#")[0]);
   // Match wildcard segments in order without compiling arbitrary regular expressions.
   const applies=(rule,path)=>{
     const end=rule.endsWith("$"), parts=(end?rule.slice(0,-1):rule).split("*");
     if(!path.startsWith(parts[0]))return false;
     if(parts.length===1)return !end||parts[0]===path;
     let offset=parts[0].length;
     for(const part of parts.slice(1,-1)){const at=path.indexOf(part,offset);if(at<0)return false;offset=at+part.length;}
     return end?path.endsWith(parts.at(-1))&&path.length-parts.at(-1).length>=offset:path.indexOf(parts.at(-1),offset)>=0;
   };
   const matches=candidates.flatMap(g=>g.rules).filter(([,rule])=>rule&&applies(normalize(rule),path));
   const length=rule=>bytes(normalize(rule)).length;
   matches.sort((a,b)=>length(b[1])-length(a[1])||Number(b[0]==="allow")-Number(a[0]==="allow"));
   const [key,rule]=matches[0]||[];
   const label={allow:"Allow",disallow:"Disallow"};
   const text=groups.map(g=>[...g.agents.map(a=>"User-agent: "+a),...g.rules.map(([k,r])=>label[k]+": "+r)].join("\n")).join("\n\n")+(v.sitemap.trim()?"\n\nSitemap: "+webURL(v.sitemap).href:"")+"\n";
   return result(text.trimStart(),"robots.txt",{message:(key==="disallow"?"Bloqueada":"Permitida")+" para "+v.robot+" · "+(rule?label[key]+": "+rule:"sin regla aplicable")});
 }},
 "generar-sitemap-xml":{fields:{source:area("URLs (una por línea) o CSV","https://www.silenos.es/\nhttps://www.silenos.es/herramientas/\nhttps://www.silenos.es/herramientas/desarrollo/",".txt,.csv"),mode:select("Entrada","Texto",["Texto","CSV (primera columna)"]),limit:editNum("URLs por archivo","50000"),base:field("Directorio público para el índice","https://www.silenos.es/")},action:"Generar sitemap",run(v){
   const raw=v.mode==="Texto"?items(v.source):csvFirstColumn(v.source.replace(/^\uFEFF/,""));
   if(!raw.length)throw Error("Añade al menos una URL.");
   const limit=integer(v.limit,1,50000,"URLs por archivo");
   const urls=raw.map((value,i)=>{
     try{const u=webURL(value);if(u.hash||u.href.length>=2048)throw Error();return u;}
     catch{throw Error("Revisa la URL "+(i+1)+". Debe ser absoluta, sin fragmento y de menos de 2048 caracteres.");}
   });
   if(urls.some(u=>u.origin!==urls[0].origin))throw Error("Todas las URLs deben compartir protocolo, dominio y puerto.");
   const unique=[...new Set(urls.map(url=>url.href))];
   const message=unique.length+" URLs únicas · "+(raw.length-unique.length)+" duplicadas eliminadas.";
   const segments=[];
   let start=0,total=0;
   for(let i=0;i<unique.length;i++){
     total+=bytes(html(unique[i])).length+30;
     if(i-start>=limit||total>=49_000_000){segments.push(unique.slice(start,i));start=i;total=bytes(html(unique[i])).length+30;}
   }
   segments.push(unique.slice(start));
   if(segments.length===1)return result(xmlSet(unique),"sitemap.xml",{message});
   const base=webURL(v.base);
   if(base.origin!==urls[0].origin||base.search||base.hash)throw Error("El directorio del índice debe compartir el origen de las URLs y estar libre de parámetros y fragmento.");
   if(!base.pathname.endsWith("/"))base.pathname+="/";
   const files=Object.fromEntries(segments.map((list,i)=>["sitemap-"+(i+1)+".xml",xmlSet(list)]));
   const index='<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
     Object.keys(files).map(name=>"  <sitemap><loc>"+html(new URL(name,base).href)+"</loc></sitemap>").join("\n")+"\n</sitemapindex>\n";
   return result(index,"sitemap-index.xml",{message:message+" "+segments.length+" archivos.",additional:[["sitemaps.zip",zip({...files,"sitemap-index.xml":index})]]});
 }},
 "generar-json-ld":{fields:{type:select("Plantilla","Artículo",Object.keys(mapSchema)),name:field("Título o nombre","Cómo organizar un proyecto web"),url:field("URL (excepto rutas de navegación)","https://ejemplo.com/guia"),description:area("Descripción (opcional)","Una guía breve para organizar un proyecto web."),image:field("URL de imagen o logotipo (opcional)",""),author:field("Artículo · Autor","Ana Martín"),date:field("Artículo · Fecha de publicación","2026-12-03","date"),price:field("Producto · Precio","12.90"),currency:field("Producto · Moneda","EUR"),crumbs:area("Rutas de navegación (Nombre | URL por línea)","Inicio | https://ejemplo.com/\nGuías | https://ejemplo.com/guias/")},action:"Generar JSON-LD",run(v){
   const type=mapSchema[v.type], data={"@context":"https://schema.org","@type":type};
   if(type==="BreadcrumbList"){
     data.itemListElement=items(v.crumbs).map((line,i)=>{const [name,url,...rest]=line.split("|").map(x=>x.trim());if(!name||!url||rest.length)throw Error("Usa Nombre | URL en la línea "+(i+1)+".");return {"@type":"ListItem",position:i+1,name,item:webURL(url).href};});
     if(data.itemListElement.length<2)throw Error("Incluye al menos dos elementos de navegación.");
   }else{
     if(!v.name.trim())throw Error("Escribe un nombre o título.");
     data[type==="Article"?"headline":"name"]=v.name.trim();
     data.url=webURL(v.url).href;
     if(v.description.trim())data.description=v.description.trim();
     if(v.image.trim())data[type==="Organization"?"logo":"image"]=webURL(v.image).href;
     if(type==="Article"){
       if(!v.author.trim()||!v.date)throw Error("Completa el autor y la fecha de publicación.");
       data.author={"@type":"Person",name:v.author.trim()};data.datePublished=v.date;
     }
     if(type==="Product"){
       if(!/^\d+(?:\.\d+)?$/.test(v.price.trim())||!(/^[A-Z]{3}$/.test(v.currency.trim())))throw Error("Introduce un precio con punto decimal y un código de moneda de tres letras.");
       data.offers={"@type":"Offer",url:data.url,price:v.price.trim(),priceCurrency:v.currency.trim()};
     }
   }
   const text=JSON.stringify(data,null,2).replace(/</g,"\\u003c");
   return result('<script type="application/ld+json">\n'+text+'\n</script>',"datos-estructurados.html",{additional:[["datos-estructurados.json",text]],message:"Marcado generado para "+v.type+". Comprueba que sus valores coinciden con el contenido visible de la página."});
 }}
};

