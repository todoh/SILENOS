"use strict";

async function readSVGFile(upload) {
  if (upload.size > 5000000) throw Error("El archivo supera el límite de 5 MB.");
  return upload.text();
}
const svgFields = () => [file("upload","Cargar SVG",".svg,image/svg+xml"),area("source","O pega el código SVG",sampleSVG)];
async function loadSVGField(id,ctx) {
  if(id==="upload" && ctx.values.upload[0]) {
    const selected=ctx.values.upload[0], source=await readSVGFile(selected);
    if(ctx.values.upload[0]===selected) ctx.set("source",source);
  }
}
G.optimizador = {
  help:"Carga un SVG o pega su código. El optimizador conserva los identificadores y ajusta los números de la geometría.",
  fields:[...svgFields(),range("precision","Decimales",3,0,8)],
  change:loadSVGField,
  render(v) {
    const root=safeSVG(v.source);
    const original=serial(root);
    root.querySelectorAll("desc").forEach(el=>el.remove());
    const numeric=/^(d|points|viewBox|transform|x|x1|x2|y|y1|y2|r|rx|ry|cx|cy|width|height)$/;
    for(const node of [root,...root.querySelectorAll("*")]) for(const attr of [...node.attributes]) {
      if(numeric.test(attr.name) && !(attr.name==="d" && /[Aa]/.test(attr.value))) node.setAttribute(attr.name,attr.value.replace(/[+-]?(?:\d+\.\d*|\.\d+)(?:e[+-]?\d+)?/gi,(token,index,source)=>{
        const rounded=String(Number(Number(token).toFixed(v.precision))).replace(/^(-?)0\./,"$1.");
        const separator=/[\d.]/.test(source[index-1]||"") && !rounded.startsWith("-") ? " " : "";
        return separator+rounded;
      }));
    }
    const clean=serial(root), before=bytes(v.source), after=bytes(clean), diff=before-after;
    return {svg:clean,original,message:`${before} → ${after} bytes. ${diff>=0 ? "Ahorro" : "Aumento"} de ${Math.abs(diff)} bytes (${Math.abs(gn(diff/before*100))} %).`};
  }
};
function inspectCommands(d) {
  const tokens=d.match(/[AaCcHhLlMmQqSsTtVvZz]|[+-]?(?:\d*\.\d+|\d+\.?\d*)(?:e[+-]?\d+)?/gi)||[];
  const arity={M:2,L:2,H:1,V:1,C:6,S:4,Q:4,T:2,A:7,Z:0};
  const result=[];
  let i=0, cmd="", x=0,y=0, start=[0,0];
  while(i<tokens.length && result.length<5000) {
    if(/^[a-z]$/i.test(tokens[i])) cmd=tokens[i++];
    const kind=cmd.toUpperCase(), n=arity[kind], args=tokens.slice(i,i+n).map(Number);
    if(n===undefined || args.length!==n || args.some(value=>!Number.isFinite(value))) break;
    const dx=cmd===kind?0:x, dy=cmd===kind?0:y;
    const previous=[x,y];
    const pairs=[];
    if(kind==="Z") { [x,y]=start; cmd=""; }
    else if(kind==="H") x=args[0]+dx;
    else if(kind==="V") y=args[0]+dy;
    else {
      x=args.at(-2)+dx; y=args.at(-1)+dy;
      if(kind==="M") { start=[x,y]; cmd=cmd==="M"?"L":"l"; }
      if(["C","S","Q"].includes(kind)) for(let j=0;j<n-2;j+=2) pairs.push([args[j]+dx,args[j+1]+dy]);
    }
    result.push({kind,args,previous,end:[x,y],pairs});
    i+=n;
  }
  return result;
}
G["inspector-trazados"] = {
  help:"Carga un SVG y elige un trazado por su posición en el archivo. Azul indica un nodo y rojo indica un control.",
  fields:[...svgFields(),num("index","Número de trazado",1,1,5000),range("zoom","Ampliación (%)",100,100,400,25)],
  change:loadSVGField,
  render(v) {
    const root=safeSVG(v.source), paths=root.querySelectorAll("path");
    const chosen=paths[Math.floor(v.index)-1];
    if(!chosen) throw Error(`Elige un trazado del 1 al ${paths.length}.`);
    const d=chosen.getAttribute("d") || "";
    const commands=inspectCommands(d);
    const box=viewBox(root), radius=Math.max(box[2],box[3])*.009;
    const layer=document.createElementNS(GS,"g");
    for(let node=chosen;node && node!==root;node=node.parentElement) {
      const transform=node.getAttribute("transform");
      if(transform) layer.setAttribute("transform",(transform+" "+(layer.getAttribute("transform")||"")).trim());
    }
    let marks=path(d,"none",'stroke="#2563eb" vector-effect="non-scaling-stroke" stroke-width="2"');
    marks+=commands.map(c=>circle(...c.end,radius,"#2563eb",'stroke="white" stroke-width="1" vector-effect="non-scaling-stroke"')+
      c.pairs.map((p,i)=>path("M"+point(i===0&&c.kind!=="S"?c.previous:c.end)+"L"+point(p),"none",'stroke="#b3232d" vector-effect="non-scaling-stroke"')+circle(...p,radius*.8,"#b3232d")).join("")).join("");
    layer.innerHTML=marks;
    const original=serial(root);
    root.append(layer);
    if(v.zoom>100){
      const [x,y,w,h]=box, scale=100/v.zoom;
      root.setAttribute("viewBox",[x+w*(1-scale)/2,y+h*(1-scale)/2,w*scale,h*scale].join(" "));
    }
    return {svg:original,preview:serial(root),d,message:`${paths.length} trazados. Comandos: ${commands.slice(0,120).map(c=>c.kind).join(" ")}${commands.length>120?" …":""}`};
  },
  exports:[action("Descargar atributo d",(_,result)=>download("trazado.txt",result.d,"text/plain"))]
};
G.viewbox = {
  help:"Arrastra el recuadro azul para mover el encuadre. Arrastra su esquina inferior derecha para redimensionarlo. Usa los campos para indicar medidas exactas.",
  fields:[...svgFields(),num("x","X",0),num("y","Y",0),num("width","Ancho",400,.01,10000,.01),num("height","Alto",300,.01,10000,.01),range("margin","Margen automático (%)",10,0,40),
    action("Ajustar al dibujo",ctx=>{const box=bounds(scopedIds(safeSVG(ctx.values.source),"medicion")),m=Math.max(box[2],box[3],1)*ctx.values.margin/100;
      setBox(ctx,[box[0]-m,box[1]-m,Math.max(.01,box[2]+m*2),Math.max(.01,box[3]+m*2)]);})],
  async change(id,ctx){await loadSVGField(id,ctx);if(id==="source"||id==="upload"){try{setBox(ctx,viewBox(safeSVG(ctx.values.source)));}catch{/* El render muestra el error de XML. */}}},
  draw(phase,p,{state,values, ...ctx}) {
    if(phase==="up"){state.pick=null;return;}
    if(phase==="down"){
      const box=[values.x,values.y,values.width,values.height];
      state.pick={box,origin:p,viewport:state.viewport,resize:distance(p,[box[0]+box[2],box[1]+box[3]])<Math.min(box[2],box[3])*.09};
      return;
    }
    if(!state.pick)return;
    const {box:[x,y,w,h],origin,resize}=state.pick,dx=p[0]-origin[0],dy=p[1]-origin[1];
    setBox(ctx,resize?[x,y,Math.max(.01,w+dx),Math.max(.01,h+dy)]:[x+dx,y+dy,w,h]);
    return true;
  },
  render(v,{state}) {
    const root=safeSVG(v.source),original=serial(root),sourceBox=viewBox(root),box=[v.x,v.y,v.width,v.height].join(" ");
    root.removeAttribute("width"); root.removeAttribute("height"); root.setAttribute("viewBox",box);
    const output=serial(root);
    if(v.width<=0||v.height<=0)throw Error("El ancho y el alto deben ser positivos.");
    const old=sourceBox;
    const gap=Math.max(old[2],old[3],v.width,v.height)*.12;
    const left=Math.min(old[0],v.x)-gap,top=Math.min(old[1],v.y)-gap;
    const width=Math.max(old[0]+old[2],v.x+v.width)+gap-left,height=Math.max(old[1]+old[3],v.y+v.height)+gap-top;
    root.setAttribute("x",old[0]);root.setAttribute("y",old[1]);root.setAttribute("width",old[2]);root.setAttribute("height",old[3]);root.setAttribute("viewBox",old.join(" "));
    const frame=rect(v.x,v.y,v.width,v.height,"none",'stroke="#2563eb" stroke-width="2" vector-effect="non-scaling-stroke" stroke-dasharray="5 3"');
    const handle=circle(v.x+v.width,v.y+v.height,Math.min(v.width,v.height)*.025,"#2563eb");
    state.viewport=state.pick?.viewport || [left,top,width,height].join(" ");
    const preview=`<svg xmlns="${GS}" viewBox="${state.viewport}">${serial(root)}${frame}${handle}</svg>`;
    return {svg:output,preview,original,message:"viewBox: "+box};
  }
};
function setBox(ctx,box){["x","y","width","height"].forEach((key,i)=>ctx.set(key,gn(box[i])));}
function shapePath(el) {
  const val=(key,base=0)=>{
    const attr=el.getAttribute(key);
    if(attr===null) return base;
    if(!/^[+-]?(?:\d*\.\d+|\d+\.?\d*)(?:e[+-]?\d+)?(?:px)?$/i.test(attr)) throw Error("Usa valores numéricos o px en la geometría de las figuras.");
    return Number.parseFloat(attr);
  };
  switch(el.localName) {
    case "line": return `M${val("x1")} ${val("y1")}L${val("x2")} ${val("y2")}`;
    case "polygon":
    case "polyline": {
      const points=(el.getAttribute("points")||"").match(/[+-]?(?:\d*\.\d+|\d+\.?\d*)(?:e[+-]?\d+)?/gi)||[];
      return "M"+points.join(" ")+(el.localName==="polygon"?"Z":"");
    }
    case "circle":
    case "ellipse": {
      const x=val("cx"),y=val("cy"),rx=val("rx",val("r")),ry=val("ry",val("r"));
      return `M${x-rx} ${y}a${rx} ${ry} 0 1 0 ${2*rx} 0a${rx} ${ry} 0 1 0 ${-2*rx} 0Z`;
    }
    case "rect": {
      const x=val("x"),y=val("y"),w=val("width"),h=val("height");
      const rx=Math.min(w/2,val("rx",val("ry"))),ry=Math.min(h/2,val("ry",val("rx")));
      if(!rx||!ry) return `M${x} ${y}h${w}v${h}h${-w}Z`;
      const arc=`a${rx} ${ry} 0 0 1 `;
      return `M${x+rx} ${y}h${w-rx*2}${arc}${rx} ${ry}v${h-ry*2}${arc}${-rx} ${ry}h${2*rx-w}${arc}${-rx} ${-ry}v${2*ry-h}${arc}${rx} ${-ry}Z`;
    }
  }
}
G["figuras-a-trazados"] = {
  help:"Convierte rectángulos, círculos, elipses, líneas y polígonos. Se conservan los estilos definidos como atributos SVG.",
  fields:svgFields(),change:loadSVGField,
  render(v){
    const root=safeSVG(v.source), original=serial(root), elements=root.querySelectorAll("rect,circle,ellipse,line,polyline,polygon");
    const geometry=new Set("x y width height rx ry cx cy r x1 y1 x2 y2 points".split(" "));
    const converted=[];
    for(const el of elements) {
      const p=document.createElementNS(GS,"path");
      for(const a of el.attributes) if(!geometry.has(a.name)) p.setAttribute(a.name,a.value);
      p.setAttribute("d",shapePath(el)); el.replaceWith(p); converted.push(p.getAttribute("d"));
    }
    return {svg:serial(root),original,converted,message:`${elements.length} figuras convertidas.`};
  },
  exports:[action("Descargar trazados",(_,r)=>download("trazados.txt",r.converted.join("\n"),"text/plain"))]
};
async function readIcons(files) {
  if(!files?.length) throw Error("Selecciona uno o varios archivos SVG.");
  if(files.length>50 || files.reduce((size,f)=>size+f.size,0)>10000000) throw Error("Selecciona hasta 50 archivos con un tamaño total máximo de 10 MB.");
  return Promise.all(files.map(async (upload,index)=>{
    try {
      const base=upload.name.replace(/\.svg$/i,"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9_-]+/gi,"-").slice(0,80);
      return {name:`icono-${index+1}-${base||"svg"}`,root:scopedIds(safeSVG(await readSVGFile(upload)),`recurso-${index+1}`)};
    } catch(error) { throw Error(upload.name+": "+error.message); }
  }));
}
async function iconsFor(files,state) {
  if(!state.icons || state.files!==files) {
    state.files=files;
    state.icons=readIcons(files);
  }
  return (await state.icons).map(({name,root})=>({name,root:root.cloneNode(true)}));
}
G.sprites = {
  help:"Selecciona varios iconos SVG. Puedes sustituir el identificador sugerido con un nombre por línea.",
  fields:[file("icons","Archivos SVG",".svg,image/svg+xml",true),area("names","Identificadores personalizados (opcional)")],
  async render(v,{state}){
    const icons=await iconsFor(v.icons,state), names=v.names.split(/\r?\n/).map(s=>s.trim());
    const used=new Set();
    const symbols=icons.map(({name,root},i)=>{
      const id=names[i]||name;
      if(!/^[a-z][\w-]*$/i.test(id)||used.has(id)||root.querySelectorAll("[id]").length && /^recurso-\d+-/i.test(id)) throw Error("Utiliza nombres únicos que empiecen con una letra y evita el prefijo recurso-.");
      used.add(id);
      const symbol=document.createElementNS(GS,"symbol");
      for(const attr of root.attributes) if(!["id","width","height"].includes(attr.name)) symbol.setAttribute(attr.name,attr.value);
      symbol.setAttribute("id",id); symbol.setAttribute("viewBox",viewBox(root).join(" "));
      symbol.append(...root.childNodes);
      return {id,xml:serial(symbol)};
    });
    const body=symbols.map(x=>x.xml).join("");
    const preview=symbols.map(({id},i)=>`<use href="#${id}" x="${(i%5)*90+10}" y="${Math.floor(i/5)*90+10}" width="70" height="70"/>`).join("");
    const usage='<!doctype html>\n<html lang="es"><meta charset="utf-8"><title>Ejemplos del sprite</title>\n'+symbols.map(({id})=>`<svg width="64" height="64" aria-label="${id}"><use href="sprites.svg#${id}" width="64" height="64"></use></svg>`).join("\n")+'\n</html>';
    return {svg:svg(body),preview:svg(body+preview,450,Math.ceil(icons.length/5)*90),usage,message:`${icons.length} iconos agrupados.`};
  },
  exports:[action("Descargar ejemplos de uso",(_,r)=>download("ejemplos-sprite.html",r.usage,"text/html"))]
};
function zipStored(entries) {
  const encoder=new TextEncoder();
  const parts=[],central=[];
  let offset=0, directorySize=0;
  for(const [name,content] of entries) {
    const filename=encoder.encode(name),data=encoder.encode(content);
    let crc=0xffffffff;
    for(const byte of data) {
      crc^=byte;
      for(let bit=0;bit<8;bit++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    crc=(crc^0xffffffff)>>>0;
    const local=new DataView(new ArrayBuffer(30));
    local.setUint32(0,0x04034b50,true);local.setUint16(4,20,true);local.setUint16(12,33,true);
    local.setUint32(14,crc,true);local.setUint32(18,data.length,true);local.setUint32(22,data.length,true);local.setUint16(26,filename.length,true);
    const index=new DataView(new ArrayBuffer(46));
    index.setUint32(0,0x02014b50,true);index.setUint16(4,20,true);index.setUint16(6,20,true);index.setUint16(14,33,true);
    index.setUint32(16,crc,true);index.setUint32(20,data.length,true);index.setUint32(24,data.length,true);index.setUint16(28,filename.length,true);index.setUint32(42,offset,true);
    parts.push(local.buffer,filename,data);central.push(index.buffer,filename);
    offset+=30+filename.length+data.length;directorySize+=46+filename.length;
  }
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);end.setUint16(8,entries.length,true);end.setUint16(10,entries.length,true);
  end.setUint32(12,directorySize,true);end.setUint32(16,offset,true);
  return new Blob([...parts,...central,end.buffer],{type:"application/zip"});
}
G["normalizador-iconos"] = {
  help:"Selecciona iconos SVG y define el tamaño de la rejilla y el margen. La descarga ZIP contiene un SVG por icono.",
  fields:[file("icons","Archivos SVG",".svg,image/svg+xml",true),choices("size","Tamaño de cuadrícula",["16","24","32","48","64"],"24"),range("margin","Margen por lado (%)",10,0,40),num("index","Icono para descargar por separado",1,1,50)],
  async render(v,{state}){
    const icons=await iconsFor(v.icons,state),size=Number(v.size),margin=size*v.margin/100, field=size-margin*2;
    const entries=icons.map(({name,root})=>{
      const box=bounds(root);
      root.setAttribute("viewBox",[box[0],box[1],Math.max(box[2],.01),Math.max(box[3],.01)].join(" "));
      root.setAttribute("x",margin);root.setAttribute("y",margin);root.setAttribute("width",field);root.setAttribute("height",field);
      root.setAttribute("preserveAspectRatio","xMidYMid meet");
      return [name+".svg",svg(serial(root),size,size,`width="${size}" height="${size}"`)];
    });
    const selected=Math.min(entries.length,Math.floor(v.index))-1;
    return {svg:entries[selected][1],entries,message:`Icono ${selected+1} de ${entries.length} · ${size} × ${size}.`};
  },
  exports:[action("Descargar ZIP",(_,r)=>download("iconos-normalizados.zip",zipStored(r.entries)))]
};
async function readRaster(upload,maxSide){
  if(!upload) throw Error("Selecciona una imagen PNG, JPEG o WebP.");
  if(upload.size>20000000) throw Error("La imagen supera el límite de 20 MB.");
  const header=new Uint8Array(await upload.slice(0,12).arrayBuffer());
  const png=header[0]===137&&header[1]===80&&header[2]===78&&header[3]===71;
  const jpeg=header[0]===255&&header[1]===216&&header[2]===255;
  const webp=String.fromCharCode(...header.slice(0,4))==="RIFF"&&String.fromCharCode(...header.slice(8,12))==="WEBP";
  if(!png&&!jpeg&&!webp) throw Error("Selecciona un archivo PNG, JPEG o WebP válido.");
  const img=await imageFrom(upload), ratio=Math.min(1,maxSide/Math.max(img.naturalWidth,img.naturalHeight));
  const canvas=document.createElement("canvas");
  const w=canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio)),h=canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  ctx.fillStyle="#fff";ctx.fillRect(0,0,w,h);ctx.drawImage(img,0,0,w,h);
  const data=ctx.getImageData(0,0,w,h).data;
  const light=(x,y)=>{const k=(Math.min(h-1,Math.max(0,Math.round(y)))*w+Math.min(w-1,Math.max(0,Math.round(x))))*4;return .2126*data[k]+.7152*data[k+1]+.0722*data[k+2];};
  return {w,h,light,original:svg(`<image href="${canvas.toDataURL("image/png")}" width="${w}" height="${h}"/>`,w,h)};
}
async function rasterFor(file,maxSide,state) {
  if(state.file!==file) { state.file=file;state.raster=readRaster(file,maxSide); }
  if(!state.raster) state.raster=readRaster(file,maxSide);
  return state.raster;
}
G.semitonos = {
  help:"Carga una imagen. Los puntos se agrandan en las zonas oscuras y se reducen en las claras.",
  fields:[file("image","Imagen","image/png,image/jpeg,image/webp"),range("step","Separación",10,4,40),range("angle","Ángulo",25,0,90),range("density","Densidad (%)",90,20,180),color("ink","Tinta","#24242b"),color("bg","Papel","#ffffff")],
  async render(v,{state}){
    const {w,h,light,original}=await rasterFor(v.image?.[0],650,state);
    const a=v.angle*Math.PI/180, d=Math.hypot(w,h)/2,s=v.step;
    let dots="";
    for(let j=-d;j<=d;j+=s) for(let i=-d;i<=d;i+=s) {
      const x=w/2+i*Math.cos(a)-j*Math.sin(a), y=h/2+i*Math.sin(a)+j*Math.cos(a);
      if(x<0||y<0||x>=w||y>=h) continue;
      const r=Math.sqrt(1-light(x,y)/255)*s*v.density/200;
      if(r>=.2) dots+=circle(x,y,r,v.ink);
    }
    return {svg:svg(rect(0,0,w,h,v.bg)+dots,w,h),original};
  }
};
function simplifyContour(points,tolerance){
  if(!tolerance) return points;
  const out=[points[0]], ranges=[[0,points.length-1]];
  while(ranges.length) {
    const [first,last]=ranges.pop(),a=points[first],b=points[last],dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy;
    let index=-1,worst=tolerance*tolerance;
    for(let i=first+1;i<last;i++){
      const [x,y]=points[i],t=den?Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/den)):0;
      const distance=(x-a[0]-dx*t)**2+(y-a[1]-dy*t)**2;
      if(distance>worst){worst=distance;index=i;}
    }
    if(index<0) out.push(b); else ranges.push([index,last],[first,index]);
  }
  return out.length>=4 ? out : [];
}
G.vectorizador = {
  help:"Sube una imagen que tenga buen contraste. Ajusta el umbral para definir la silueta y la simplificación para reducir puntos.",
  fields:[file("image","Imagen","image/png,image/jpeg,image/webp"),range("threshold","Umbral",128,1,254),range("simple","Simplificación",.6,0,4,.1),choices("tone","Trazar",["Zonas oscuras","Zonas claras"]),color("ink","Relleno","#222222")],
  async render(v,{state}){
    const {w,h,light,original}=await rasterFor(v.image?.[0],320,state),stride=w+1,mask=new Uint8Array(w*h);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) mask[y*w+x]=v.tone==="Zonas oscuras"?light(x,y)<v.threshold:light(x,y)>=v.threshold;
    const links=new Map();
    function edge(a,b){if(!links.has(a))links.set(a,[]);links.get(a).push(b);}
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const j=y*w+x,a=y*stride+x,b=a+1,c=b+stride,d=a+stride;
      if(!mask[j]) continue;
      if(!y||!mask[j-w])edge(a,b);
      if(x===w-1||!mask[j+1])edge(b,c);
      if(y===h-1||!mask[j+w])edge(c,d);
      if(!x||!mask[j-1])edge(d,a);
    }
    let d="",count=0;
    const coord=i=>[i%stride,Math.floor(i/stride)];
    for(const start of links.keys()){
      let at=start;
      const points=[coord(start)];
      do {
        const exits=links.get(at);
        if(!exits?.length)break;
        at=exits.pop();
        if(!exits.length) links.delete(points.at(-1)[1]*stride+points.at(-1)[0]);
        points.push(coord(at));
      } while(at!==start);
      if(at!==start) continue;
      const p=simplifyContour(points,v.simple);
      if(p.length>=4){count++;d+="M"+p.slice(0,-1).map(point).join("L")+"Z";}
    }
    return {svg:svg(path(d,v.ink,'fill-rule="evenodd"'),w,h),original,message:`${count} contornos vectoriales.`};
  }
};
