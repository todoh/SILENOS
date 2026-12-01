"use strict";

TX["limpiar-espacios"]={
  help:"Elige qué espacios quieres quitar. Puedes conservar la sangría al inicio de cada línea.",
  fields:[txMain(),txCheck("trim","Quitar espacios de los bordes",true),txCheck("collapse","Reducir grupos de espacios a uno",true),txCheck("tabs","Sustituir tabulaciones",true),txNumber("width","Espacios por tabulación",4,1,16),txCheck("indent","Conservar sangría",true)],
  render(v){
    const text=v.source.replace(/[^\r\n]+/g,row=>{
      const leading=v.indent?row.match(/^[\t\p{Zs}]*/u)[0]:"";
      let body=row.slice(leading.length);
      if(v.tabs)body=body.replace(/\t/g," ".repeat(v.width));
      if(v.trim)body=body.replace(/^[\t\p{Zs}]+|[\t\p{Zs}]+$/gu,"");
      if(v.collapse)body=body.replace(/\p{Zs}{2,}/gu," ");
      return (v.tabs?leading.replace(/\t/g," ".repeat(v.width)):leading)+body;
    });
    return {text,message:`${txNum(txLines(v.source).length)} líneas · ${txNum(text.length)} unidades de texto.`};
  }
};
const capWord=word=>word.replace(/\p{L}/u,c=>c.toLocaleUpperCase("es"));
TX.mayusculas={
  help:"Escoge una transformación. Para capitalizar frases se usan los límites de oración en español.",
  fields:[txMain(),txSelect("mode","Transformación",["Mayúsculas","Minúsculas","Inicial de frase","Inicial de cada palabra"])],
  render(v){
    if(v.mode==="Mayúsculas")return v.source.toLocaleUpperCase("es");
    const text=v.source.toLocaleLowerCase("es");
    if(v.mode==="Minúsculas")return text;
    const segments=v.mode==="Inicial de frase"?txSentenceSegment:txWordSegment;
    return Array.from(segments.segment(text),item=>capWord(item.segment)).join("");
  }
};
const txNumericCollator=new Intl.Collator("es",{numeric:true,sensitivity:"base"});
const txNaturalCS=new Intl.Collator("es",{numeric:true,sensitivity:"variant"});
const txAlphabetCS=new Intl.Collator("es");
function leadingNumber(text){
  const m=text.trimStart().match(/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)/);
  return m?Number(m[0].replace(",",".")):null;
}
TX["ordenar-lineas"]={
  help:"Ordena líneas independientemente. El modo numérico usa el número al comienzo de la línea.",
  fields:[txMain(),txSelect("mode","Tipo de orden",["Alfabético","Natural","Numérico"]),txSelect("dir","Dirección",["Ascendente","Descendente"]),txCheck("case","Ignorar mayúsculas y tildes",true),txCheck("blank","Quitar líneas vacías",true)],
  render(v){
    if(!v.source)return "";
    const collator=v.mode==="Natural"?(v.case?txNumericCollator:txNaturalCS):(v.case?txAlpha:txAlphabetCS),dir=v.dir==="Ascendente"?1:-1;
    const list=txLines(v.source).filter(row=>!v.blank||row.trim()).map(line=>({line,n:v.mode==="Numérico"?leadingNumber(line):null}));
    list.sort((a,b)=>{
      if(v.mode==="Numérico"&&(a.n!==null||b.n!==null)){
        if(a.n===null)return 1;
        if(b.n===null)return -1;
        const diff=a.n-b.n;
        if(diff)return dir*diff;
        return 0;
      }
      return dir*collator.compare(a.line,b.line);
    });
    return {text:list.map(a=>a.line).join("\n"),message:txNum(list.length)+" líneas ordenadas."};
  }
};
TX["lineas-duplicadas"]={
  help:"Elige qué aparición se conserva y qué diferencias se ignoran al comparar las líneas.",
  fields:[txMain(),txSelect("keep","Conservar",["Primera aparición","Última aparición"]),txCheck("foldCase","Ignorar mayúsculas",true),txCheck("accents","Ignorar tildes"),txCheck("spaces","Ignorar espacios de los bordes y grupos repetidos",true),txCheck("blanks","Quitar líneas vacías")],
  render(v){
    if(!v.source)return "";
    const lines=txLines(v.source),keys=lines.map(line=>txKey(line,v)),picked=new Map();
    for(const [i,key] of keys.entries())if(v.keep==="Última aparición"||!picked.has(key))picked.set(key,i);
    const kept=[],removed=[];
    lines.forEach((line,i)=>{
      if(v.blanks&&!line.trim()){removed.push([i+1,line,"Vacía"]);return;}
      if(picked.get(keys[i])===i)kept.push(line);else removed.push([i+1,line,"Duplicada"]);
    });
    return {text:kept.join("\n"),message:`${txNum(kept.length)} conservadas · ${txNum(removed.length)} descartadas.`,
      build(node){if(removed.length){const d=txElement("details");d.append(txElement("summary","Ver líneas descartadas"),txTable(["Línea","Texto","Motivo"],removed.slice(0,1000)));if(removed.length>1000)d.append(txElement("p","Se muestran las primeras 1000 líneas descartadas."));node.append(d);}}};
  }
};
TX["numerar-parrafos"]={
  help:"Usa {n} como marcador de número en el formato. Los párrafos se separan con una línea en blanco.",
  fields:[txMain(),txSelect("mode","Numerar",["Párrafos","Líneas"]),txNumber("start","Número inicial",1,-10000,10000),txNumber("step","Incremento",1,-1000,1000),txInput("style","Formato del prefijo","{n}. "),txCheck("empty","Numerar también líneas vacías")],
  render(v){
    if(!v.style.includes("{n}"))throw Error("Incluye {n} en el formato del prefijo.");
    let n=v.start,inside=false;
    const rows=txLines(v.source);
    const text=rows.map(row=>{
      const blank=!row.trim();
      if(v.mode==="Párrafos"){
        if(blank){inside=false;return row;}
        if(inside)return row;
        inside=true;
      }else if(blank&&!v.empty)return row;
      const prefix=v.style.replaceAll("{n}",String(n));n+=v.step;
      return prefix+row;
    }).join("\n");
    return {text,message:`${v.step===0?"Prefijo fijo aplicado.":txNum((n-v.start)/v.step)+" elementos numerados."}`};
  }
};
const loremCorpus=[
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
  "Integer posuere erat a ante venenatis dapibus posuere velit aliquet.",
  "Vivamus sagittis lacus vel augue laoreet rutrum faucibus dolor auctor.",
  "Praesent commodo cursus magna, vel scelerisque nisl consectetur et.",
  "Donec ullamcorper nulla non metus auctor fringilla.",
  "Cras mattis consectetur purus sit amet fermentum.",
  "Aenean lacinia bibendum nulla sed consectetur.",
  "Curabitur blandit tempus porttitor."
];
const spanishCorpus=[
  "El equipo revisó los apuntes al comienzo de la jornada.",
  "Cada propuesta ocupa un espacio distinto en el cuaderno.",
  "El recorrido empieza en la entrada y continúa por el patio.",
  "Durante la tarde se reparten las tareas de la semana.",
  "La primera versión recoge las ideas principales del grupo.",
  "Los detalles se incorporan cuando la estructura está preparada.",
  "Al finalizar la sesión queda un resumen con los acuerdos.",
  "Esta página sirve para comprobar la lectura y el espaciado."
];
TX["texto-relleno"]={
  inputHeading:"Generación",
  help:"Configura la unidad y la cantidad. Generar otra versión cambia el orden de las frases.",
  fields:[txSelect("language","Estilo",["Lorem ipsum","Español neutro"]),txSelect("unit","Unidad",["Párrafos","Frases","Palabras"]),txNumber("count","Cantidad",3,1,500),txNumber("per","Frases por párrafo",4,1,16),
    txAction("Generar otra versión",({state})=>{state.rotation=(state.rotation||0)+1;})],
  render(v,{state}){
    const corpus=v.language==="Lorem ipsum"?loremCorpus:spanishCorpus,rotate=state.rotation||0;
    const phrase=i=>corpus[(i+rotate)%corpus.length];
    let units;
    if(v.unit==="Palabras"){
      const words=corpus.flatMap(s=>txWords(s).map(w=>w.text.toLocaleLowerCase("es")));
      units=Array.from({length:v.count},(_,i)=>words[(i+rotate*7)%words.length]);
    }else if(v.unit==="Frases")units=Array.from({length:v.count},(_,i)=>phrase(i));
    else units=Array.from({length:v.count},(_,i)=>Array.from({length:v.per},(_,j)=>phrase(i*v.per+j)).join(" "));
    return {text:units.join(v.unit==="Párrafos"?"\n\n":" "),message:`${txNum(v.count)} ${v.count===1?{Palabras:"palabra",Frases:"frase",Párrafos:"párrafo"}[v.unit]:v.unit.toLowerCase()}.`};
  }
};
TX.slugs={
  help:"Elige un separador. El modo por lotes genera un identificador para cada título en su propia línea.",
  fields:[txMain("","Título o lista de títulos"),txSelect("sep","Separador",["Guion (-)","Guion bajo (_)","Punto (.)"]),txNumber("max","Longitud máxima",70,1,300),txCheck("batch","Generar un slug por línea",true)],
  render(v){
    const sep={"Guion (-)":"-","Guion bajo (_)":"_","Punto (.)":"."}[v.sep];
    const items=v.batch?txLines(v.source):[v.source];
    const out=items.map(item=>txUnaccent(item).toLowerCase().replace(/[^a-z0-9]+/g,sep).replace(new RegExp("^"+txRegex(sep)+"+|"+txRegex(sep)+"+$","g"),"").slice(0,v.max).replace(new RegExp(txRegex(sep)+"+$"),""));
    return {text:out.join("\n"),message:txNum(out.filter(Boolean).length)+" slugs generados."};
  }
};
TX["normalizar-acentos"]={
  help:"NFC y NFD normalizan el texto para comparar caracteres. El modo Quitar marcas elimina diacríticos y permite conservar ñ y ü.",
  fields:[txMain(),txSelect("mode","Transformación",["Quitar marcas","Normalizar a NFC","Normalizar a NFD","Normalizar a NFKC","Normalizar a NFKD"]),txCheck("keepN","Conservar ñ",true),txCheck("keepU","Conservar ü",true)],
  render(v){
    return v.mode==="Quitar marcas"?txUnaccent(v.source,v.keepN,v.keepU):v.source.normalize(v.mode.slice(-4).trim());
  }
};
const pairedQuotes={"«":"»","“":"”","‘":"’"};
const isApostrophe=(prev,next)=>Boolean(prev&&next&&/[\p{L}\p{N}\p{M}]/u.test(prev)&&/[\p{L}\p{N}\p{M}]/u.test(next));
function quoteStyle(text,style,apost){
  const stack=[],chars=Array.from(text);
  const double=style==="Españolas"?["«","»"]:style==="Inglesas"?["“","”"]:['"','"'];
  const single=style==="Rectas"?["'","'"]:["‘","’"];
  return chars.map((c,i)=>{
    if(!/[«»“”‘’"']/u.test(c))return c;
    const previous=chars[i-1],next=chars[i+1];
    const singleKind="'‘’".includes(c);
    if(singleKind&&isApostrophe(previous,next))return apost==="Tipográfico"?"’":apost==="Recto"?"'":c;
    const kind=singleKind?"single":"double",current=stack.at(-1);
    const explicitClose="»”’".includes(c),explicitOpen="«“‘".includes(c);
    if(explicitClose||!explicitOpen&&current?.kind===kind){
      if(current?.kind===kind){stack.pop();return current.pair[1];}
      return (singleKind?single:double)[1];
    }
    const pair=singleKind?single:style==="Españolas"&&stack.some(entry=>entry.kind==="double")?["“","”"]:double;
    stack.push({kind,pair});return pair[0];
  }).join("");
}
TX.comillas={
  help:"Elige el estilo y cómo tratar los apóstrofos entre letras. En estilo español, las citas dobles internas usan comillas inglesas.",
  fields:[txMain(),txSelect("style","Comillas",["Españolas","Inglesas","Rectas"]),txSelect("apost","Apóstrofos dentro de palabras",["Conservar","Tipográfico","Recto"])],
  render(v){return quoteStyle(v.source,v.style,v.apost);}
};
TX["saltos-linea"]={
  help:"Une líneas partidas dentro de un párrafo. Puedes conservar listas y recomponer palabras partidas con guion.",
  fields:[txMain(),txCheck("paragraphs","Conservar separación entre párrafos",true),txCheck("lists","Conservar comienzos de listas",true),txCheck("hyphen","Recomponer palabras partidas con guion"),txCheck("unwrap","Quitar prefijo de correo >")],
  render(v){
    const rows=txLines(v.source).map(s=>(v.unwrap?s.replace(/^(?:\s*>)+\s*/,""):s).trim());
    let out="",gap=false;
    for(const line of rows){
      if(!line){gap=true;continue;}
      if(out){
        if(gap&&v.paragraphs)out+="\n\n";
        else if(v.lists&&/^(?:[-*•▪◦]|\d+[.)])\s+/.test(line))out+="\n";
        else if(v.hyphen&&!gap&&/\p{L}[-\u00ad]$/u.test(out)&&/^\p{Ll}/u.test(line))out=out.slice(0,-1);
        else out+=" ";
      }
      out+=line;gap=false;
    }
    return out;
  }
};
TX["listas-a-texto"]={
  help:"Pega un elemento por línea. Elige qué separa los elementos y si quieres una conjunción antes del último.",
  fields:[txMain("","Lista de elementos"),txSelect("sep","Separador",["Coma","Punto y coma","Barra","Personalizado"]),txInput("custom","Separador personalizado"," · "),txSelect("last","Conjunción final",["y","e","o","u","Ninguna"]),txCheck("strip","Quitar viñetas y numeración",true),txCheck("end","Añadir punto final")],
  render(v){
    const sep={Coma:", ","Punto y coma":"; ",Barra:" / ",Personalizado:v.custom}[v.sep];
    const list=txLines(v.source).map(s=>v.strip?s.trim().replace(/^(?:[-*+•▪◦]|\(?\d+[.)]|[a-zA-Z][.)])\s+/u,""):s.trim()).filter(Boolean);
    const text=list.length>1&&v.last!=="Ninguna"?list.slice(0,-1).join(sep)+" "+v.last+" "+list.at(-1):list.join(sep);
    return {text:text+(text&&v.end&&!/[.!?…]$/.test(text)?".":""),message:`${txNum(list.length)} elementos unidos.`};
  }
};
