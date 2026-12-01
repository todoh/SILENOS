"use strict";

const IM={};
const bound=(n,min,max)=>Math.max(min,Math.min(max,n));
const quantity=(key,label,value,min,max,step=1)=>({key,label,value,min,max,step,type:"number"});
const slider=(key,label,value,min,max,step=1)=>({...quantity(key,label,value,min,max,step),type:"range"});
const select=(key,label,options,value=options[0])=>({key,label,value,options,type:"select"});
const check=(key,label,value=false)=>({key,label,value,type:"checkbox"});
const textField=(key,label,value="")=>({key,label,value,type:"text"});
const tint=(key,label,value="#ffffff")=>({key,label,value,type:"color"});
const upload=(key,label,multiple=false,accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif")=>({key,label,multiple,accept,type:"file",value:[]});
const buttonField=(label,run)=>({label,run});
const formatField=(value="PNG")=>select("format","Formato de descarga",["PNG","JPEG","WebP"],value);
const hexRGB=(hex)=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const rgbHex=(rgb)=>"#"+rgb.slice(0,3).map(x=>x.toString(16).padStart(2,"0")).join("");
const luma=(r,g,b)=>.2126*r+.7152*g+.0722*b;
const dims=({width,height})=>`${width} × ${height} px`;
const basename=(name)=>name.replace(/\.[^.]+$/,"").replace(/[\\/:*?"<>|\u0000-\u001f]/g,"-").slice(0,90)||"imagen";
const sizeText=(n)=>new Intl.NumberFormat("es-ES",{maximumFractionDigits:1}).format(n/1024)+" KB";
function canvasOf(width,height){
  width=Math.round(width);height=Math.round(height);
  if(!Number.isFinite(width*height)||width<1||height<1||width>16384||height>16384||width*height>25000000)throw Error("El resultado supera el límite de 25 megapíxeles o 16 384 px por lado. Reduce las dimensiones.");
  const canvas=document.createElement("canvas");
  canvas.width=width;canvas.height=height;
  return canvas;
}
const paint=canvas=>canvas.getContext("2d",{willReadFrequently:true});
function copyCanvas(src){const out=canvasOf(src.width,src.height);paint(out).drawImage(src,0,0);return out;}
function resized(src,w,h,smooth=true){const out=canvasOf(w,h),ctx=paint(out);ctx.imageSmoothingEnabled=smooth;ctx.drawImage(src,0,0,out.width,out.height);return out;}
function previewOf(src,limit=1200){
  const scale=Math.min(1,limit/Math.max(src.width,src.height));
  return resized(src,Math.max(1,Math.round(src.width*scale)),Math.max(1,Math.round(src.height*scale)));
}
function cropImage(src,x,y,w,h){
  const out=canvasOf(w,h);
  paint(out).drawImage(src,x,y,w,h,0,0,w,h);
  return out;
}
function centered(ctx,image,x,y,w,h,{fit="Cubrir",zoom=100,offsetX=0,offsetY=0}={}){
  const scale=(fit==="Cubrir"?Math.max:Math.min)(w/image.width,h/image.height)*zoom/100;
  const iw=image.width*scale,ih=image.height*scale;
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  ctx.drawImage(image,x+(w-iw)/2+offsetX*w/100,y+(h-ih)/2+offsetY*h/100,iw,ih);
  ctx.restore();
}
async function decodePhoto(file){
  if(file.size>50000000)throw Error(file.name+": el archivo supera los 50 MB.");
  const head=new Uint8Array(await file.slice(0,32).arrayBuffer()),signature=String.fromCharCode(...head);
  if(!(head[0]===137&&signature.slice(1,4)==="PNG")&&!(head[0]===255&&head[1]===216)&&!signature.startsWith("GIF8")&&!signature.startsWith("BM")&&!(signature.startsWith("RIFF")&&signature.slice(8,12)==="WEBP")&&!(signature.slice(4,8)==="ftyp"&&/avif|avis/.test(signature.slice(8))))throw Error(file.name+": selecciona una imagen compatible.");
  const url=URL.createObjectURL(file);
  try{
    const image=new Image();
    image.src=url;
    await image.decode();
    const canvas=canvasOf(image.naturalWidth,image.naturalHeight);
    paint(canvas).drawImage(image,0,0);
    return {canvas,file,name:basename(file.name)};
  }catch(error){
    if(error instanceof DOMException)throw Error(file.name+": el navegador no pudo leer esta imagen.");
    throw error;
  }finally{URL.revokeObjectURL(url);}
}
async function encodePhoto(src,format="PNG",quality=.9,background="#ffffff"){
  const mime={PNG:"image/png",JPEG:"image/jpeg",WebP:"image/webp"}[format];
  let canvas=src;
  if(format==="JPEG"){
    canvas=canvasOf(src.width,src.height);const ctx=paint(canvas);
    ctx.fillStyle=background;ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(src,0,0);
  }
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,mime,quality));
  if(!blob||blob.type!==mime)throw Error("El navegador no puede exportar el formato elegido.");
  return blob;
}
const extension=format=>({PNG:"png",JPEG:"jpg",WebP:"webp"}[format]);
function saveFile(name,blob){
  const url=URL.createObjectURL(blob),link=document.createElement("a");
  link.href=url;link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
const jsonFile=data=>new Blob([JSON.stringify(data,null,2)],{type:"application/json"});
async function zipPhotos(entries){
  const enc=new TextEncoder(),chunks=[],directory=[];
  let offset=0,dirSize=0;
  const crcTable=Uint32Array.from({length:256},(_,n)=>{for(let bit=0;bit<8;bit++)n=(n>>>1)^((n&1)?0xedb88320:0);return n;});
  for(const [name,content] of entries){
    const filename=enc.encode(name),raw=new Uint8Array(await content.arrayBuffer());
    let crc=0xffffffff;
    for(const byte of raw)crc=(crc>>>8)^crcTable[(crc^byte)&255];
    crc=(crc^0xffffffff)>>>0;
    const local=new DataView(new ArrayBuffer(30)),central=new DataView(new ArrayBuffer(46));
    local.setUint32(0,0x04034b50,true);local.setUint16(4,20,true);local.setUint16(6,0x800,true);local.setUint16(12,33,true);
    local.setUint32(14,crc,true);local.setUint32(18,raw.length,true);local.setUint32(22,raw.length,true);local.setUint16(26,filename.length,true);
    central.setUint32(0,0x02014b50,true);central.setUint16(4,20,true);central.setUint16(6,20,true);central.setUint16(8,0x800,true);central.setUint16(14,33,true);
    central.setUint32(16,crc,true);central.setUint32(20,raw.length,true);central.setUint32(24,raw.length,true);central.setUint16(28,filename.length,true);central.setUint32(42,offset,true);
    chunks.push(local.buffer,filename,raw);directory.push(central.buffer,filename);
    offset+=30+filename.length+raw.length;dirSize+=46+filename.length;
    if(offset>250000000)throw Error("El paquete supera los 250 MB. Prueba con menos imágenes o con un formato más ligero.");
  }
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);end.setUint16(8,entries.length,true);end.setUint16(10,entries.length,true);end.setUint32(12,dirSize,true);end.setUint32(16,offset,true);
  return new Blob([...chunks,...directory,end.buffer],{type:"application/zip"});
}
function pixelEdit(src,fn){
  const out=copyCanvas(src),ctx=paint(out),image=ctx.getImageData(0,0,out.width,out.height);
  fn(image.data,out.width,out.height);ctx.putImageData(image,0,0);
  return out;
}
function histogram(src){
  const original=previewOf(src,384),data=paint(original).getImageData(0,0,original.width,original.height).data;
  const bins=new Uint32Array(256);
  for(let i=0;i<data.length;i+=4)if(data[i+3])bins[Math.round(luma(data[i],data[i+1],data[i+2]))]++;
  return bins;
}
function graphInfo(bins,{threshold,curve,points}={}){
  const out=canvasOf(320,145),ctx=paint(out),max=Math.max(1,...bins);
  ctx.fillStyle="#f5f6f9";ctx.fillRect(0,0,320,145);
  ctx.fillStyle="#8592a5";
  bins.forEach((n,i)=>ctx.fillRect(15+i*290/256,130-110*Math.sqrt(n/max),1.25,110*Math.sqrt(n/max)));
  ctx.strokeStyle="#b3232d";ctx.lineWidth=2;ctx.beginPath();
  if(threshold!==undefined){const x=15+290*threshold/255;ctx.moveTo(x,10);ctx.lineTo(x,130);}
  if(curve)curve.forEach((y,x)=>{const px=15+x*290/255,py=130-y*115/255;if(x)ctx.lineTo(px,py);else ctx.moveTo(px,py);});
  ctx.stroke();
  if(points){ctx.fillStyle="#b3232d";for(const [x,y] of points){ctx.beginPath();ctx.arc(15+x*290/255,130-y*115/255,4,0,Math.PI*2);ctx.fill();}}
  return out;
}
function drawGuide(src,draw){
  const canvas=previewOf(src),ctx=paint(canvas);
  ctx.save();ctx.scale(canvas.width/src.width,canvas.height/src.height);draw(ctx);ctx.restore();
  return canvas;
}
function guideRect(ctx,x,y,w,h,scale){
  ctx.save();ctx.lineWidth=2*scale;ctx.strokeStyle="#ffffff";ctx.strokeRect(x,y,w,h);
  ctx.strokeStyle="#245fda";ctx.setLineDash([5*scale,4*scale]);ctx.strokeRect(x,y,w,h);ctx.restore();
}
const rectangle=(a,b)=>[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1])];
