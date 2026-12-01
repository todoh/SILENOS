"use strict";

const TX={};
const TX_MAX=200000;
const txWordSegment=new Intl.Segmenter("es",{granularity:"word"});
const txGraphemeSegment=new Intl.Segmenter("es",{granularity:"grapheme"});
const txSentenceSegment=new Intl.Segmenter("es",{granularity:"sentence"});
const txFormat=new Intl.NumberFormat("es-ES",{maximumFractionDigits:2});
const txAlpha=new Intl.Collator("es",{sensitivity:"base"});
const txNum=n=>txFormat.format(n);
const txNL=text=>text.replace(/\r\n?|\u2028|\u2029/g,"\n");
const txLines=text=>txNL(text).split("\n");
const txParagraphs=text=>txNL(text).split(/\n[^\S\n]*\n(?:[^\S\n]*\n)*/).filter(p=>p.trim());
const txWords=text=>Array.from(txWordSegment.segment(text)).filter(s=>s.isWordLike).map(s=>({text:s.segment,index:s.index,end:s.index+s.segment.length}));
const txSentences=text=>Array.from(txSentenceSegment.segment(text)).filter(s=>/\p{L}|\p{N}/u.test(s.segment)).map(s=>({text:s.segment.trim(),index:s.index+s.segment.search(/\S/)}));
function txElement(tag,value,cls){
  const node=document.createElement(tag);
  if(value!==undefined&&value!==null)node.textContent=value;
  if(cls)node.className=cls;
  return node;
}
const txEsc=value=>String(value).replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[x]);
const txRegex=value=>value.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
const txArea=(key,label,value="",rows=10)=>({key,label,value,rows,type:"textarea"});
const txInput=(key,label,value="")=>({key,label,value,type:"text"});
const txCheck=(key,label,value=false)=>({key,label,value,type:"checkbox"});
const txSelect=(key,label,options,value=options[0])=>({key,label,value,options,type:"select"});
const txNumber=(key,label,value,min,max)=>({key,label,value,min,max,type:"number"});
const txAction=(label,run)=>({label,run});
const txMain=(value="",label="Texto de entrada")=>txArea("source",label,value);
const txFile=(key,label,accept)=>({key,label,accept,type:"file"});
const txCollate=(a,b)=>txAlpha.compare(a,b);
function txKey(text,{foldCase=true,accents=false,spaces=false}={}){
  let key=text.normalize("NFC");
  if(spaces)key=key.trim().replace(/\s+/gu," ");
  if(foldCase)key=key.toLocaleLowerCase("es");
  if(accents)key=txUnaccent(key);
  return key;
}
function txUnaccent(text,keepN=false,keepU=false){
  return text.normalize("NFD").replace(/(\P{M})(\p{M}*)/gu,(m,base,marks)=>{
    const keep=base.toLowerCase()==="n"&&keepN?"\u0303":base.toLowerCase()==="u"&&keepU?"\u0308":"";
    return base+(keep&&marks.includes(keep)?keep:"");
  }).replace(/^\p{M}+/u,"").normalize("NFC");
}
function txDownload(name,data,mime="text/plain"){
  const blob=data instanceof Blob?data:new Blob([data],{type:mime+";charset=utf-8"});
  const url=URL.createObjectURL(blob),a=txElement("a");a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
async function txCopy(value,fallback){
  try{await navigator.clipboard.writeText(value);return true;}
  catch{
    const input=fallback?.value===value?fallback:txElement("textarea",value);
    if(!input.isConnected){input.style.position="fixed";input.style.left="-10000px";document.body.append(input);}
    input.focus();input.select();
    const done=document.execCommand("copy");
    if(input!==fallback)input.remove();
    return done;
  }
}
function txTable(headers,rows){
  const wrap=txElement("div",null,"tx-table"),table=txElement("table"),head=txElement("thead"),h=txElement("tr"),body=txElement("tbody");
  for(const label of headers){const cell=txElement("th",label);cell.scope="col";h.append(cell);}
  head.append(h);
  for(const row of rows){
    const tr=txElement("tr");
    for(const value of row){const cell=txElement("td");if(value instanceof Node)cell.append(value);else cell.textContent=String(value);tr.append(cell);}
    body.append(tr);
  }
  table.append(head,body);wrap.append(table);return wrap;
}
function txMarked(text,ranges,selected=-1){
  const out=txElement("div",null,"tx-marked");
  let from=0;
  for(const [i,x] of ranges.entries()){
    if(x.start<from)continue;
    out.append(document.createTextNode(text.slice(from,x.start)));
    const mark=txElement("mark",text.slice(x.start,x.end));
    if(i===selected)mark.classList.add("tx-active");
    out.append(mark);from=x.end;
  }
  out.append(document.createTextNode(text.slice(from)));return out;
}
function txJump(label,key,start,end,ctx){
  const b=txElement("button",label);b.type="button";b.onclick=()=>ctx.select(key,start,end);return b;
}
const txCsv=rows=>rows.map(row=>row.map(value=>'"'+String(value).replace(/"/g,'""')+'"').join(",")).join("\r\n");
