"use strict";

const jpegOnly="image/jpeg,.jpg,.jpeg";
function jpegSegments(bytes){
  if(bytes[0]!==255||bytes[1]!==216)throw Error("Selecciona un archivo JPEG válido.");
  const segments=[];
  let pos=2,inScan=false;
  while(pos<bytes.length){
    if(inScan){
      while(pos<bytes.length&&bytes[pos]!==255)pos++;
      if(pos>=bytes.length)break;
      let next=pos+1;
      while(bytes[next]===255)next++;
      if(bytes[next]===0||(bytes[next]>=208&&bytes[next]<=215)){pos=next+1;continue;}
      inScan=false;
    }
    const start=pos;
    if(bytes[pos++]!==255)throw Error("La estructura del JPEG no es válida.");
    while(bytes[pos]===255)pos++;
    const marker=bytes[pos++];
    if(marker===217){segments.push({marker,start,end:pos});return segments;}
    if(marker===1||(marker>=208&&marker<=215))continue;
    const length=bytes[pos]*256+bytes[pos+1],end=pos+length;
    if(length<2||!Number.isFinite(end)||end>bytes.length)throw Error("El JPEG contiene un segmento incompleto.");
    segments.push({marker,start,data:pos+2,end});pos=end;
    if(marker===218)inScan=true;
  }
  return segments;
}
const startsWithBytes=(raw,offset,value)=>[...value].every((c,i)=>raw[offset+i]===c.charCodeAt(0));
const baseExif={
  0x010f:"Fabricante",0x0110:"Cámara",0x0112:"Orientación",0x0131:"Software",0x0132:"Fecha de modificación",0x013b:"Autor",0x8298:"Copyright",0x010e:"Descripción"
};
const photoExif={
  0x829a:"Tiempo de exposición (s)",0x829d:"Apertura",0x8827:"ISO",0x9003:"Fecha de captura",0x9004:"Fecha de digitalización",0x9011:"Zona horaria de captura",0x9204:"Compensación EV",0x9209:"Flash",0x920a:"Distancia focal (mm)",0xa002:"Ancho EXIF",0xa003:"Alto EXIF",0xa405:"Equivalente de 35 mm",0xa431:"Número de serie de cámara",0xa433:"Fabricante de lente",0xa434:"Lente",0xa435:"Número de serie de lente"
};
function readTIFF(bytes,start,end){
  if(end-start<8)return {};
  const view=new DataView(bytes.buffer,bytes.byteOffset+start,end-start);
  const endian=view.getUint16(0),little=endian===0x4949;
  if((!little&&endian!==0x4d4d)||view.getUint16(2,little)!==42)return {};
  const u16=i=>view.getUint16(i,little),u32=i=>view.getUint32(i,little),i32=i=>view.getInt32(i,little);
  const sizes={1:1,2:1,3:2,4:4,5:8,6:1,7:1,8:2,9:4,10:8,11:4,12:8};
  function entries(offset){
    const map=new Map();
    if(!Number.isInteger(offset)||offset<8||offset+2>view.byteLength)return map;
    const count=Math.min(u16(offset),512);
    for(let i=0;i<count;i++){
      const at=offset+2+i*12;
      if(at+12>view.byteLength)break;
      const tag=u16(at),type=u16(at+2),n=u32(at+4),len=(sizes[type]||0)*n;
      if(!len||len>8192)continue;
      const pos=len<=4?at+8:u32(at+8);
      if(pos+len>view.byteLength)continue;
      if(type===2){
        const text=new TextDecoder().decode(bytes.subarray(start+pos,start+pos+len)).split("\0")[0].trim();
        if(text)map.set(tag,text);
        continue;
      }
      const values=[];
      for(let j=0;j<Math.min(n,16);j++){
        const p=pos+j*sizes[type];
        if(type===5||type===10){const num=type===5?u32:i32,div=num(p+4);values.push(div?num(p)/div:0);}
        else if(type===3)values.push(u16(p));
        else if(type===4)values.push(u32(p));
        else if(type===9)values.push(i32(p));
        else if(type===1||type===7)values.push(view.getUint8(p));
      }
      if(values.length)map.set(tag,values.length===1?values[0]:values);
    }
    return map;
  }
  const general=entries(u32(4)),photo=entries(general.get(0x8769)),gps=entries(general.get(0x8825)),details={};
  for(const [map,names] of [[general,baseExif],[photo,photoExif]])for(const [tag,value] of map)if(names[tag])details[names[tag]]=value;
  const coordinates=(value,ref)=>Array.isArray(value)&&value.length===3?Math.round((value[0]+value[1]/60+value[2]/3600)*(ref==="S"||ref==="W"?-1:1)*1e7)/1e7:null;
  const lat=coordinates(gps.get(2),gps.get(1)),lon=coordinates(gps.get(4),gps.get(3));
  if(general.has(0x8825))details.GPS="Presente";
  if(lat!==null&&lon!==null){details.Latitud=lat;details.Longitud=lon;}
  return details;
}
async function metadata(photo,state){
  if(state.metadata?.photo===photo)return state.metadata;
  const bytes=new Uint8Array(await photo.file.arrayBuffer()),segments=jpegSegments(bytes);
  const exif=segments.find(s=>s.marker===225&&startsWithBytes(bytes,s.data,"Exif\0\0"));
  const details=exif?readTIFF(bytes,exif.data+6,exif.end):{};
  const result={photo,segments,details,exif};state.metadata=result;return result;
}
function metadataSummary(segments){
  const counts={APP1:0,APP13:0,Comentarios:0};
  for(const s of segments){
    if(s.marker===225)counts.APP1++;
    if(s.marker===237)counts.APP13++;
    if(s.marker===254)counts.Comentarios++;
  }
  return counts;
}
IM["inspector-exif"]={
  help:"Selecciona un JPEG para ver los campos EXIF disponibles. El informe JSON incluye los datos GPS si están presentes.",
  accept:jpegOnly,
  primaryLabel:"Descargar informe JSON",
  fields:[],
  async render([photo],v,{state}){
    const m=await metadata(photo,state);
    const details={"Archivo":photo.file.name,"Dimensiones visibles":dims(photo.canvas),...m.details};
    return {canvas:photo.canvas,details,message:m.exif?Object.keys(m.details).length+" campos EXIF reconocidos.":"Este JPEG no contiene un bloque EXIF."};
  },
  save(r,v,{state}){saveFile(state.photos[0].name+"-exif.json",jsonFile(r.details));}
};
IM["eliminar-exif"]={
  help:"Quita EXIF, XMP, IPTC y comentarios del JPEG. El perfil de color se conserva cuando basta con retirar segmentos. Si hay que aplicar la orientación, se genera un JPEG nuevo.",
  accept:jpegOnly,
  fields:[],
  async render([photo],v,{state}){
    const m=await metadata(photo,state),counts=metadataSummary(m.segments);
    const orientation=Number(m.details["Orientación"]||1);
    let blob;
    if(orientation>=2&&orientation<=8)blob=await encodePhoto(photo.canvas,"JPEG",.98);
    else{
      const parts=[];let from=0;
      for(const s of m.segments)if([225,237,254].includes(s.marker)){parts.push(photo.file.slice(from,s.start));from=s.end;}
      const end=m.segments.at(-1)?.marker===217?m.segments.at(-1).end:photo.file.size;
      parts.push(photo.file.slice(from,end));blob=new Blob(parts,{type:"image/jpeg"});
    }
    const descriptors={...counts};
    if(m.details.GPS)descriptors.GPS="Eliminado";
    return {canvas:photo.canvas,blob,format:"JPEG",details:descriptors,message:`${sizeText(photo.file.size)} → ${sizeText(blob.size)} · ${orientation>=2&&orientation<=8?"Orientación aplicada a los píxeles.":"Píxeles JPEG conservados."}`};
  }
};
