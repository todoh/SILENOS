"use strict";

function compareTokens(text,mode){
  if(mode==="Líneas")return txNL(text).match(/[^\n]*\n|[^\n]+$/g)||[];
  return text.match(/[\p{L}\p{N}\p{M}]+|\s+|[^\s\p{L}\p{N}\p{M}]+/gu)||[];
}
function sparseDiff(a,b,start,ae,be){
  const n=ae-start,m=be-start,limit=180,offset=limit+1;
  if(Math.abs(n-m)>limit)return null;
  const diagonal=new Int32Array(limit*2+3),trace=[];
  diagonal[offset+1]=0;
  let work=0;
  for(let d=0;d<=limit;d++){
    trace.push(diagonal.slice());
    for(let k=-d;k<=d;k+=2){
      const i=offset+k;
      let x=k===-d||k!==d&&diagonal[i-1]<diagonal[i+1]?diagonal[i+1]:diagonal[i-1]+1,y=x-k;
      while(x<n&&y<m&&a[start+x]===b[start+y]){
        x++;y++;
        if(++work>3000000)return null;
      }
      diagonal[i]=x;
      if(x<n||y<m)continue;
      const ops=[];
      for(let depth=d;depth>=0;depth--){
        const v=trace[depth],k=x-y,j=offset+k;
        const prevK=k===-depth||k!==depth&&v[j-1]<v[j+1]?k+1:k-1;
        const prevX=v[offset+prevK],prevY=prevX-prevK;
        while(x>prevX&&y>prevY){ops.push(["=",a[start+--x]]);y--;}
        if(!depth)break;
        if(x===prevX)ops.push(["+",b[start+--y]]);else ops.push(["-",a[start+--x]]);
      }
      return ops.reverse();
    }
  }
  return null;
}
function txDiff(a,b){
  const head=[];let start=0,ae=a.length,be=b.length;
  while(start<ae&&start<be&&a[start]===b[start])head.push(["=",a[start++]]);
  const tail=[];
  while(ae>start&&be>start&&a[ae-1]===b[be-1]){tail.push(["=",a[--ae]]);be--;}
  tail.reverse();
  const left=ae-start,right=be-start;
  const ops=[...head];
  let approximate=false;
  if(left&&right&&(left+1)*(right+1)<=2500000){
    const cols=right+1,grid=new Uint32Array((left+1)*cols);
    for(let i=left-1;i>=0;i--)for(let j=right-1;j>=0;j--){
      const k=i*cols+j;grid[k]=a[start+i]===b[start+j]?1+grid[k+cols+1]:Math.max(grid[k+cols],grid[k+1]);
    }
    let i=0,j=0;
    while(i<left||j<right){
      if(i<left&&j<right&&a[start+i]===b[start+j]){ops.push(["=",a[start+i]]);i++;j++;}
      else if(i<left&&(j===right||grid[(i+1)*cols+j]>=grid[i*cols+j+1]))ops.push(["-",a[start+i++]]);
      else ops.push(["+",b[start+j++]]);
    }
  }else{
    const sparse=left&&right?sparseDiff(a,b,start,ae,be):null;
    if(sparse)for(const step of sparse)ops.push(step);
    else{
      approximate=left>0&&right>0;
      for(let i=start;i<ae;i++)ops.push(["-",a[i]]);
      for(let j=start;j<be;j++)ops.push(["+",b[j]]);
    }
  }
  return {ops:ops.concat(tail),approximate};
}
function diffView(ops,side,mode){
  const box=txElement("div",null,"tx-diff"),before=txElement("pre"),after=txElement("pre");
  if(side){box.dataset.side="";before.setAttribute("aria-label","Versión anterior");after.setAttribute("aria-label","Versión nueva");}
  function append(target,op,text){target.append(op==="="?document.createTextNode(text):txElement(op==="+"?"ins":"del",text));}
  const batches=[];
  for(const [op,text] of ops){
    if(batches.at(-1)?.op===op)batches.at(-1).text+=text;else batches.push({op,text});
  }
  for(const {op,text} of batches){
    if(side){if(op!=="+")append(before,op,text);if(op!=="-")append(after,op,text);}
    else append(before,op,mode==="Líneas"&&op!=="="?text.split(/(?<=\n)/).map(line=>op+" "+line).join(""):text);
  }
  box.append(before);if(side)box.append(after);return box;
}
TX.comparador={
  help:"Pega la versión anterior y la nueva. Las inserciones aparecen en verde y las eliminaciones en rojo.",
  fields:[txArea("source","Versión anterior","",6),txArea("target","Versión nueva","",6),txSelect("mode","Comparar por",["Líneas","Palabras"]),txSelect("layout","Disposición",["En paralelo","En una columna"]),txAction("Intercambiar versiones",({values:v,set})=>{const a=v.source;set("source",v.target);set("target",a);})],
  render(v){
    if(!v.source&&!v.target)return {message:"Pega dos versiones para comparar."};
    const {ops,approximate}=txDiff(compareTokens(v.source,v.mode),compareTokens(v.target,v.mode));
    const plus=ops.filter(([op])=>op==="+").length,minus=ops.filter(([op])=>op==="-").length;
    const report=ops.filter(([op])=>op!=="=").map(([op,text])=>op+" "+text.replace(/\n$/,"")).join("\n");
    return {copy:report,node:diffView(ops,v.layout==="En paralelo",v.mode),message:`${plus} añadidos · ${minus} eliminados${plus&&minus?" · Las sustituciones se muestran como pares de cambios.":"."}${approximate?" El tramo largo se agrupa en bloques.":""}`};
  }
};
const searchWorkerURL=new URL("./buscar.worker.js",document.currentScript.src);
function searchAsync(state,options){
  state.cancelSearch?.();
  if(options.mode==="Texto literal"){
    const response=txSearchMatches(options);
    return response.error?Promise.reject(Error(response.error)):Promise.resolve(response.result);
  }
  return new Promise((resolve,reject)=>{
    let worker,timer,blobURL,ended=false;
    function complete(error,result){
      if(ended)return;
      ended=true;clearTimeout(timer);worker?.terminate();
      if(blobURL)URL.revokeObjectURL(blobURL);
      if(state.cancelSearch===cancel)state.cancelSearch=null;
      if(error)reject(error);else resolve(result);
    }
    const cancel=()=>complete(Error("Búsqueda reemplazada."));
    state.cancelSearch=cancel;
    try{
      if(location.protocol==="file:"){
        const code=txSearchMatches.toString()+"\nself.onmessage=e=>self.postMessage(txSearchMatches(e.data));";
        blobURL=URL.createObjectURL(new Blob([code],{type:"text/javascript"}));
      }
      worker=new Worker(blobURL||searchWorkerURL);
    }catch(e){complete(Error("El navegador no pudo iniciar la búsqueda con expresiones regulares."));return;}
    timer=setTimeout(()=>complete(Error("La búsqueda tardó demasiado. Prueba con una expresión más sencilla.")),900);
    worker.onmessage=e=>{const {error,result}=e.data;complete(error?Error(error):null,result);};
    worker.onerror=()=>complete(Error("No se pudo iniciar el analizador de búsquedas."));
    worker.postMessage(options);
  });
}
function replaceTokens(template,m,source){
  return template.replace(/\$([$&`']|\d{1,2}|<[^>]*>)/g,(whole,token)=>{
    if(token==="$")return "$";
    if(token==="&")return m.text;
    if(token==="`")return source.slice(0,m.start);
    if(token==="'")return source.slice(m.end);
    if(token.startsWith("<"))return m.named?m.named[token.slice(1,-1)]??"":whole;
    const n=Number(token);
    if(n>0&&n<=m.groups.length)return m.groups[n-1]??"";
    const first=Number(token[0]);
    if(token.length===2&&first>0&&first<=m.groups.length)return (m.groups[first-1]??"")+token[1];
    return whole;
  });
}
function applySearch(source,matches,v){
  const pieces=[];let last=0,length=0;
  for(const m of matches){
    const chunk=source.slice(last,m.start)+(v.mode==="Expresión regular"?replaceTokens(v.replacement,m,source):v.replacement);
    length+=chunk.length;
    if(length>TX_MAX)throw Error("El resultado supera los "+txNum(TX_MAX)+" caracteres. Reduce el texto o el reemplazo.");
    pieces.push(chunk);last=m.end;
  }
  pieces.push(source.slice(last));
  const result=pieces.join("");
  if(result.length>TX_MAX)throw Error("El reemplazo supera el límite del editor.");
  return result;
}
function searchMatchKey(v){return JSON.stringify([v.source,v.query,v.mode,v.case,v.word,v.multi]);}
TX["buscar-reemplazar"]={
  help:"Busca texto literal o una expresión regular. En modo regular puedes usar grupos como $1 en el reemplazo.",
  fields:[txMain(),txInput("query","Buscar"),txInput("replacement","Reemplazar por"),txSelect("mode","Modo",["Texto literal","Expresión regular"]),txCheck("case","Distinguir mayúsculas"),txCheck("word","Solo palabras completas"),txCheck("multi","Anclas ^ y $ por línea"),
    txAction("Coincidencia anterior",ctx=>shiftMatch(ctx,-1)),txAction("Coincidencia siguiente",ctx=>shiftMatch(ctx,1)),
    txAction("Reemplazar coincidencia",ctx=>replaceSearch(ctx,false)),txAction("Reemplazar todas",ctx=>replaceSearch(ctx,true))],
  async render(v,{state}){
    if(!v.query||!v.source){state.cancelSearch?.();state.search=null;return {text:v.source,message:"Escribe el texto y lo que quieres buscar."};}
    const key=searchMatchKey(v);
    if(state.search?.key!==key){
      state.index=0;
      const result=await searchAsync(state,v);
      state.search={...result,key};
    }
    const {matches,truncated}=state.search;
    const index=matches.length?state.index%matches.length:0;
    return {text:v.source,hideText:true,node:txMarked(v.source,matches.slice(0,1200),index),message:
      `${txNum(matches.length)} coincidencias${truncated?" o más":""}${matches.length?` · Selección ${index+1} de ${matches.length}`:""}. ${state.applied!==undefined?txNum(state.applied)+" cambios aplicados.":""}${matches.length>1200?" Se resaltan las primeras 1200.":""}`};
  },
  change(key,{state}){if(key!=="replacement")delete state.applied;},
  close({state}){state.cancelSearch?.();}
};
function searchCurrent({state,values}){
  if(!state.search||state.search.key!==searchMatchKey(values))throw Error("Espera a que termine la búsqueda.");
  return state.search;
}
function shiftMatch(ctx,by){
  const {matches}=searchCurrent(ctx);
  if(!matches.length)return;
  const {state}=ctx;state.index=(state.index+by+matches.length)%matches.length;
  const row=matches[state.index];ctx.select("source",row.start,row.end);
}
function replaceSearch(ctx,all){
  const {matches,truncated}=searchCurrent(ctx);
  if(truncated&&all)throw Error("Hay más de 10 000 coincidencias. Acota la búsqueda para reemplazarlas todas.");
  if(!matches.length)return;
  const chosen=all?matches:[matches[ctx.state.index%matches.length]];
  ctx.set("source",applySearch(ctx.values.source,chosen,ctx.values));ctx.state.applied=chosen.length;
}
function quoteMatches(source,v){
  const chars=Array.from(source),stack=[],out=[];
  let p=0;
  for(const [i,c] of chars.entries()){
    const position=p;p+=c.length;
    if(c==="\n"&&!v.multiline){stack.length=0;continue;}
    if(!/[«»“”‘’"']/u.test(c))continue;
    const single="'‘’".includes(c);
    if(single&&(!v.single||isApostrophe(chars[i-1],chars[i+1])))continue;
    const last=stack.at(-1);
    if(last?.close===c){
      stack.pop();
      if(position>last.start+last.open.length)out.push({start:last.start,end:p,text:source.slice(last.start+last.open.length,position),style:last.open+last.close});
    }else if(pairedQuotes[c]||c==='"'||c==="'"){
      if(stack.length<40)stack.push({start:position,open:c,close:pairedQuotes[c]||c});
    }
  }
  return out.sort((a,b)=>a.start-b.start||b.end-a.end);
}
TX.citas={
  help:"Extrae lo que hay entre comillas. Por defecto se admiten comillas españolas, dobles inglesas y dobles rectas.",
  fields:[txMain(),txCheck("single","Incluir comillas simples"),txCheck("multiline","Incluir citas de varias líneas",true)],
  render(v,ctx){
    const list=quoteMatches(v.source,v),starts=[0];
    for(const m of v.source.matchAll(/\n/g))starts.push(m.index+1);
    function locate(pos){let a=0,b=starts.length;while(a+1<b){const m=(a+b)>>1;if(starts[m]<=pos)a=m;else b=m;}return [a+1,pos-starts[a]+1];}
    return {copy:list.map(q=>q.text).join("\n\n"),message:`${list.length} citas encontradas.${list.length>500?" Se muestran las primeras 500.":""}`,build(node){
      if(!list.length)return;
      const rows=list.slice(0,500).map(q=>{
        const b=txElement("button","Copiar");b.type="button";b.onclick=async()=>ctx.say(await txCopy(q.text)?"Cita copiada.":"La copia no está disponible.");
        const [line,col]=locate(q.start),go=txJump(`${line}:${col}`,"source",q.start,q.end,ctx);
        const surrounding=v.source.slice(Math.max(0,q.start-26),Math.min(v.source.length,q.end+26));
        return [go,q.text,surrounding,b];
      });
      node.append(txTable(["Línea:col.","Cita","Contexto","Acción"],rows));
    }};
  }
};
function discoverPrivate(v){
  const patterns=[
    ...(v.email?[["CORREO",/[\p{L}\p{N}._%+\-]+@[\p{L}\p{N}\-]+(?:\.[\p{L}\p{N}\-]+)*\.[\p{L}]{2,}/giu,3]]:[]),
    ...(v.phone?[["TELÉFONO",/(?<![\p{L}\d])(?:\+\d{1,3}[ .-]?)?(?:\(\d{2,4}\)[ .-]?)?\d(?:[ .-]?\d){7,13}(?![\p{L}\d])/gu,1]]:[]),
    ...(v.dni?[["DOCUMENTO",/(?<![\p{L}\d])(?:\d{8}|[XYZ]\d{7})[ -]?[A-Z](?![\p{L}\d])/giu,2]]:[])
  ];
  const manual=txLines(v.manual).map(s=>s.trim()).filter(Boolean);
  if(manual.length>200)throw Error("Introduce hasta 200 términos manuales.");
  for(const line of manual){
    const i=line.indexOf("|"),label=i>0?txUnaccent(line.slice(0,i)).toUpperCase().trim().replace(/[^A-Z0-9]+/g,"_").slice(0,28):"PERSONA";
    const term=i>0?line.slice(i+1).trim():line;
    if(!term)continue;
    if(term.length>300)throw Error("Cada término manual puede contener hasta 300 caracteres.");
    const body=txRegex(term);
    patterns.push([label||"PERSONA",new RegExp(/^[\p{L}\p{N}]/u.test(term)?"(?<![\\p{L}\\p{N}])"+body+(/[\p{L}\p{N}]$/u.test(term)?"(?![\\p{L}\\p{N}])":""):body,"giu"),4]);
  }
  const matches=[];
  for(const [kind,re,priority] of patterns)for(const m of v.source.matchAll(re)){
    if(matches.length>=12000)throw Error("Hay demasiadas coincidencias. Divide el texto en varios fragmentos.");
    const text=m[0],key=kind+"\0"+(kind==="TELÉFONO"?text.replace(/\D/g,""):txKey(text,{spaces:true}));
    matches.push({kind,priority,text,key,start:m.index,end:m.index+text.length});
  }
  const sortMatches=(a,b)=>a.start-b.start||b.end-a.end||b.priority-a.priority;
  const automatic=[];
  for(const match of matches.filter(m=>m.priority<4).sort(sortMatches)){
    if(!automatic.length||match.start>=automatic.at(-1).end)automatic.push(match);
  }
  function overlapsAutomatic(match){
    let lo=0,hi=automatic.length;
    while(lo<hi){const mid=(lo+hi)>>1;if(automatic[mid].end<=match.start)lo=mid+1;else hi=mid;}
    return lo<automatic.length&&automatic[lo].start<match.end;
  }
  const merged=[...automatic,...matches.filter(m=>m.priority===4&&!overlapsAutomatic(m))].sort(sortMatches);
  const out=[],ids=new Map(),counts=new Map();
  let previous=0;
  for(const m of merged){
    if(m.start<previous)continue;
    previous=m.end;
    if(!ids.has(m.key)){const n=(counts.get(m.kind)||0)+1;counts.set(m.kind,n);ids.set(m.key,n);}
    out.push({...m,label:`[${m.kind} ${ids.get(m.key)}]`});
  }
  return out;
}
TX.anonimizador={
  help:"Revisa cada sugerencia antes de exportar. En términos manuales usa un nombre por línea o ETIQUETA|término.",
  fields:[txMain(),txArea("manual","Nombres y términos manuales","",4),txCheck("email","Detectar correos",true),txCheck("phone","Detectar teléfonos",true),txCheck("dni","Detectar DNI/NIE",true),
    txAction("Aceptar todas",({state})=>{state.rejected=new Set();}),txAction("Desmarcar todas",({state})=>{state.rejected=new Set((state.suggestions||[]).map(m=>m.start));})],
  change(_,{state}){state.rejected=new Set();state.key=null;},
  render(v,{state}){
    if(state.key===null||!state.suggestions){state.key=v.source;state.suggestions=discoverPrivate(v);}
    const suggestions=state.suggestions,rejected=state.rejected ||= new Set();
    const accepted=suggestions.filter(m=>!rejected.has(m.start));
    let pos=0;
    const text=accepted.map(m=>{const result=v.source.slice(pos,m.start)+m.label;pos=m.end;return result;}).join("")+v.source.slice(pos);
    return {text,message:`${accepted.length} de ${suggestions.length} sustituciones aplicadas.`,build(node,ctx){
      if(!suggestions.length)return;
      const list=txElement("div",null,"tx-rows");
      for(const m of suggestions.slice(0,1000)){
        const row=txElement("div"),label=txElement("label"),check=txElement("input");
        check.type="checkbox";check.checked=!rejected.has(m.start);
        check.onchange=()=>{if(check.checked)rejected.delete(m.start);else rejected.add(m.start);state.reviewFocus=m.start;state.scroll=list.scrollTop;ctx.update();};
        check.dataset.match=m.start;
        label.append(check,document.createTextNode(m.text+" → "+m.label));
        row.append(label,txJump("Ver en el texto","source",m.start,m.end,ctx));list.append(row);
      }
      node.append(list);
      list.scrollTop=state.scroll||0;
      if(state.reviewFocus!==undefined){list.querySelector(`[data-match="${state.reviewFocus}"]`)?.focus({preventScroll:true});delete state.reviewFocus;}
      if(suggestions.length>1000)node.append(txElement("p","Se muestran las primeras 1000 sugerencias. Divide el texto para revisar todas por separado."));
    }};
  }
};
