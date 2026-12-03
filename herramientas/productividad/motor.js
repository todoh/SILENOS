"use strict";

const PT={},DAY=86400000,MIN=60000;
const pField=(key,label,value,type="text",options)=>({key,label,value,type,options});
const pt=(k,l,v="")=>pField(k,l,v),pa=(k,l,v="")=>pField(k,l,v,"textarea"),pd=(k,l,v)=>pField(k,l,v,"date"),ph=(k,l,v)=>pField(k,l,v,"time"),
 pm=(k,l,v)=>pField(k,l,v,"month"),ps=(k,l,options,v=options[0])=>pField(k,l,v,"select",options),pc=(k,l,v=false)=>pField(k,l,v,"checkbox");
const P_WEEK=["Lunes","Martes","Miércoles","Jueves","Viernes","Sábado","Domingo"];
const P_ZONE=Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC";
const pNum=new Intl.NumberFormat("es-ES",{maximumFractionDigits:2});
const pFmt=n=>typeof n==="number"?pNum.format(n):String(n??"");
const pRows=s=>String(s??"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
const pParts=(s,n)=>{const a=s.split(";").map(x=>x.trim());if(a.length!==n)throw Error("Se esperaban "+n+" campos separados por ; en «"+s.slice(0,120)+"».");return a;};
const pAct=(name,run)=>({name,run});
const pRes=(title,steps=[],extra={})=>({title,steps,...extra});
const pOut=(name,data,type="text/plain")=>({name,data,type});
const pCSV=(name,rows)=>pOut(name,rows.map(r=>r.map(x=>{
 const s=String(x??""),prefix=typeof x==="string"&&/^[\s\uFEFF]*[=+@-]/u.test(s)?"'":"";
 return '"'+prefix+s.replaceAll('"','""')+'"';
}).join(",")).join("\r\n"),"text/csv");
function pInt(s,min,max,label){
 if(!/^-?\d+$/.test(String(s).trim()))throw Error(label+" debe ser un número entero.");
 const n=Number(s);if(!Number.isSafeInteger(n)||n<min||n>max)throw Error(label+" debe estar entre "+min+" y "+max+".");return n;
}
function pUTC(y,m,d,h=0,n=0){
 const t=new Date(0);t.setUTCFullYear(y,m-1,d);t.setUTCHours(h,n,0,0);return t.getTime();
}
function pDay(s){
 const m=String(s).match(/^(\d{4})-(\d{2})-(\d{2})$/);
 if(!m||+m[1]<1900||+m[1]>2199)throw Error("Usa una fecha válida entre 1900 y 2199.");
 const [y,mo,d]=m.slice(1).map(Number),x=pUTC(y,mo,d);
 if(pISO(x)!==s)throw Error("Fecha no válida: "+s+".");return x;
}
function pISO(x){return new Date(x).toISOString().slice(0,10);}
function pToday(){const now=new Date();return pISO(pUTC(now.getFullYear(),now.getMonth()+1,now.getDate()));}
const P_TODAY=pToday(),P_TOMORROW=pISO(pDay(P_TODAY)+DAY);
function pClock(s){
 const m=String(s).match(/^(\d{2}):(\d{2})$/);
 if(!m||+m[1]>23||+m[2]>59)throw Error("Usa una hora válida en formato HH:MM.");
 return +m[1]*60+ +m[2];
}
const pPad=n=>String(n).padStart(2,"0");
const pHH=m=>pPad(Math.floor(m/60)%24)+":"+pPad(m%60);
const pDuration=m=>{const sign=m<0?"−":"";m=Math.abs(Math.round(m));return sign+Math.floor(m/60)+" h "+pPad(m%60)+" min";};
function pTime(ms,centis=false){
 const n=Math.max(0,Math.floor(ms)),s=Math.floor(n/1000),m=Math.floor(s/60),h=Math.floor(m/60);
 return pPad(h)+":"+pPad(m%60)+":"+pPad(s%60)+(centis?"."+pPad(Math.floor(n%1000/10)):"");
}
const zones=new Map();
function pZFmt(zone){
 if(zones.has(zone))return zones.get(zone);
 let f;try{f=new Intl.DateTimeFormat("en-GB",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});}
 catch{throw Error("Zona horaria no válida: "+zone+". Usa un identificador como Europe/Madrid.");}
 if(zones.size>=80)zones.clear();zones.set(zone,f);return f;
}
function pPartsAt(epoch,zone){const o={};for(const x of pZFmt(zone).formatToParts(epoch))if(x.type!=="literal")o[x.type]=+x.value;return o;}
function pLocal(epoch,zone){const o=pPartsAt(epoch,zone);return {date:o.year+"-"+pPad(o.month)+"-"+pPad(o.day),clock:pPad(o.hour)+":"+pPad(o.minute)};}
function pEpoch(day,clock,zone,fold="Primera hora"){
 zone=String(zone).trim();if(!zone)throw Error("Introduce una zona horaria IANA.");
 const target=pDay(day)+pClock(clock)*MIN,offsets=new Set();
 for(const h of [-36,-12,0,12,36]){
  const t=target+h*60*MIN,o=pPartsAt(t,zone);
  offsets.add(pUTC(o.year,o.month,o.day,o.hour,o.minute)+o.second*1000-t);
 }
 const matches=[...offsets].map(o=>target-o).filter(t=>{const s=pLocal(t,zone);return s.date===day&&s.clock===clock;}).sort((a,b)=>a-b);
 if(!matches.length)throw Error("La hora "+clock+" del "+day+" no existe en "+zone+" por un cambio de hora.");
 return {time:fold==="Segunda hora"?matches.at(-1):matches[0],ambiguous:matches.length>1};
}
const pFold=()=>ps("fold","Si la hora se repite",["Primera hora","Segunda hora"]);
const pZone=(k="zone",l="Zona horaria IANA")=>pt(k,l,P_ZONE);
function pDays(a,b){
 const start=pDay(a),end=pDay(b);if(start>end)throw Error("La fecha final debe ser igual o posterior a la inicial.");return [start,end];
}
function pICSesc(s){return String(s??"").replace(/\\/g,"\\\\").replace(/\r\n|\n|\r/g,"\\n").replace(/([,;])/g,"\\$1");}
const pIcsTime=n=>new Date(n).toISOString().replace(/[-:]|\.\d{3}/g,"");
function pICS(event){
 const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//SILENOS//Productividad y tiempo//ES","CALSCALE:GREGORIAN","BEGIN:VEVENT",
  "UID:"+(globalThis.crypto?.randomUUID?.()||Date.now()+"-"+Math.random().toString(16).slice(2))+"@silenos.es","DTSTAMP:"+pIcsTime(Date.now()),
  "DTSTART:"+pIcsTime(event.start),"DTEND:"+pIcsTime(event.end),"SUMMARY:"+pICSesc(event.title)];
 if(event.location)lines.push("LOCATION:"+pICSesc(event.location));
 if(event.description)lines.push("DESCRIPTION:"+pICSesc(event.description));
 if(event.rule)lines.push("RRULE:"+event.rule);
 if(event.rdates?.length)lines.push("RDATE;VALUE=PERIOD:"+event.rdates.join(","));
 lines.push("END:VEVENT","END:VCALENDAR");
 const encoder=new TextEncoder();
 return lines.map(line=>{
  let row="",total=0;for(const c of line){const n=encoder.encode(c).length;if(total+n>75){row+="\r\n ";total=1;}row+=c;total+=n;}return row;
 }).join("\r\n")+"\r\n";
}
const pPrint=pAct("Imprimir o guardar como PDF",()=>window.print());
function pOverlap(intervals){
 const sorted=intervals.slice().sort((a,b)=>a[0]-b[0]),out=[];let total=0,end=-Infinity;
 for(const [a,b] of sorted){
  if(a<end)out.push([a,Math.min(end,b)]);
  total+=Math.max(0,b-Math.max(a,end));end=Math.max(end,b);
 }
 return {total,out};
}
function pID(){return globalThis.crypto?.randomUUID?.()||Date.now()+"-"+Math.random().toString(36).slice(2);}
function pText(value,name,max=1000){const s=String(value??"").trim();if(!s||s.length>max)throw Error("Escribe "+name+" (máximo "+max+" caracteres).");return s;}
function pLimit(list,max=1000){if(list.length>max)throw Error("Límite de "+max+" registros.");return list;}
function pAdd(ctx,row){
 const list=ctx.state.items??[];
 pLimit([...list,row]);ctx.state.items=[...list,row];ctx.changed();
}
function pUpdate(ctx,id,fn){ctx.state.items=ctx.state.items.map(x=>x.id===id?fn(x):x);ctx.changed();}
function pRemove(ctx,id){ctx.state.items=ctx.state.items.filter(x=>x.id!==id);ctx.changed();}
function pItem(title,details=[],actions=[],extra={}){return {title,details,actions,...extra};}
function pLane(label,a,b,critical=false){return {label,a,b,critical};}
