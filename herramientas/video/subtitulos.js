"use strict";

const vSubFile=vFile("subs","Abrir subtítulos",".srt,.vtt,text/vtt,text/plain");
const vSubText=vArea("source","O pega aquí tus subtítulos");
const vSubOut=vSelect("subFormat","Formato de descarga",["SRT","WebVTT"]);
const vExampleSubs="1\n00:00:00,500 --> 00:00:02,500\nPrimer subtítulo.\n\n2\n00:00:03,000 --> 00:00:05,000\nSegundo subtítulo.";
const vParseTime=s=>{
  const m=s.match(/^(?:(\d{2,}):)?([0-5]\d):([0-5]\d)[.,](\d{3})$/);
  return m?Number(m[1]||0)*3600+Number(m[2])*60+Number(m[3])+Number(m[4])/1000:null;
};
function vParseSub(source){
  const text=source.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n"),lines=text.split("\n");
  const format=/^WEBVTT(?:[ \t]|$)/.test(lines[0])?"WebVTT":"SRT";
  const rows=[],errors=[],extras=[];
  let i=0,header="";
  if(format==="WebVTT"){
    header=lines[i++].slice(6).trim();
    while(i<lines.length&&lines[i].trim()&&!lines[i].includes("-->"))extras.push({line:i+1,kind:"Cabecera",body:lines[i++]});
  }
  while(i<lines.length){
    if(!lines[i].trim()){i++;continue;}
    const first=i,block=[];
    while(i<lines.length&&lines[i].trim())block.push(lines[i++]);
    if(/^NOTE(?:\s|$)|^(?:STYLE|REGION)(?:\s|$)/.test(block[0])&&format==="WebVTT"){
      extras.push({line:first+1,kind:block[0].split(/\s/)[0],body:block.join("\n"),index:rows.length});continue;
    }
    const at=block[0].includes("-->")?0:1;
    const pattern=block[at]?.trim().match(/^(\S+)\s*-->\s*(\S+)(?:\s+(.+))?$/);
    const start=pattern?vParseTime(pattern[1]):null,end=pattern?vParseTime(pattern[2]):null;
    if(start===null||end===null){errors.push({line:first+at+1,message:"No se reconoció la línea de tiempos."});continue;}
    const content=block.slice(at+1).join("\n");
    if(end<=start)errors.push({line:first+at+1,message:"El fin no queda después del comienzo."});
    if(!content.trim())errors.push({line:first+at+1,message:"El subtítulo está vacío."});
    rows.push({id:at?block[0]:"",start,end,text:content,line:first+1,settings:pattern[3]||""});
  }
  return {format,rows,errors,extras,header};
}
function vSubClean(text){
  return text.replace(/<[^>]*>/g,"").replace(/&(?:amp|lt|gt|nbsp|lrm|rlm);/g,m=>({"&amp;":"&","&lt;":"<","&gt;":">","&nbsp;":" ","&lrm;":"","&rlm;":""})[m]);
}
function vSubSerialize(rows,format,meta={}){
  const vtt=format==="WebVTT",sep=vtt?".":",",extras=vtt?meta.extras||[]:[];
  const blocks=rows.map((r,i)=>[
    vtt?r.id||"":String(i+1),vClock(r.start,true,sep)+" --> "+vClock(r.end,true,sep)+(vtt&&r.settings?" "+r.settings:""),
    vtt||meta.format!=="WebVTT"?r.text:vSubClean(r.text)
  ].filter((x,j)=>x||j===2).join("\n"));
  const insertion=new Map();
  for(const e of extras)if(e.kind!=="Cabecera"){
    const at=Math.min(e.index||0,blocks.length);
    if(!insertion.has(at))insertion.set(at,[]);
    insertion.get(at).push(e.body);
  }
  const parts=[];
  for(let i=0;i<=blocks.length;i++){parts.push(...(insertion.get(i)||[]));if(i<blocks.length)parts.push(blocks[i]);}
  const metadata=extras.filter(e=>e.kind==="Cabecera").map(e=>e.body);
  const header=vtt?"WEBVTT"+(meta.header?" "+meta.header:"")+"\n"+(metadata.length?metadata.join("\n")+"\n":"")+"\n":"";
  return header+parts.join("\n\n")+(parts.length?"\n":"");
}
async function vImportSubs(_,files,ctx){
  const file=files[0];
  if(file.size>700000)throw Error("Selecciona un archivo de subtítulos de hasta 700 KB.");
  const text=await file.text();
  if(text.length>300000)throw Error("El archivo supera el límite de 300 000 caracteres.");
  ctx.set("source",text);ctx.refresh();
}
function vCachedSub(state,source){
  if(state.subSource!==source){state.subSource=source;state.parsed=vParseSub(source);}
  return state.parsed;
}
function vSubResult(ctx,rows,format,meta){
  const text=vSubSerialize(rows,format,meta),ext=format==="SRT"?"srt":"vtt";
  vSave("subtitulos."+ext,text,format==="SRT"?"application/x-subrip":"text/vtt");
  return rows.length+" subtítulos exportados en "+format+".";
}
function vSubReport(ctx,title,issues){
  ctx.info.replaceChildren(vEl("p",title));
  if(!issues.length)return;
  const node=vEl("div",null,"vi-review");
  for(const issue of issues.slice(0,400)){
    const row=vEl("div","Línea "+issue.line+" · "+issue.message),jump=vEl("button","Ir al bloque");
    jump.type="button";
    jump.onclick=()=>{
      const src=ctx.inputs.source;if(!src)return;
      const lines=src.value.split("\n");
      const a=lines.slice(0,issue.line-1).reduce((sum,l)=>sum+l.length+1,0);
      src.focus();src.setSelectionRange(a,a+(lines[issue.line-1]?.length||0));
      src.scrollTop=src.scrollHeight*(a/Math.max(1,src.value.length))-.25*src.clientHeight;
      if(ctx.isReady()&&issue.start!==undefined){ctx.media.currentTime=Math.min(ctx.media.duration,issue.start);}
    };
    row.append(jump);node.append(row);
  }
  if(issues.length>400)node.append(vEl("p","Se muestran los primeros 400 avisos."));
  ctx.info.append(node);
}
VI["convertir-subtitulos"]={
  help:"Abre un SRT o WebVTT, o pega el contenido. Elige el formato de salida y revisa los avisos antes de descargar.",
  empty:"La conversión aparecerá debajo de la vista previa.",fields:[vSubFile,vSubText,vSubOut],onFiles:vImportSubs,
  preview(ctx){
    const {state,values:v}=ctx,p=vCachedSub(state,v.source);
    if(state.conversionKey===JSON.stringify([v.source,v.subFormat]))return;
    state.conversionKey=JSON.stringify([v.source,v.subFormat]);
    const issues=[...p.errors];
    if(v.subFormat==="SRT"&&p.format==="WebVTT"){
      for(const e of p.extras)issues.push({line:e.line,message:e.kind+" solo existe en WebVTT y se omitirá."});
      for(const row of p.rows)if(row.settings||/<[^>]+>/.test(row.text))issues.push({line:row.line,message:"Se omitirán los ajustes de posición o las etiquetas de WebVTT."});
    }
    vSubReport(ctx,`${p.rows.length} bloques · ${issues.length} avisos.`,issues);
    if(p.rows.length)ctx.info.append(vEl("pre",vSubSerialize(p.rows,v.subFormat,p).slice(0,30000)));
  },
  actions:[vButton("Descargar subtítulos",ctx=>{
    const p=vParseSub(ctx.values.source),rows=p.rows.filter(r=>r.end>r.start&&r.text.trim());
    if(!rows.length)throw Error("No hay bloques válidos para convertir.");
    ctx.say(vSubResult(ctx,rows,ctx.values.subFormat,p)+(rows.length<p.rows.length||p.errors.length?" Se omitieron bloques inválidos.":""));
  },{primary:true,when:ctx=>!!ctx.values.source.trim()})]
};
function vShiftRows(p,v){
  let scale=1,offset=v.offset;
  if(v.mode==="Dos puntos de referencia"){
    if(v.b<=v.a||v.bt<=v.at)throw Error("Los segundos puntos deben quedar después de los primeros.");
    scale=(v.bt-v.at)/(v.b-v.a);offset+=v.at-v.a*scale;
  }
  return p.rows.filter(r=>r.end>r.start&&r.text.trim()).map(r=>{
    const start=Math.max(0,r.start*scale+offset),end=Math.max(0,r.end*scale+offset);
    return {...r,start,end,old:r.start,valid:end-start>=.001};
  });
}
VI["sincronizar-subtitulos"]={
  source:true,help:"Un desfase positivo retrasa el subtítulo. Para corregir deriva, indica dos tiempos originales y sus tiempos correctos.",
  fields:[vSubFile,vSubText,vSelect("mode","Corrección",["Desfase constante","Dos puntos de referencia"]),
    vNumber("offset","Desfase adicional (s)",0,-3600,3600,.001),vNumber("a","Primer tiempo original (s)",0,0,36000,.001),vNumber("at","Primer tiempo corregido (s)",0,0,36000,.001),
    vNumber("b","Segundo tiempo original (s)",60,0,36000,.001),vNumber("bt","Segundo tiempo corregido (s)",60,0,36000,.001),vSubOut],
  onFiles:vImportSubs,
  preview(ctx){
    const {state,values:v}=ctx,key=JSON.stringify(v);
    if(state.shiftKey===key)return;
    const p=vCachedSub(state,v.source),rows=vShiftRows(p,v);state.shiftKey=key;state.shifted=rows.filter(r=>r.valid);
    vSubReport(ctx,rows.length+" bloques · "+rows.filter(r=>!r.valid).length+" fuera del tiempo útil.",p.errors);
    if(rows.length){
      const sample=rows.slice(0,25).map(r=>vClock(r.old)+" → "+vClock(r.start)+" · "+r.text.split("\n")[0]);
      ctx.info.append(vEl("pre",sample.join("\n")));
    }
  },
  caption:ctx=>vSubClean(ctx.state.shifted?.find(r=>r.start<=ctx.media.currentTime&&ctx.media.currentTime<r.end)?.text||""),
  actions:[vButton("Descargar sincronizados",ctx=>{
    const p=vParseSub(ctx.values.source),rows=vShiftRows(p,ctx.values).filter(r=>r.valid);
    if(!rows.length)throw Error("No hay subtítulos válidos tras el ajuste.");
    ctx.say(vSubResult(ctx,rows,ctx.values.subFormat,p));
  },{primary:true,when:ctx=>!!ctx.values.source.trim()})]
};
function vValidateSubs(p,v,videoDuration){
  const issues=[...p.errors],sorted=[...p.rows].sort((a,b)=>a.start-b.start||a.end-b.end);
  let furthest=null;
  for(const r of sorted){
    const {start,end,line}=r,duration=end-start;
    const add=message=>issues.push({line,start,message});
    if(videoDuration&&end>videoDuration+.03)add("El fin supera la duración del vídeo.");
    if(duration>0){
      const lines=vSubClean(r.text).split("\n"),length=lines.map(l=>[...l].length),chars=length.reduce((a,b)=>a+b,0);
      if(chars/duration>v.cps)add(vFmt.format(chars/duration)+" caracteres/s. El límite es "+v.cps+".");
      if(Math.max(...length)>v.length)add("Una línea supera "+v.length+" caracteres.");
      if(lines.length>v.lines)add("El bloque supera "+v.lines+" líneas.");
      if(duration<v.minimum)add("Duración inferior a "+vSec(v.minimum)+".");
      if(duration>v.maximum)add("Duración superior a "+vSec(v.maximum)+".");
      if(furthest&&start<furthest.end-.0005)add("Se solapa con un bloque de la línea "+furthest.line+".");
      if(!furthest||end>furthest.end)furthest=r;
    }
  }
  return issues.sort((a,b)=>a.line-b.line);
}
VI["validar-subtitulos"]={
  source:true,help:"Abre o pega los subtítulos. Ajusta tus límites de lectura. El vídeo es opcional para comprobar la duración y saltar a un aviso.",
  fields:[vSubFile,vSubText,vNumber("cps","Máximo de caracteres por segundo",17,1,120),vNumber("length","Máximo por línea",42,1,500),vNumber("lines","Máximo de líneas por bloque",2,1,15),vNumber("minimum","Duración mínima (s)",.75,0,20,.05),vNumber("maximum","Duración máxima (s)",7,.1,60,.1)],
  onFiles:vImportSubs,
  preview(ctx){
    const {state,values:v}=ctx,key=JSON.stringify([v,ctx.isReady()?ctx.media.duration:0]);
    if(state.validationKey===key)return;
    if(v.minimum>v.maximum)throw Error("La duración mínima no puede superar la máxima.");
    const p=vCachedSub(state,v.source),issues=vValidateSubs(p,v,ctx.isReady()?ctx.media.duration:0);
    state.validationKey=key;state.issues=issues;
    vSubReport(ctx,p.rows.length+" bloques revisados · "+issues.length+" avisos.",issues);
  },
  actions:[vButton("Descargar informe",ctx=>{
    const issues=vValidateSubs(vParseSub(ctx.values.source),ctx.values,ctx.isReady()?ctx.media.duration:0);
    vSave("validacion-subtitulos.json",JSON.stringify(issues,null,2),"application/json");ctx.say(issues.length+" avisos incluidos en el informe.");
  },{primary:true,when:ctx=>!!ctx.values.source.trim()})]
};
function vEditorRows(ctx){return ctx.state.cues ||= [];}
function vEditorSelect(ctx,i){
  const list=vEditorRows(ctx),r=list[i];
  if(!r)throw Error("Selecciona un bloque existente.");
  ctx.set("index",i+1);ctx.set("start",r.start);ctx.set("end",r.end);ctx.set("line",r.text);
}
function vEditorSelected(ctx){
  const list=vEditorRows(ctx),i=ctx.values.index-1;
  if(!list[i])throw Error("Selecciona un bloque existente.");
  return [list,i,list[i]];
}
function vEditorFields(ctx){
  const {start,end,line}=ctx.values;
  if(end<=start||!line.trim())throw Error("Escribe un subtítulo con texto y con el fin después del comienzo.");
  return {start,end,text:line.trim(),id:"",settings:""};
}
function vUpdateCue(ctx){ctx.state.cueRevision=(ctx.state.cueRevision||0)+1;ctx.refresh();ctx.sync();}
VI["editor-subtitulos"]={
  source:true,help:"Usa el tiempo del reproductor para marcar el inicio o el fin. Puedes importar subtítulos existentes y editar cada bloque.",
  fields:[vSubFile,vNumber("index","Número de bloque",1,1,5000),...vParts(),vArea("line","Texto del bloque"),vNow("start","Marcar inicio aquí"),vNow("end","Marcar fin aquí"),
    vButton("Añadir bloque",ctx=>{
      const rows=vEditorRows(ctx),item=vEditorFields(ctx);if(rows.length>=5000)throw Error("El editor admite hasta 5000 bloques.");
      rows.push(item);rows.sort((a,b)=>a.start-b.start);vEditorSelect(ctx,rows.indexOf(item));vUpdateCue(ctx);
    }),
    vButton("Actualizar bloque",ctx=>{
      const [rows,i,r]=vEditorSelected(ctx);const edit=vEditorFields(ctx);Object.assign(r,{start:edit.start,end:edit.end,text:edit.text});
      rows.sort((a,b)=>a.start-b.start);vEditorSelect(ctx,rows.indexOf(r));vUpdateCue(ctx);
    }),
    vButton("Dividir en el tiempo del vídeo",ctx=>{
      const [rows,i,r]=vEditorSelected(ctx),t=Number(ctx.require().currentTime.toFixed(3));
      if(t<=r.start||t>=r.end)throw Error("Coloca el reproductor dentro del bloque.");
      if(rows.length>=5000)throw Error("No se pueden añadir más bloques.");
      let k=r.text.lastIndexOf(" ",Math.floor(r.text.length/2));if(k<0)k=r.text.indexOf(" ");
      if(k<1||!r.text.slice(k).trim())throw Error("El bloque necesita al menos dos palabras para dividirlo.");
      rows[i]={...r,end:t,text:r.text.slice(0,k).trim()};rows.splice(i+1,0,{...r,id:"",start:t,text:r.text.slice(k).trim()});
      vEditorSelect(ctx,i);vUpdateCue(ctx);
    }),
    vButton("Fusionar con el siguiente",ctx=>{
      const [rows,i,r]=vEditorSelected(ctx),next=rows[i+1];if(!next)throw Error("No hay un bloque siguiente.");
      rows.splice(i,2,{...r,end:Math.max(r.end,next.end),text:r.text+"\n"+next.text});vEditorSelect(ctx,i);vUpdateCue(ctx);
    }),
    vButton("Eliminar bloque",ctx=>{
      const [rows,i]=vEditorSelected(ctx);rows.splice(i,1);
      if(rows.length)vEditorSelect(ctx,Math.min(i,rows.length-1));else{ctx.set("index",1);ctx.set("line","");}
      vUpdateCue(ctx);
    }),vSubOut],
  loaded(ctx){if(!vEditorRows(ctx).length){ctx.set("start",0);ctx.set("end",Math.min(2,ctx.media.duration));}},
  change(key,ctx){if(key==="index"&&vEditorRows(ctx)[ctx.values.index-1])vEditorSelect(ctx,ctx.values.index-1);},
  async onFiles(_,files,ctx){
    if(files[0].size>700000)throw Error("Selecciona un archivo de hasta 700 KB.");
    const p=vParseSub(await files[0].text()),rows=p.rows.filter(r=>r.end>r.start&&r.text.trim());
    if(!rows.length)throw Error("El archivo no contiene subtítulos válidos.");
    if(rows.length>5000)throw Error("El editor admite hasta 5000 bloques.");
    ctx.state.cues=rows.sort((a,b)=>a.start-b.start);ctx.state.cueMeta=p;vEditorSelect(ctx,0);vUpdateCue(ctx);
    ctx.say(rows.length+" bloques importados · "+p.errors.length+" avisos.");
  },
  preview(ctx){
    const rows=vEditorRows(ctx),key=[ctx.state.cueRevision||0,ctx.values.index].join("/");
    if(ctx.state.cueUI===key)return;ctx.state.cueUI=key;
    ctx.info.replaceChildren(vEl("p",rows.length+" bloques."));
    const list=vEl("div",null,"vi-review");
    rows.slice(0,500).forEach((r,i)=>{
      const row=vEl("div"),b=vEl("button",`${i+1}. ${vClock(r.start)} → ${vClock(r.end)}`);
      b.type="button";b.setAttribute("aria-pressed",String(i+1===ctx.values.index));b.onclick=()=>{vEditorSelect(ctx,i);if(ctx.isReady())ctx.media.currentTime=Math.min(r.start,ctx.media.duration);ctx.refresh();};
      row.append(b,vEl("span",r.text));list.append(row);
    });
    if(rows.length>500)list.append(vEl("p","Usa el número de bloque para editar cualquiera de los restantes."));
    ctx.info.append(list);
  },
  caption:ctx=>vEditorRows(ctx).filter(r=>r.start<=ctx.media.currentTime&&ctx.media.currentTime<r.end).slice(0,3).map(r=>vSubClean(r.text)).join("\n"),
  actions:[vButton("Descargar subtítulos",ctx=>ctx.say(vSubResult(ctx,vEditorRows(ctx),ctx.values.subFormat,ctx.state.cueMeta)),{primary:true,when:ctx=>vEditorRows(ctx).length>0})]
};
