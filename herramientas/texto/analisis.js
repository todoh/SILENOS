"use strict";

function countText(text){
  let characters=0,visible=0;
  for(const {segment} of txGraphemeSegment.segment(text)){
    characters++;
    if(!/^\s+$/u.test(segment))visible++;
  }
  return [txWords(text).length,characters,visible,text?txLines(text).length:0,txParagraphs(text).length];
}
TX.contador={
  help:"Pega un texto. Selecciona un fragmento para ver sus cifras al lado de las del documento completo.",
  fields:[txMain()],selectionKeys:["source"],
  render(v,{inputs,state}){
    const {selectionStart:a,selectionEnd:b}=inputs.source;
    if(state.countSource!==v.source){state.countSource=v.source;state.fullCount=countText(v.source);}
    const all=state.fullCount,chosen=a!==b?countText(v.source.slice(a,b)):null;
    const labels=["Palabras","Caracteres con espacios","Caracteres sin espacios","Líneas","Párrafos"];
    const rows=labels.map((label,i)=>[label,txNum(all[i]),...(chosen?[txNum(chosen[i])]:[])]);
    return {copy:rows.map(row=>row.join("\t")).join("\n"),node:txTable(["Medida","Documento",...(chosen?["Selección"]:[])],rows),
      message:chosen?"Se está contando también el fragmento seleccionado.":"Los caracteres se cuentan como unidades visibles, incluidos los emoji compuestos."};
  }
};
const stopWords=new Set(("a al algo alguna algunas alguno algunos ambos ante antes asi aún aunque bajo bien cada casi como con contra cual cuando de del desde donde dos durante e el ella ellas ellos en entre era eramos eran es esa esas ese esos esta estaba estaban estamos estan estar estas este esto estos fue fuera han hasta hay la las le les lo los luego mas me mediante menos mi mientras mis mucho muchos muy nada ni no nos nosotros nuestra nuestras nuestro nuestros o otra otras otro otros para pero poco por porque pues que quien se sea segun ser si sin sobre solo son su sus tal tambien tanto te tener tiene toda todas todo todos tras tu tus u un una unas uno unos usted ustedes va vamos vs y ya yo the and for of is in to with was were have has it that on or are as an by at from").split(" ").map(s=>txUnaccent(s)));
const isCommon=word=>stopWords.has(txUnaccent(word.toLocaleLowerCase("es")));
const hasLetters=text=>/\p{L}/u.test(text);
function vocabulary(source,v){
  const index=new Map();
  for(const word of txWords(source)){
    if(v.letters&&!hasLetters(word.text))continue;
    if(v.stop&&isCommon(word.text))continue;
    const key=txKey(word.text,{foldCase:!v.case,accents:v.accents});
    if(!index.has(key))index.set(key,{key,label:word.text,count:0});
    index.get(key).count++;
  }
  return [...index.values()];
}
TX.frecuencias={
  help:"Cuenta cada palabra y consulta qué proporción representa. El CSV incluye toda la lista filtrada.",
  fields:[txMain(),txCheck("stop","Excluir palabras comunes",true),txCheck("letters","Excluir números aislados",true),txCheck("accents","Agrupar variantes con y sin tilde"),txCheck("case","Distinguir mayúsculas"),txSelect("order","Ordenar por",["Frecuencia","Palabra"]),txNumber("limit","Filas visibles",30,1,500)],
  download:false,
  render(v){
    const list=vocabulary(v.source,v);
    list.sort(v.order==="Palabra"?(a,b)=>txCollate(a.label,b.label):(a,b)=>b.count-a.count||txCollate(a.label,b.label));
    const total=list.reduce((n,item)=>n+item.count,0);
    const rows=list.map(({label,count})=>[label,count,txNum(total?count*100/total:0)+" %"]);
    const header=["Palabra","Apariciones","Porcentaje"];
    return {copy:[header,...rows].map(row=>row.join("\t")).join("\n"),csv:txCsv([header,...rows]),count:rows.length,node:rows.length?txTable(header,rows.slice(0,v.limit)):null,
      message:`${txNum(list.length)} términos distintos · ${txNum(total)} apariciones filtradas.`};
  },
  exports:[{...txAction("Descargar CSV",r=>txDownload("frecuencias.csv","\uFEFF"+r.csv,"text/csv")),when:r=>r.count>0}]
};
function humanTime(seconds){
  if(seconds<=0)return "0 s";
  const n=Math.ceil(seconds),h=Math.floor(n/3600),m=Math.floor(n%3600/60),s=n%60;
  return [h?h+" h":"",m?m+" min":"",s?s+" s":""].filter(Boolean).join(" ");
}
function sectionsFor(source){
  const lines=txLines(source),sections=[];
  let title="",body=[];
  function finish(){
    const text=body.join("\n");
    if(title||text.trim())sections.push({title:title||"Introducción",text});
    body=[];
  }
  for(const row of lines){
    const h=row.match(/^\s{0,3}#{1,6}\s+(.+?)\s*#*$/);
    if(h){finish();title=h[1];}else body.push(row);
  }
  finish();
  if(sections.length<=1&&!title)return txParagraphs(source).map((text,i)=>({title:"Párrafo "+(i+1),text}));
  return sections;
}
TX["tiempo-lectura"]={
  help:"Configura palabras por minuto para cada modo. Usa encabezados Markdown para dividir por secciones o líneas en blanco para dividir por párrafos.",
  fields:[txMain(),txNumber("silent","Lectura silenciosa (palabras/minuto)",220,30,1500),txNumber("aloud","Lectura en voz alta (palabras/minuto)",140,30,1000)],
  render(v){
    const total=txWords(v.source).length,estimate=n=>[txNum(n),humanTime(n/v.silent*60),humanTime(n/v.aloud*60)];
    const rows=sectionsFor(v.source).map(({title,text})=>[title,...estimate(txWords(title==="Introducción"||/^Párrafo \d+$/.test(title)?text:title+" "+text).length)]);
    const head=["Sección","Palabras","En silencio","En voz alta"],all=["Total",...estimate(total)];
    return {copy:[head,all,...rows].map(row=>row.join("\t")).join("\n"),node:txTable(head,[all,...rows.slice(0,300)]),message:rows.length>300?"Se muestran las primeras 300 secciones.":""};
  }
};
function estimatedSyllables(word){
  const base=word.toLocaleLowerCase("es").normalize("NFC").replace(/([qg])u([eiéí])/g,"$1$2").replace(/([aeiouáéíóúü])h(?=[aeiouáéíóúü])/g,"$1").replace(/y$/,"i");
  const strong=/[aeoáéó]/,stressed=/[íú]/;
  let count=0;
  for(const [run] of base.matchAll(/[aeiouáéíóúü]+/g)){
    const vowels=[...run];
    count++;
    let groupStrong=strong.test(vowels[0]),groupCount=1;
    for(let i=1;i<vowels.length;i++){
      const prev=vowels[i-1],cur=vowels[i],hasStrong=strong.test(cur);
      if(stressed.test(prev)||stressed.test(cur)||groupStrong&&hasStrong||groupCount>=3||prev===cur){count++;groupStrong=hasStrong;groupCount=1;}
      else {groupStrong ||= hasStrong;groupCount++;}
    }
  }
  return Math.max(1,count);
}
TX.legibilidad={
  help:"Calcula una estimación de Fernández Huerta. El recuento silábico es aproximado y el resultado es más estable en textos largos.",
  fields:[txMain(),txNumber("limit","Frases largas que se muestran",8,1,50)],
  render(v,ctx){
    const words=txWords(v.source).filter(w=>hasLetters(w.text)),sentences=txSentences(v.source).filter(s=>hasLetters(s.text));
    if(!words.length||!sentences.length)return {message:"Introduce un texto en español para calcular el índice."};
    const cache=new Map();
    let syllables=0;
    for(const {text} of words){
      const key=text.toLocaleLowerCase("es").normalize("NFC");
      if(!cache.has(key))cache.set(key,estimatedSyllables(key));
      syllables+=cache.get(key);
    }
    const spw=syllables/words.length,wps=words.length/sentences.length;
    const score=206.84-.60*100*spw-1.02*100*sentences.length/words.length;
    const category=score>=90?"Muy fácil":score>=80?"Fácil":score>=70?"Bastante fácil":score>=60?"Normal":score>=50?"Bastante difícil":score>=30?"Difícil":"Muy difícil";
    const summary=[["Índice Fernández Huerta",txNum(score)+" · "+category],["Palabras",txNum(words.length)],["Frases",txNum(sentences.length)],["Sílabas estimadas",txNum(syllables)],["Sílabas por palabra",txNum(spw)],["Palabras por frase",txNum(wps)]];
    const longest=sentences.map(s=>({...s,count:txWords(s.text).filter(w=>hasLetters(w.text)).length})).sort((a,b)=>b.count-a.count).slice(0,v.limit);
    return {copy:summary.map(row=>row.join("\t")).join("\n")+"\n\nFrases largas\n"+longest.map(s=>s.count+"\t"+s.text).join("\n"),
      message:words.length<100?"Muestra inferior a 100 palabras. Interpreta el índice con cautela.":"Puntuación estimada para este texto.",
      build(node){
        node.append(txTable(["Medida","Resultado"],summary),txElement("h3","Frases más largas"),txTable(["Palabras","Frase"],longest.map(s=>[s.count,txJump(s.text,"source",s.index,s.index+s.text.length,ctx)])));
        const reference=txElement("a","Referencia de la fórmula");reference.href="https://digibug.ugr.es/bitstream/handle/10481/1831/1735707x.pdf?sequence=1";reference.target="_blank";reference.rel="noopener";node.append(reference);
      }};
  }
};
function paragraphTokens(text){
  const breaks=/\r?\n[\t ]*\r?\n/g,groups=[];
  let start=0;
  for(const br of text.matchAll(breaks)){
    if(br.index>start)groups.push({start,text:text.slice(start,br.index)});
    start=br.index+br[0].length;
  }
  if(start<text.length)groups.push({start,text:text.slice(start)});
  return groups.map(g=>({start:g.start,text:g.text,tokens:txWords(g.text).map(w=>({...w,index:w.index+g.start,end:w.end+g.start,key:txKey(w.text)}))}));
}
function phrasesIn(group,size){
  const out=[],{tokens,start,text}=group;
  for(let i=0;i+size<=tokens.length;i++){
    const first=tokens[i],last=tokens[i+size-1];
    let contiguous=true;
    for(let j=i+1;j<i+size;j++)if(!/^[\t \r\n]+$/.test(text.slice(tokens[j-1].end-start,tokens[j].index-start))){contiguous=false;break;}
    if(contiguous)out.push({key:tokens.slice(i,i+size).map(w=>w.key).join(" "),label:text.slice(first.index-start,last.end-start),start:first.index,end:last.end,i});
  }
  return out;
}
TX.repeticiones={
  help:"Detecta palabras o frases que vuelven a aparecer dentro del mismo párrafo. Pulsa una aparición para seleccionarla en el original.",
  fields:[txMain(),txSelect("size","Longitud",["Una palabra","Dos palabras","Tres palabras"]),txNumber("distance","Distancia máxima en palabras (0 = párrafo)",40,0,5000),txCheck("stop","Omitir términos comunes",true)],
  render(v,ctx){
    const size={"Una palabra":1,"Dos palabras":2,"Tres palabras":3}[v.size],found=new Map();
    for(const group of paragraphTokens(v.source)){
      const last=new Map();
      for(const p of phrasesIn(group,size)){
        if(v.stop&&p.key.split(" ").every(isCommon))continue;
        const before=last.get(p.key);
        if(before&&(!v.distance||p.i-before.i<=v.distance)){
          if(!found.has(p.key))found.set(p.key,{label:p.label,items:new Map()});
          const result=found.get(p.key);
          result.items.set(before.start,before);result.items.set(p.start,p);
        }
        last.set(p.key,p);
      }
    }
    const list=[...found.values()].sort((a,b)=>b.items.size-a.items.size||txCollate(a.label,b.label));
    const highlights=list.flatMap(x=>[...x.items.values()]).sort((a,b)=>a.start-b.start||b.end-a.end).slice(0,2000);
    return {copy:list.map(x=>x.label+"\t"+x.items.size).join("\n"),message:`${txNum(list.length)} términos o frases repetidos.`,build(node){
      if(!list.length)return;
      const rows=list.slice(0,200).map(entry=>{
        const links=txElement("div",null,"tx-actions"),items=[...entry.items.values()];
        items.slice(0,15).forEach((p,i)=>links.append(txJump(String(i+1),"source",p.start,p.end,ctx)));
        if(items.length>15){
          const index=txElement("input");index.type="number";index.min=1;index.max=items.length;index.value=16;index.setAttribute("aria-label","Número de aparición para "+entry.label);
          const more=txElement("button","Ir");more.type="button";more.onclick=()=>{const p=items[Number(index.value)-1];if(p)ctx.select("source",p.start,p.end);};
          links.append(index,more);
        }
        return [entry.label,entry.items.size,links];
      });
      node.append(txMarked(v.source,highlights),txTable(["Término","Apariciones","Ir a"],rows));
      if(list.length>200||highlights.length>=2000)node.append(txElement("p","La vista previa muestra una parte de las repeticiones. La descarga incluye la lista de términos."));
    }};
  }
};
TX["palabras-clave"]={
  help:"Sugiere términos de una a tres palabras. La puntuación combina frecuencia, longitud y presencia en distintos párrafos.",
  fields:[txMain(),txSelect("size","Tamaño de frase",["De una a tres palabras","Solo palabras","Dos palabras","Tres palabras"]),txNumber("minimum","Frecuencia mínima",2,1,100),txNumber("limit","Máximo de sugerencias",30,1,150),txArea("exclude","Excluir términos (uno por línea)","",3)],
  change(_,{state}){state.selection=new Set();state.keywords=null;},
  render(v,{state}){
    const off=new Set(txLines(v.exclude).map(x=>txKey(x,{spaces:true})).filter(Boolean)),sizes={"De una a tres palabras":[1,2,3],"Solo palabras":[1],"Dos palabras":[2],"Tres palabras":[3]}[v.size];
    if(!state.keywords){
      const found=new Map(),groups=paragraphTokens(v.source);
      groups.forEach((group,g)=>{
        for(const size of sizes)for(const p of phrasesIn(group,size)){
          const words=p.key.split(" ");
          if(!hasLetters(p.key)||isCommon(words[0])||isCommon(words.at(-1))||off.has(p.key)||words.some(w=>off.has(w)))continue;
          if(p.key.length<3)continue;
          if(!found.has(p.key))found.set(p.key,{key:p.key,label:p.label,count:0,sections:0,last:-1,size});
          const row=found.get(p.key);row.count++;if(row.last!==g){row.sections++;row.last=g;}
        }
      });
      state.keywords=[...found.values()].filter(x=>x.count>=v.minimum).map(x=>({...x,score:x.count*(1+.22*(x.size-1))*(1+.18*Math.log2(x.sections))})).sort((a,b)=>b.score-a.score||txCollate(a.label,b.label)).slice(0,v.limit);
      state.selection=new Set(state.keywords.map(x=>x.key));
    }
    const list=state.keywords,selected=state.selection;
    return {copy:list.filter(x=>selected.has(x.key)).map(x=>x.label).join("\n"),message:`${list.length} sugerencias · ${selected.size} seleccionadas.`,build(node,ctx){
      if(!list.length)return;
      const all=txElement("button",selected.size===list.length?"Desmarcar todas":"Seleccionar todas");
      all.type="button";all.onclick=()=>{state.selection=selected.size===list.length?new Set():new Set(list.map(x=>x.key));ctx.update();};
      node.append(all,txTable(["Término","Frecuencia","Párrafos","Puntuación"],list.map((x,i)=>{
        const label=txElement("label"),check=txElement("input");check.type="checkbox";check.checked=selected.has(x.key);check.dataset.keyword=i;
        check.onchange=()=>{if(check.checked)selected.add(x.key);else selected.delete(x.key);state.keywordFocus=i;ctx.update();};
        label.append(check,document.createTextNode(x.label));
        return [label,x.count,x.sections,txNum(x.score)];
      })));
      if(state.keywordFocus!==undefined){node.querySelector(`[data-keyword="${state.keywordFocus}"]`)?.focus({preventScroll:true});delete state.keywordFocus;}
    }};
  }
};
