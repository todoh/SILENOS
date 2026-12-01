"use strict";

function photoIndex(v,photos,key="index"){return bound(Math.round(v[key])-1,0,photos.length-1);}
function reorderPhoto(direction){return ({state,values,set})=>{
  const photos=state.photos;
  if(!photos?.length)return;
  const from=photoIndex(values,photos),to=bound(from+direction,0,photos.length-1);
  if(from!==to){[photos[from],photos[to]]=[photos[to],photos[from]];set("index",to+1);}
};}
const orderFields=()=>[quantity("index","Número de foto",1,1,36),buttonField("Mover foto antes",reorderPhoto(-1)),buttonField("Mover foto después",reorderPhoto(1))];
function labelFit(ctx,text,x,y,w){
  const chars=Array.from(text);
  while(chars.length>1&&ctx.measureText(chars.join("")).width>w)chars.pop();
  const trimmed=chars.join("");
  ctx.fillText(trimmed===text?trimmed:trimmed.slice(0,-1)+"…",x,y,w);
}
function photoGrid(photos,v,{labels=false,fit="Cubrir",edits=null}={}){
  const cols=Math.min(Math.round(v.cols),photos.length),rows=Math.ceil(photos.length/cols),w=Math.round(v.width),gap=Math.min(v.gap,Math.floor((w-cols)/(cols+1)));
  const cellW=Math.max(1,Math.floor((w-(cols+1)*gap)/cols));
  const cellH=Math.max(1,Math.round(cellW/v.ratio));
  const labelH=labels?bound(Math.round(cellW*.14),21,48):0;
  const h=rows*(cellH+labelH)+(rows+1)*gap;
  const out=canvasOf(w,h),ctx=paint(out);
  ctx.fillStyle=v.bg;ctx.fillRect(0,0,w,h);
  photos.forEach((photo,i)=>{
    const x=gap+(i%cols)*(cellW+gap),y=gap+Math.floor(i/cols)*(cellH+labelH+gap);
    centered(ctx,photo.canvas,x,y,cellW,cellH,{fit,...edits?.get(photo)});
    if(labels){ctx.fillStyle=v.ink;ctx.font=`${Math.max(12,Math.round(labelH*.48))}px system-ui`;ctx.textAlign="center";labelFit(ctx,photo.file.name,x+cellW/2,y+cellH+labelH*.7,cellW);}
  });
  return out;
}
IM.collages={
  help:"Selecciona varias fotos. Usa el número de foto para cambiar su orden o ajustar el encuadre de esa celda.",
  multiple:true,
  fields:[slider("cols","Columnas",3,1,6),quantity("width","Ancho final (px)",1200,360,4200),slider("gap","Separación (px)",14,0,60),select("ratio","Proporción de las celdas",["1:1","4:3","16:9","9:16"]),tint("bg","Fondo","#f0eef1"),select("fit","Ajuste de fotos",["Cubrir","Contener"]),...orderFields(),
    slider("zoom","Zoom de la foto seleccionada (%)",100,100,300),slider("offsetX","Desplazamiento horizontal (%)",0,-50,50),slider("offsetY","Desplazamiento vertical (%)",0,-50,50),formatField()],
  loaded({state,set}){state.edits=new Map();set("index",1);set("zoom",100);set("offsetX",0);set("offsetY",0);},
  change(key,{state,values,set}){
    if(!state.photos?.length)return;
    const p=state.photos[photoIndex(values,state.photos)];
    if(key==="index"){
      const e=state.edits.get(p)||{zoom:100,offsetX:0,offsetY:0};
      for(const [k,value] of Object.entries(e))set(k,value);
    }
    if(["zoom","offsetX","offsetY"].includes(key))state.edits.set(p,{zoom:values.zoom,offsetX:values.offsetX,offsetY:values.offsetY});
  },
  render(photos,v,{state}){
    const ratios={"1:1":1,"4:3":4/3,"16:9":16/9,"9:16":9/16};
    const canvas=photoGrid(photos,{...v,ratio:ratios[v.ratio]},{fit:v.fit,edits:state.edits});
    return {canvas,message:`${photos.length} fotos · ${dims(canvas)} · Foto seleccionada: ${photos[photoIndex(v,photos)].file.name}.`};
  }
};
IM["hoja-contactos"]={
  help:"Selecciona varias fotos y cambia su orden mediante el número de foto. Imprime la hoja desde el navegador.",
  multiple:true,
  fields:[slider("cols","Columnas",4,1,8),quantity("width","Ancho final (px)",1400,400,3500),slider("gap","Margen (px)",16,2,42),check("labels","Mostrar nombres",true),tint("bg","Fondo"),tint("ink","Color de texto","#171820"),...orderFields()],
  loaded({set}){set("index",1);},
  render(photos,v){const canvas=photoGrid(photos,{...v,ratio:1.35},{fit:"Contener",labels:v.labels});return {canvas,message:`${photos.length} miniaturas · ${dims(canvas)}.`};},
  exports:[buttonField("Imprimir hoja",()=>window.print())]
};
function stamp(photo,v,logo){
  const out=copyCanvas(photo.canvas),ctx=paint(out),w=out.width,h=out.height;
  const margin=Math.min(w,h)*v.margin/100;
  ctx.globalAlpha=v.opacity/100;
  const [vertical,horizontal]=v.position.split(" · ");
  const pos=(total,item,direction)=>direction==="Centro"?(total-item)/2:direction==="Derecha"||direction==="Abajo"?total-item-margin:margin;
  if(v.kind==="Logotipo"&&logo){
    const scale=Math.min(w*v.size/100/logo.width,(h-margin*2)/logo.height);
    const iw=logo.width*scale,ih=logo.height*scale;
    ctx.drawImage(logo,pos(w,iw,horizontal),pos(h,ih,vertical),iw,ih);
  }else if(v.kind==="Texto"&&v.text){
    const font=Math.max(1,Math.round(Math.min(w,h)*v.size/250));
    ctx.font=`700 ${font}px system-ui`;ctx.fillStyle=v.ink;ctx.textBaseline="top";
    const textWidth=Math.min(w-margin*2,ctx.measureText(v.text).width);
    ctx.fillText(v.text,pos(w,textWidth,horizontal),pos(h,font*1.2,vertical),textWidth);
  }
  return out;
}
IM["marcas-agua"]={
  help:"Elige texto o logotipo y aplica la marca a todo el lote. Cambia el número para revisar cada imagen.",
  multiple:true,
  fields:[select("kind","Marca",["Texto","Logotipo"]),textField("text","Texto","SILENOS"),upload("logo","Archivo del logotipo"),tint("ink","Color de texto"),select("position","Posición",["Abajo · Derecha","Abajo · Izquierda","Arriba · Derecha","Arriba · Izquierda","Centro · Centro"]),slider("size","Tamaño (%)",20,2,85),slider("margin","Margen (%)",5,0,25),slider("opacity","Opacidad (%)",72,0,100),quantity("index","Número de foto",1,1,36),formatField()],
  loaded({set}){set("index",1);},
  render(photos,v,{state}){
    if(v.kind==="Logotipo"&&!state.logo)throw Error("Selecciona un archivo para el logotipo.");
    const photo=photos[photoIndex(v,photos)],canvas=stamp(photo,v,state.logo?.canvas);
    return {canvas,name:photo.name,message:`${photo.file.name} · ${dims(canvas)} · ${photos.length} imágenes en el lote.`};
  },
  exports:[buttonField("Descargar lote ZIP",async(_,v,{state})=>{
    const photos=[...state.photos],logo=state.logo?.canvas,entries=[];
    for(const [i,photo] of photos.entries())entries.push([`${i+1}-${photo.name}.${extension(v.format)}`,await encodePhoto(stamp(photo,v,logo),v.format)]);
    saveFile("marcas-de-agua.zip",await zipPhotos(entries));
  })]
};
IM.marcos={
  help:"El borde exterior aumenta el tamaño. El borde interior se dibuja sobre la imagen. El margen añade espacio alrededor.",
  fields:[select("kind","Tipo de borde",["Exterior","Interior"]),quantity("width","Grosor del borde (px)",24,0,600),quantity("margin","Margen exterior (px)",16,0,600),quantity("round","Radio de esquinas (px)",32,0,600),tint("ink","Color del borde","#b3232d"),tint("bg","Color del margen"),check("transparent","Margen y esquinas transparentes"),formatField()],
  compare:true,
  render([{canvas:c}],v){
    const outside=v.kind==="Exterior"?v.width:0,pad=v.margin+outside,out=canvasOf(c.width+2*pad,c.height+2*pad),ctx=paint(out);
    if(!v.transparent){ctx.fillStyle=v.bg;ctx.fillRect(0,0,out.width,out.height);}
    if(outside){ctx.fillStyle=v.ink;ctx.beginPath();ctx.roundRect(v.margin,v.margin,c.width+outside*2,c.height+outside*2,v.round+outside);ctx.fill();}
    ctx.save();ctx.beginPath();ctx.roundRect(pad,pad,c.width,c.height,v.round);ctx.clip();ctx.drawImage(c,pad,pad);
    if(v.kind==="Interior"&&v.width){
      ctx.strokeStyle=v.ink;ctx.lineWidth=v.width*2;ctx.beginPath();ctx.roundRect(pad,pad,c.width,c.height,v.round);ctx.stroke();
    }
    ctx.restore();return out;
  }
};
IM.comparador={
  help:"Selecciona dos imágenes en orden: antes y después. Ajusta la posición y escala de la segunda para alinear ambas.",
  empty:"Selecciona las dos imágenes que quieres comparar.",
  multiple:true,
  fields:[select("mode","Vista",["Deslizador","Lado a lado"]),slider("split","Parte visible de la imagen anterior (%)",50,0,100),slider("scale","Escala de la segunda (%)",100,25,200),slider("x","Alineación horizontal (%)",0,-100,100),slider("y","Alineación vertical (%)",0,-100,100)],
  draw(phase,p,{values,set}){if(values.mode!=="Deslizador"||phase==="cancel")return false;set("split",Math.round(p[0]*100));},
  render(photos,v){
    if(photos.length!==2)throw Error("Selecciona exactamente dos imágenes.");
    const source=photos[0].canvas,b=photos[1].canvas,side=v.mode==="Lado a lado";
    const scale=side?Math.min(1,8192/source.width,Math.sqrt(25000000/(2*source.width*source.height))):1;
    const a=scale<1?resized(source,Math.max(1,Math.floor(source.width*scale)),Math.max(1,Math.floor(source.height*scale))):source;
    const out=canvasOf(a.width*(side?2:1),a.height),ctx=paint(out);
    ctx.drawImage(a,0,0);
    const x=side?a.width:Math.round(a.width*v.split/100),w=out.width-x;
    ctx.save();ctx.clearRect(x,0,w,a.height);ctx.beginPath();ctx.rect(x,0,w,a.height);ctx.clip();
    centered(ctx,b,side?a.width:0,0,a.width,a.height,{fit:"Contener",zoom:v.scale,offsetX:v.x,offsetY:v.y});
    ctx.restore();
    const preview=previewOf(out);
    if(!side){const overlay=paint(preview);overlay.fillStyle="#245fda";overlay.fillRect(x*preview.width/out.width-1,0,2,preview.height);}
    return {canvas:out,preview,message:side?`Antes: ${photos[0].file.name} · Después: ${photos[1].file.name}.`:`Antes ${v.split} % · Después ${100-v.split} %.`};
  }
};
function favicon(src,size,v){
  const out=canvasOf(size,size),ctx=paint(out),margin=size*v.margin/100;
  if(v.fill){ctx.fillStyle=v.bg;ctx.fillRect(0,0,size,size);}
  centered(ctx,src,margin,margin,size-2*margin,size-2*margin,{fit:v.fit});
  return out;
}
async function icoFrom(entries){
  const header=new DataView(new ArrayBuffer(6+entries.length*16));
  header.setUint16(2,1,true);header.setUint16(4,entries.length,true);
  let offset=header.byteLength;
  entries.forEach(([size,blob],i)=>{
    const at=6+i*16;
    header.setUint8(at,size%256);header.setUint8(at+1,size%256);header.setUint16(at+4,1,true);header.setUint16(at+6,32,true);
    header.setUint32(at+8,blob.size,true);header.setUint32(at+12,offset,true);offset+=blob.size;
  });
  return new Blob([header.buffer,...entries.map(e=>e[1])],{type:"image/x-icon"});
}
IM.favicons={
  help:"Ajusta el encuadre y el margen. La vista previa muestra el icono a 16, 32, 48 y 180 píxeles.",
  fields:[select("fit","Encuadre",["Contener","Cubrir"]),slider("margin","Margen (%)",10,0,40),check("fill","Añadir fondo"),tint("bg","Color de fondo")],
  primaryLabel:"Descargar paquete ZIP",
  render([{canvas:c}],v){
    const preview=canvasOf(390,210),ctx=paint(preview);
    ctx.font="13px system-ui";ctx.textAlign="center";ctx.fillStyle="#1c2536";
    [16,32,48,180].forEach((size,i)=>{const x=[40,105,170,286][i];ctx.drawImage(favicon(c,size,v),x-size/2,95-size/2);ctx.fillText(size+" px",x,200);});
    return {canvas:favicon(c,180,v),preview,message:"Incluye ICO, PNG de 16, 32, 48, 180 y 192 px y etiquetas HTML."};
  },
  async save(_,v,{state}){
    const c=state.photos[0].canvas,icons=[];
    for(const size of [16,32,48,180,192])icons.push([size,await encodePhoto(favicon(c,size,v))]);
    const html='<link rel="icon" href="favicon.ico">\n<link rel="icon" type="image/png" sizes="32x32" href="favicon-32.png">\n<link rel="apple-touch-icon" href="favicon-180.png">\n';
    saveFile("favicons.zip",await zipPhotos([...icons.map(([s,b])=>["favicon-"+s+".png",b]),["favicon.ico",await icoFrom(icons.slice(0,3))],["etiquetas.html",new Blob([html],{type:"text/html"})]]));
  },
  exports:[buttonField("Descargar PNG 180 px",async r=>saveFile("favicon-180.png",await encodePhoto(r.canvas)))]
};
function tilesFor(c,v){
  const sized=v.mode==="Medidas por pieza",w=Math.round(v.w),h=Math.round(v.h);
  const cols=sized?Math.ceil(c.width/w):Math.min(c.width,Math.round(v.cols)),rows=sized?Math.ceil(c.height/h):Math.min(c.height,Math.round(v.rows));
  if(cols*rows>225)throw Error("El límite es de 225 piezas. Aumenta su tamaño o reduce las filas y columnas.");
  const list=[];
  for(let r=0;r<rows;r++)for(let col=0;col<cols;col++){
    const x=sized?col*w:Math.floor(col*c.width/cols),y=sized?r*h:Math.floor(r*c.height/rows);
    const tw=sized?Math.min(w,c.width-x):Math.floor((col+1)*c.width/cols)-x,th=sized?Math.min(h,c.height-y):Math.floor((r+1)*c.height/rows)-y;
    if(sized&&v.edges==="Omitir piezas parciales"&&(tw<w||th<h))continue;
    list.push({x,y,w:tw,h:th,outW:sized&&v.edges==="Rellenar bordes"?w:tw,outH:sized&&v.edges==="Rellenar bordes"?h:th,r,col});
  }
  if(!list.length)throw Error("No hay piezas completas con esas medidas.");
  return list;
}
IM.mosaicos={
  help:"Define filas y columnas o indica el tamaño exacto de cada pieza. La cuadrícula muestra los cortes.",
  fields:[select("mode","Modo",["Filas y columnas","Medidas por pieza"]),slider("cols","Columnas",3,1,15),slider("rows","Filas",3,1,15),quantity("w","Ancho de pieza (px)",256,1,4096),quantity("h","Alto de pieza (px)",256,1,4096),select("edges","Piezas parciales",["Conservar","Rellenar bordes","Omitir piezas parciales"]),formatField()],
  primaryLabel:"Descargar piezas ZIP",
  render([{canvas:c}],v){
    const tiles=tilesFor(c,v),s=Math.max(1,Math.max(c.width,c.height)/650);
    return {canvas:c,tiles,preview:drawGuide(c,ctx=>{for(const t of tiles)guideRect(ctx,t.x,t.y,t.w,t.h,s);}),message:`${tiles.length} piezas · ${dims(c)} en total.`};
  },
  async save(r,v,{state}){
    const c=state.photos[0].canvas,entries=[];
    for(const t of r.tiles){
      const tile=canvasOf(t.outW,t.outH);
      paint(tile).drawImage(c,t.x,t.y,t.w,t.h,0,0,t.w,t.h);
      entries.push([`fila-${String(t.r+1).padStart(2,"0")}_col-${String(t.col+1).padStart(2,"0")}.${extension(v.format)}`,await encodePhoto(tile,v.format)]);
    }
    saveFile("mosaicos.zip",await zipPhotos(entries));
  }
};
function panoramaPositions(photos,v,state){
  const height=Math.round(v.height);
  let next=0;
  return photos.map(photo=>{
    const scale=height/photo.canvas.height,width=Math.max(1,Math.round(photo.canvas.width*scale)),edit=state.positions.get(photo)||[0,0];
    const pos={photo,x:Math.round(next+edit[0]),y:Math.round(edit[1]),width,height};
    next+=width*(1-v.overlap/100);
    return pos;
  });
}
IM.panoramicas={
  help:"Ordena las fotos y ajusta el solapamiento inicial. Selecciona una foto por su número y arrastra sobre la vista previa para alinearla.",
  multiple:true,
  fields:[quantity("height","Altura por foto (px)",720,120,2200),slider("overlap","Solapamiento inicial (%)",25,0,80),slider("blend","Suavizado de cada unión (%)",100,0,100),...orderFields(),quantity("x","Ajuste horizontal de la foto (px)",0,-8000,8000),quantity("y","Ajuste vertical de la foto (px)",0,-3000,3000),check("trim","Recortar franjas superior e inferior"),formatField()],
  loaded({state,set}){state.positions=new Map();state.drag=null;set("index",1);set("x",0);set("y",0);},
  change(key,{state,values,set}){
    if(!state.photos?.length)return;
    const photo=state.photos[photoIndex(values,state.photos)];
    if(key==="index"){const [x,y]=state.positions.get(photo)||[0,0];set("x",x);set("y",y);}
    if(key==="x"||key==="y")state.positions.set(photo,[values.x,values.y]);
  },
  draw(phase,p,{state,values:v,set}){
    if(phase==="cancel"||phase==="up"){state.drag=null;return;}
    if(phase==="down"&&state.viewport){
      const photo=state.photos[photoIndex(v,state.photos)];
      state.drag={start:p,photo,offset:state.positions.get(photo)||[0,0],viewport:state.viewport};
      return;
    }
    if(!state.drag)return false;
    const {start,photo,offset,viewport:[l,t,r,b]}=state.drag;
    const x=bound(Math.round(offset[0]+(p[0]-start[0])*(r-l)),-8000,8000),y=bound(Math.round(offset[1]+(p[1]-start[1])*(b-t)),-3000,3000);
    state.positions.set(photo,[x,y]);set("x",x);set("y",y);
  },
  render(photos,v,{state}){
    if(photos.length<2)throw Error("Selecciona al menos dos fotos.");
    const list=panoramaPositions(photos,v,state);
    const bounds=[Math.min(...list.map(f=>f.x)),(v.trim?Math.max:Math.min)(...list.map(f=>f.y)),Math.max(...list.map(f=>f.x+f.width)),(v.trim?Math.min:Math.max)(...list.map(f=>f.y+f.height))];
    const [left,top,right,bottom]=state.viewport=state.drag?.viewport||bounds;
    if(bottom<=top)throw Error("Las fotos no comparten una franja vertical. Ajusta la posición o desactiva el recorte.");
    const out=canvasOf(right-left,bottom-top),ctx=paint(out);
    let prev=null;
    for(const f of list){
      const overlap=prev&&f.x>=prev.x&&f.y<prev.y+prev.height&&f.y+f.height>prev.y?Math.max(0,Math.min(f.width,prev.x+prev.width-f.x)):0;
      const fade=Math.round(overlap*v.blend/100);
      if(!fade)ctx.drawImage(f.photo.canvas,f.x-left,f.y-top,f.width,f.height);
      else{
        const layer=resized(f.photo.canvas,f.width,f.height),layerCtx=paint(layer);
        const coveredTop=Math.max(0,prev.y-f.y),coveredBottom=Math.min(f.height,prev.y+prev.height-f.y);
        const g=layerCtx.createLinearGradient(0,0,fade,0);g.addColorStop(0,"#000");g.addColorStop(1,"#0000");
        layerCtx.globalCompositeOperation="destination-out";layerCtx.fillStyle=g;
        layerCtx.fillRect(0,coveredTop,fade,coveredBottom-coveredTop);
        ctx.drawImage(layer,f.x-left,f.y-top);
      }
      prev=f;
    }
    const selected=list[photoIndex(v,photos)],preview=drawGuide(out,ctx=>guideRect(ctx,selected.x-left,selected.y-top,selected.width,selected.height,Math.max(1,out.width/700)));
    return {canvas:out,preview,canExport:!state.drag,message:`${photos.length} fotos · ${dims(out)} · Foto seleccionada: ${selected.photo.file.name}.`};
  }
};
