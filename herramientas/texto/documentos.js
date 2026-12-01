"use strict";

function mdURL(value){
  const url=value.trim();
  if(!url||/[\u0000-\u0020\u007f\\]/.test(url))return "";
  if(url.startsWith("#"))return url;
  try{const parsed=new URL(url);return ["https:","http:","mailto:"].includes(parsed.protocol)?parsed.href:"";}catch{return "";}
}
function mdInline(source,depth=0){
  if(depth>8||source.length>12000)return txEsc(source);
  const re=/(\\[\\`*_{}\[\]()#+.!~>|-])|(`+)([^\n]*?)\2|!?\[([^\[\]\n]{1,1000})\]\(([^\s)]+)(?:\s+"([^"\n]{0,300})")?\)|(\*\*|__|~~|\*|_)(?=\S)([^\n]{1,1000}?\S|[^\s\n])\7/g;
  let out="",pos=0;
  for(const match of source.matchAll(re)){
    const [full,escaped,code,codeText,caption,url,title,style,content]=match;
    out+=txEsc(source.slice(pos,match.index));
    if(escaped)out+=txEsc(escaped[1]);
    else if(code)out+="<code>"+txEsc(codeText)+"</code>";
    else if(url){
      const safe=mdURL(url),label=mdInline(caption,depth+1);
      if(!safe)out+=txEsc(full);
      else out+='<a href="'+txEsc(safe)+'"'+(title?' title="'+txEsc(title)+'"':"")+' rel="noopener noreferrer">'+(full.startsWith("!")?"Imagen: ":"")+label+"</a>";
    }else if(style){
      const tag=style==="~~"?"del":style.length===2?"strong":"em";
      out+="<"+tag+">"+mdInline(content,depth+1)+"</"+tag+">";
    }
    pos=match.index+full.length;
  }
  return out+txEsc(source.slice(pos));
}
const mdHeading=/^ {0,3}(#{1,6})(?:[\t ]+|$)(.*?)\s*$/;
const mdList=/^([ \t]*)([-+*]|\d{1,9}[.)])[\t ]+(.*)$/;
const mdFence=/^ {0,3}(`{3,}|~{3,})\s*([\w-]*)\s*$/;
const mdRule=/^ {0,3}(?:(?:\*[\t ]*){3,}|(?:-[\t ]*){3,}|(?:_[\t ]*){3,})$/;
const mdQuote=/^ {0,3}> ?/;
const mdTableRow=s=>s.trim().replace(/^\|/,"").replace(/(?<!\\)\|$/,"").split(/(?<!\\)\|/).map(x=>x.trim().replace(/\\\|/g,"|"));
const mdTableRule=s=>s?.includes("|")&&mdTableRow(s).every(x=>/^:?-{3,}:?$/.test(x));
const indentOf=s=>s.replace(/\t/g,"    ").length;
function mdBlocks(rows,depth=0){
  if(depth>12)return "<pre>"+txEsc(rows.join("\n"))+"</pre>";
  const html=[];
  let i=0;
  const isBlock=(row,index)=>mdHeading.test(row)||mdList.test(row)||mdFence.test(row)||mdRule.test(row)||mdQuote.test(row)||row.includes("|")&&mdTableRule(rows[index+1]);
  while(i<rows.length){
    const row=rows[i];
    if(!row.trim()){i++;continue;}
    const fence=row.match(mdFence);
    if(fence){
      const closer=new RegExp("^ {0,3}"+txRegex(fence[1][0])+"{"+fence[1].length+",}\\s*$");
      const body=[];i++;
      while(i<rows.length&&!closer.test(rows[i]))body.push(rows[i++]);
      if(i<rows.length)i++;
      html.push("<pre><code"+(fence[2]?' class="language-'+txEsc(fence[2])+'"':"")+">"+txEsc(body.join("\n"))+"</code></pre>");
      continue;
    }
    const heading=row.match(mdHeading);
    if(heading){
      const size=heading[1].length;html.push("<h"+size+">"+mdInline(heading[2].replace(/\s+#+\s*$/,""))+"</h"+size+">");i++;continue;
    }
    if(i+1<rows.length&&/^ {0,3}(?:={2,}|-{2,})\s*$/.test(rows[i+1])&&!isBlock(row,i)){
      const tag=rows[i+1].trim()[0]==="="?"h1":"h2";html.push("<"+tag+">"+mdInline(row)+"</"+tag+">");i+=2;continue;
    }
    if(mdRule.test(row)){html.push("<hr>");i++;continue;}
    if(mdQuote.test(row)){
      const quote=[];
      while(i<rows.length&&mdQuote.test(rows[i]))quote.push(rows[i++].replace(mdQuote,""));
      html.push("<blockquote>"+mdBlocks(quote,depth+1)+"</blockquote>");continue;
    }
    if(row.includes("|")&&mdTableRule(rows[i+1])){
      const heads=mdTableRow(row),align=mdTableRow(rows[i+1]).map(x=>x.startsWith(":")&&x.endsWith(":")?"center":x.endsWith(":")?"right":"left");
      if(heads.length===align.length){
        i+=2;
        const body=[];
        while(i<rows.length&&rows[i].trim()&&rows[i].includes("|")&&!mdList.test(rows[i]))body.push(mdTableRow(rows[i++]));
        const cells=(values,tag)=>"<tr>"+align.map((a,j)=>"<"+tag+' style="text-align:'+a+'">'+mdInline(values[j]||"")+"</"+tag+">").join("")+"</tr>";
        html.push('<div class="tx-table"><table><thead>'+cells(heads,"th")+"</thead><tbody>"+body.map(r=>cells(r,"td")).join("")+"</tbody></table></div>");
        continue;
      }
    }
    const list=row.match(mdList);
    if(list){
      const ordered=/^\d/.test(list[2]),tag=ordered?"ol":"ul",indent=indentOf(list[1]),items=[];
      while(i<rows.length){
        const next=rows[i].match(mdList);
        if(!next||indentOf(next[1])!==indent||/^\d/.test(next[2])!==ordered)break;
        const item=[next[3]],offset=indent+next[2].length+1;i++;
        while(i<rows.length){
          if(!rows[i].trim()){
            const later=rows[i+1]?.match(/^[ \t]*/);
            if(!later||indentOf(later[0])<=indent)break;
            item.push("");i++;continue;
          }
          const spaces=indentOf(rows[i].match(/^[ \t]*/)[0]);
          if(spaces<=indent)break;
          item.push(rows[i++].replace(/\t/g,"    ").slice(Math.min(offset,spaces)));
        }
        const task=item[0].match(/^\[([ xX])\]\s+/);
        if(task)item[0]=item[0].slice(task[0].length);
        const check=task?'<input type="checkbox" aria-label="Tarea" disabled'+(task[1]===" "?"":" checked")+"> ":"";
        items.push("<li>"+check+mdBlocks(item,depth+1)+"</li>");
      }
      const start=ordered?Number.parseInt(list[2],10):1;
      html.push("<"+tag+(ordered&&start!==1?' start="'+start+'"':"")+">"+items.join("")+"</"+tag+">");
      continue;
    }
    if(/^ {4}|^\t/.test(row)){
      const code=[];
      while(i<rows.length&&(/^ {4}|^\t/.test(rows[i])||!rows[i].trim()))code.push(rows[i++].replace(/^(?: {4}|\t)/,""));
      html.push("<pre><code>"+txEsc(code.join("\n").trimEnd())+"</code></pre>");continue;
    }
    const para=[row];i++;
    while(i<rows.length&&rows[i].trim()&&!isBlock(rows[i],i))para.push(rows[i++]);
    html.push("<p>"+para.map((line,index)=>mdInline(line.trimEnd())+(index<para.length-1&&/ {2}$/.test(line)?"<br>":"")).join("\n")+"</p>");
  }
  return html.join("\n");
}
function mdDocument(body){
  return '<!doctype html>\n<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Documento Markdown</title><style>body{max-width:54rem;margin:2rem auto;padding:0 1rem;font:1rem/1.65 system-ui;color:#151515}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f5f5f5;padding:.8rem}blockquote{border-left:3px solid #b3232d;margin-left:0;padding-left:1rem}table{border-collapse:collapse}td,th{padding:.5rem;border:1px solid #ddd}.tx-table{overflow:auto}</style></head><body>\n'+body+"\n</body></html>";
}
const mdExample="# Mi documento\n\nEscribe **negrita**, *cursiva* o `código`.\n\n- Una idea\n- Otra idea\n\n> Una cita para destacar.";
TX.markdown={
  help:"Admite encabezados, citas, listas, tareas, tablas, código y enlaces. El HTML pegado se muestra como texto y las imágenes se representan mediante enlaces.",
  fields:[txMain(mdExample,"Markdown"),txFile("import","Abrir archivo Markdown",".md,.markdown,.txt,text/plain,text/markdown")],
  loadFile(_,text,_file,{set}){if(text.length>TX_MAX)throw Error("El archivo supera el límite del editor.");set("source",text);},
  copyLabel:"Copiar Markdown",downloadLabel:"Descargar Markdown",
  exports:[{...txAction("Descargar HTML",r=>txDownload("documento.html",mdDocument(r.html),"text/html")),when:r=>Boolean(r.copy)}],
  render(v){
    const html=mdBlocks(txLines(v.source)),preview=txElement("article",null,"tx-article");
    // mdBlocks only emits fixed tags and escaped text, with explicit URL schemes.
    preview.innerHTML=html;
    return {copy:v.source,ext:"md",mime:"text/markdown",html,node:preview,message:v.source?"Vista previa de Markdown.":"Escribe o abre un archivo Markdown."};
  }
};
const draftKey="silenos-texto-borrador-v1";
function storeDraft(ctx){
  const {values:v,state}=ctx;
  if(!v.autosave)return;
  try{localStorage.setItem(draftKey,v.source);state.storageError="";}
  catch{state.storageError="El navegador no pudo guardar el borrador. Puedes descargar una copia.";}
}
TX.escritura={
  single:true,inputHeading:"Borrador",
  help:"Escribe con el mínimo de controles. Activa el guardado local para recuperar el borrador en este navegador.",
  fields:[txArea("source","Borrador","",16),txFile("import","Abrir borrador",".txt,.md,.markdown,text/plain,text/markdown"),txCheck("autosave","Guardar borrador en este navegador"),
    txCheck("focus","Ampliar el área de escritura"),txCheck("counter","Mostrar contador",true),txSelect("format","Formato de descarga",["TXT","Markdown"]),
    txAction("Recuperar borrador guardado",ctx=>{
      const saved=localStorage.getItem(draftKey);if(saved===null)throw Error("Todavía no hay ningún borrador guardado.");
      if(ctx.values.source&&ctx.values.source!==saved&&!confirm("¿Sustituir el texto actual por el borrador guardado?"))return;
      ctx.set("source",saved.slice(0,TX_MAX));ctx.set("autosave",true);
    }),
    txAction("Borrar copia guardada",ctx=>{
      localStorage.removeItem(draftKey);ctx.set("autosave",false);ctx.state.notice="Copia local eliminada.";
    })],
  copyLabel:"Copiar borrador",downloadLabel:"Descargar borrador",
  change(key,ctx){ctx.state.notice="";if(key==="source"||key==="autosave"||key==="import")storeDraft(ctx);},
  loadFile(_,text,_file,ctx){if(text.length>TX_MAX)throw Error("El archivo supera el límite del editor.");ctx.set("source",text);},
  render(v,{state,inputPanel}){
    inputPanel.toggleAttribute("data-focus",v.focus);
    const n=v.counter?txWords(v.source).length:null;
    const message=[n===null?"":`${txNum(n)} palabras`,state.notice||state.storageError||(v.autosave?"Guardado local activado.":"")].filter(Boolean).join(" · ");
    return {copy:v.source,ext:v.format==="Markdown"?"md":"txt",mime:v.format==="Markdown"?"text/markdown":"text/plain",message};
  }
};
const exampleOutline="Proyecto\n  Objetivo\n  Tareas\n    Diseño\n    Revisión\nPublicación";
function parseOutline(source){
  const list=[];
  for(const line of txLines(source)){
    if(!line.trim())continue;
    const expanded=line.replace(/^\s+/,m=>m.replace(/\t/g,"  "));
    const prefix=expanded.match(/^ */)[0].length;
    let level=Math.floor(prefix/2),label=expanded.trim().replace(/^(?:[-+*]|\d+[.)])\s+/,"");
    if(!label)continue;
    level=Math.min(level,list.length?list.at(-1).level+1:0,12);
    list.push({level,label});
  }
  return list;
}
function outlineText(nodes,style){
  const order=[];
  return nodes.map(({level,label})=>{
    order.length=level+1;order[level]=(order[level]||0)+1;
    const prefix=style==="Numerado"?order.join(".")+". ":style==="Markdown"?"- ":"";
    return "  ".repeat(level)+prefix+label;
  }).join("\n");
}
function subtreeEnd(nodes,i){let j=i+1;while(j<nodes.length&&nodes[j].level>nodes[i].level)j++;return j;}
function outlineSelected(ctx){
  const list=parseOutline(ctx.values.source),index=ctx.values.selected-1;
  if(!list[index])throw Error("El número de elemento no existe.");
  return {list,index,end:subtreeEnd(list,index)};
}
function moveOutline(ctx,direction){
  const {list,index,end}=outlineSelected(ctx),level=list[index].level;
  let position=index;
  if(direction<0){position=index-1;while(position>=0&&list[position].level>level)position--;if(position<0||list[position].level!==level)return;}
  else{if(end>=list.length||list[end].level!==level)return;position=subtreeEnd(list,end)-(end-index);}
  const group=list.splice(index,end-index);list.splice(position,0,...group);
  ctx.set("source",outlineText(list,"Plano"));ctx.set("selected",position+1);
}
function changeOutlineLevel(ctx,shift){
  const {list,index,end}=outlineSelected(ctx),level=list[index].level;
  if(shift<0&&!level)return;
  if(shift>0&&(index===0||list[index-1].level<level||list.slice(index,end).some(n=>n.level>=12)))return;
  let target=index;
  if(shift<0){
    let parent=index-1;while(list[parent].level>=level)parent--;
    target=subtreeEnd(list,parent)-(end-index);
  }
  const group=list.splice(index,end-index);
  for(const item of group)item.level+=shift;
  list.splice(target,0,...group);
  ctx.set("source",outlineText(list,"Plano"));
  ctx.set("selected",target+1);
}
TX.esquemas={
  help:"Escribe un elemento por línea y usa dos espacios por nivel. Los controles permiten mover o cambiar el nivel de todo un grupo.",
  fields:[txMain(exampleOutline,"Esquema"),txNumber("selected","Número de elemento",1,1,100000),
    txSelect("format","Formato del resultado",["Markdown","Numerado"]),
    txAction("Mover grupo arriba",ctx=>moveOutline(ctx,-1)),txAction("Mover grupo abajo",ctx=>moveOutline(ctx,1)),
    txAction("Aumentar nivel",ctx=>changeOutlineLevel(ctx,1)),txAction("Reducir nivel",ctx=>changeOutlineLevel(ctx,-1))],
  downloadLabel:"Descargar esquema",
  exports:[{...txAction("Copiar como lista numerada",async(r,v,ctx)=>ctx.say(await txCopy(r.numbered)?"Lista numerada copiada.":"No se pudo copiar.")),when:r=>Boolean(r.numbered)}],
  render(v,ctx){
    const list=parseOutline(v.source),numbered=outlineText(list,"Numerado"),text=v.format==="Numerado"?numbered:outlineText(list,"Markdown");
    const nav=txElement("p",list[v.selected-1]?"Elemento seleccionado: "+list[v.selected-1].label:"Selecciona un número de elemento existente.");
    return {text,numbered,node:list.length?nav:null,ext:v.format==="Numerado"?"txt":"md",mime:v.format==="Numerado"?"text/plain":"text/markdown",message:`${list.length} elementos.`};
  }
};
const characterFields=[
  ["name","Nombre"],["role","Papel en la historia"],["age","Edad o etapa"],["traits","Rasgos"],["goals","Objetivos"],["conflict","Conflicto"],["relations","Relaciones"],["notes","Notas"]
];
const blankCharacter=()=>Object.fromEntries(characterFields.map(([key])=>[key,""]));
function activeCharacter(ctx){
  const list=ctx.state.characters;
  return Math.max(0,Math.min(list.length-1,ctx.values.index-1));
}
function refreshCharacter(ctx,i){
  ctx.set("index",i+1);
  for(const [key] of characterFields)ctx.set(key,ctx.state.characters[i][key]);
}
const mdLiteral=s=>s.replace(/[\\`*_{}\[\]()#+.!~>|-]/g,"\\$&");
function characterMarkdown(list){
  return list.map((c,i)=>"# "+mdLiteral(c.name.trim()||"Personaje "+(i+1))+"\n\n"+
    characterFields.slice(1).filter(([key])=>c[key].trim()).map(([key,label])=>"## "+label+"\n\n"+mdLiteral(c[key])).join("\n\n")).join("\n\n---\n\n").trimEnd();
}
function characterAdd(ctx,duplicate=false){
  const list=ctx.state.characters;
  if(list.length>=100)throw Error("El proyecto admite hasta 100 fichas.");
  const next=duplicate?{...list[activeCharacter(ctx)]}:blankCharacter();
  if(duplicate)next.name=(next.name||"Personaje")+" (copia)";
  list.push(next);refreshCharacter(ctx,list.length-1);
}
TX.personajes={
  help:"Crea fichas y cambia de personaje mediante su número. Guarda un proyecto JSON para reabrirlo más adelante.",
  fields:[txNumber("index","Número de ficha",1,1,100),...characterFields.map(([key,label],i)=>i<3?txInput(key,label):txArea(key,label,"",3)),{...txFile("project","Abrir proyecto JSON",".json,application/json"),maxBytes:16000000},
    txAction("Añadir ficha",ctx=>characterAdd(ctx)),txAction("Duplicar ficha",ctx=>characterAdd(ctx,true)),
    txAction("Eliminar ficha",ctx=>{
      const i=activeCharacter(ctx),list=ctx.state.characters;
      if(list[i].name&&!confirm("¿Eliminar la ficha «"+list[i].name+"»?"))return;
      list.splice(i,1);if(!list.length)list.push(blankCharacter());
      refreshCharacter(ctx,Math.min(i,list.length-1));
    })],
  mount({state}){state.characters=[blankCharacter()];},
  change(key,ctx){
    const i=activeCharacter(ctx);
    if(key==="index")refreshCharacter(ctx,i);
    else if(characterFields.some(([field])=>field===key))ctx.state.characters[i][key]=ctx.values[key];
  },
  loadFile(_,text,_file,ctx){
    let data;
    try{data=JSON.parse(text);}catch{throw Error("Selecciona un proyecto JSON válido.");}
    if(data?.tool!=="personajes"||data.version!==1||!Array.isArray(data.characters)||data.characters.length<1||data.characters.length>100||
      !data.characters.every(c=>c&&characterFields.every(([key],i)=>typeof c[key]==="string"&&c[key].length<=(i<3?2000:TX_MAX))))throw Error("El archivo no es un proyecto válido de fichas.");
    if(ctx.state.characters.some(c=>Object.values(c).some(Boolean))&&!confirm("¿Abrir el proyecto y sustituir las fichas actuales?"))return;
    ctx.state.characters=data.characters.map(c=>Object.fromEntries(characterFields.map(([key])=>[key,c[key]])));
    refreshCharacter(ctx,0);
  },
  copyLabel:"Copiar Markdown",downloadLabel:"Descargar Markdown",
  exports:[txAction("Guardar proyecto JSON",r=>txDownload("personajes.json",r.json,"application/json"))],
  render(v,ctx){
    const list=ctx.state.characters,index=activeCharacter(ctx),markdown=characterMarkdown(list),names=txElement("div",null,"tx-actions");
    list.forEach((c,i)=>{
      const b=txElement("button",`${i+1}. ${c.name||"Sin nombre"}`);b.type="button";
      b.setAttribute("aria-pressed",String(index===i));b.classList.toggle("tx-primary",index===i);
      b.onclick=()=>{refreshCharacter(ctx,i);ctx.update();};names.append(b);
    });
    return {text:markdown,ext:"md",mime:"text/markdown",json:JSON.stringify({tool:"personajes",version:1,characters:list},null,2),node:names,message:`Ficha ${index+1} de ${list.length}.`};
  }
};
