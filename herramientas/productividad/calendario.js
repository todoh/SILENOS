"use strict";

const pDatePair=()=>[pd("start","Fecha inicial",P_TODAY),pd("end","Fecha final",P_TOMORROW)];
PT["dias-entre-fechas"]={fields:[...pDatePair(),pc("first","Incluir el día inicial"),pc("last","Incluir el día final",true)],run(v){
 const [a,b]=pDays(v.start,v.end),d=(b-a)/DAY,n=d?d-1+Number(v.first)+Number(v.last):Number(v.first||v.last);
 return pRes(n+" "+(n===1?"día":"días"),["Diferencia entre fechas: "+d+" días naturales.","Recuento: "+Math.floor(n/7)+" semanas y "+n%7+" días.","Una misma fecha se cuenta como máximo una vez."]);
}};
const pWorkday=k=>"día"+k;
PT["dias-laborables"]={fields:[ps("mode","Operación",["Sumar o restar días hábiles","Contar entre dos fechas"]),...pDatePair(),pt("offset","Días a sumar o restar","5"),...P_WEEK.map((d,i)=>pc(pWorkday(i),d,i<5)),pa("holidays","Festivos AAAA-MM-DD, uno por línea"),pc("inclusive","Incluir ambos extremos al contar",true)],run(v){
 const valid=P_WEEK.map((_,i)=>Boolean(v[pWorkday(i)]));if(!valid.some(Boolean))throw Error("Marca al menos un día laborable.");
 const excluded=new Set(pRows(v.holidays).map(pDay)),weekday=t=>(new Date(t).getUTCDay()+6)%7,works=t=>valid[weekday(t)]&&!excluded.has(t),rows=[["Fecha","Día","Estado"]];
 let total=0,dest;
 if(v.mode.startsWith("Contar")){
  const [a,b]=pDays(v.start,v.end),lo=a+(v.inclusive?0:DAY),hi=b-(v.inclusive?0:DAY);
  for(let t=lo;t<=hi;t+=DAY){if(works(t))total++;if(rows.length<=365)rows.push([pISO(t),P_WEEK[weekday(t)],works(t)?"Hábil":excluded.has(t)?"Festivo":"Descanso"]);}
 }else{
  const offset=pInt(v.offset,-20000,20000,"Días"),step=offset<0?-1:1;
  dest=pDay(v.start);
  while(total<Math.abs(offset)){dest+=DAY*step;if(dest<pUTC(1900,1,1)||dest>pUTC(2199,12,31))throw Error("El resultado queda fuera del intervalo admitido.");if(works(dest)){total++;if(rows.length<=365)rows.push([pISO(dest),P_WEEK[weekday(dest)],"Hábil"]);}}
 }
 return pRes(dest===undefined?total+" días hábiles":pISO(dest),["Días hábiles computados: "+total+". Los desplazamientos excluyen la fecha de partida.","Se aplican los días de la semana y festivos introducidos."],{table:rows});
}};
PT["husos-horarios"]={fields:[pd("date","Fecha de origen",P_TODAY),ph("clock","Hora de origen","16:00"),pt("zone","Zona de origen","Europe/Madrid"),
 pFold(),pa("targets","Zonas de destino, una por línea","America/New_York\nAsia/Tokyo\nUTC")],run(v){
 const x=pEpoch(v.date,v.clock,v.zone,v.fold),targets=pLimit(pRows(v.targets),40);if(!targets.length)throw Error("Introduce una zona de destino.");
 const table=[["Zona","Fecha","Hora","Diferencia de día"],...targets.map(zone=>{const s=pLocal(x.time,zone),d=(pDay(s.date)-pDay(v.date))/DAY;return [zone,s.date,s.clock,d===0?"Mismo día":(d>0?"+":"")+d+" día"];})];
 return pRes(v.date+" · "+v.clock+" en "+v.zone,[new Date(x.time).toISOString(),x.ambiguous?"Hora repetida: se usó "+v.fold.toLowerCase()+".":"La conversión usa el cambio de hora de la fecha elegida."],{table,files:[pCSV("horas.csv",table)]});
}};
PT["horarios-reuniones"]={help:"Una persona por línea: nombre; zona IANA; inicio; fin. Las franjas pueden cruzar medianoche. La fecha y los días de búsqueda se interpretan en la zona de referencia.",fields:[pd("date","Fecha inicial",P_TODAY),pt("zone","Zona de referencia","Europe/Madrid"),pt("days","Días a buscar","2"),pt("length","Duración de la reunión (min)","30"),
 pa("people","Participantes","Madrid; Europe/Madrid; 09:00; 18:00\nNueva York; America/New_York; 09:00; 17:00")],run(v){
 const length=pInt(v.length,1,720,"Duración"),days=pInt(v.days,1,31,"Días"),base=pDay(v.date),start=pEpoch(v.date,"00:00",v.zone).time,end=pEpoch(pISO(base+days*DAY),"00:00",v.zone).time;
 const p=pLimit(pRows(v.people),20).map(line=>{const [name,zone,a,b]=pParts(line,4);pZFmt(zone);return {name:pText(name,"el nombre"),zone,a:pClock(a),b:pClock(b)};});
 if(!p.length)throw Error("Añade al menos un participante.");
 function fits(t,x){
  const first=pLocal(t,x.zone),last=pLocal(t+(length-1)*MIN,x.zone),m=pClock(first.clock),n=pClock(last.clock);
  const available=m=>x.b>x.a?m>=x.a&&m<x.b:x.b!==x.a&&(m>=x.a||m<x.b);
  if(!available(m)||!available(n))return false;
  const elapsed=(pDay(last.date)-pDay(first.date))/MIN+n-m;
  if(elapsed===length-1){
   const end=x.b>x.a?x.b:x.b+(m>=x.a?1440:0);
   return m+length<=end;
  }
  for(let i=1;i<length-1;i++)if(!available(pClock(pLocal(t+i*MIN,x.zone).clock)))return false;
  return true;
 }
 const table=[["Fecha y hora de referencia",...p.map(x=>x.name)]];
 let found=0;
 for(let t=start;t+length*MIN<=end;t+=15*MIN){
  if(table.length>100)break;
  if(p.every(x=>fits(t,x))){
   const format=zone=>{const z=pLocal(t,zone),b=pLocal(t+length*MIN,zone);return z.date+" "+z.clock+" → "+(b.date===z.date?"":b.date+" ")+b.clock;};
   table.push([format(v.zone),...p.map(x=>format(x.zone))]);found++;
  }
 }
 return pRes(found+(found===100?" primeras franjas":" franjas en común"),["Se prueban comienzos cada 15 minutos. La duración es de "+length+" minutos reales.","La disponibilidad se repite a diario en la hora local de cada participante."],{table,files:found?[pCSV("horarios-de-reunion.csv",table)]:[]});
}};
PT["calendario-mensual"]={persist:true,store:[],fields:[pm("month","Mes",P_TODAY.slice(0,7)),ps("start","Primer día de la semana",["Lunes","Domingo"]),ps("orientation","Orientación de impresión",["Horizontal","Vertical"]),
 pa("notes","Notas por día: número; texto","1; Revisar el plan del mes")],run(v){
 const first=pDay(v.month+"-01"),[y,m]=v.month.split("-").map(Number),end=pUTC(y,m+1,1),count=(end-first)/DAY,note=new Map();
 for(const r of pRows(v.notes)){const [k,text]=pParts(r,2),n=pInt(k,1,count,"Día del mes");note.set(n,(note.has(n)?note.get(n)+"\n":"")+text);}
 const off=(new Date(first).getUTCDay()+(v.start==="Lunes"?6:0))%7,cells=Array(off).fill("");
 for(let i=1;i<=count;i++)cells.push(String(i)+(note.has(i)?"\n"+note.get(i):""));
 while(cells.length%7)cells.push("");
 const days=v.start==="Lunes"?P_WEEK:[P_WEEK[6],...P_WEEK.slice(0,6)];
 return pRes(new Intl.DateTimeFormat("es",{year:"numeric",month:"long",timeZone:"UTC"}).format(first),["Para generar el PDF, selecciona Guardar como PDF en el diálogo de impresión."],{calendar:{days,cells},orientation:v.orientation,print:true});
}};
PT["generador-ics"]={fields:[pt("title","Título","Reunión de equipo"),pd("date","Fecha inicial",P_TODAY),ph("from","Inicio","10:00"),pd("finish","Fecha final",P_TODAY),ph("to","Fin","10:30"),pZone(),pFold(),
 pt("location","Ubicación"),pa("description","Descripción"),ps("repeat","Repetición",["Una vez","Diaria","Semanal"]),pt("count","Número total de eventos si se repite","4")],run(v){
 const title=pText(v.title,"el título"),start=pEpoch(v.date,v.from,v.zone,v.fold),end=pEpoch(v.finish,v.to,v.zone,v.fold);
 if(end.time<=start.time)throw Error("El final debe ser posterior al inicio.");
 const count=v.repeat==="Una vez"?1:pInt(v.count,1,60,"Eventos"),step=v.repeat==="Semanal"?7:1,rdates=[];
 for(let i=1;i<count;i++){
  const a=pEpoch(pISO(pDay(v.date)+i*step*DAY),v.from,v.zone,v.fold).time;
  const b=pEpoch(pISO(pDay(v.finish)+i*step*DAY),v.to,v.zone,v.fold).time;
  if(b<=a)throw Error("Una de las repeticiones tiene una duración inválida.");
  rdates.push(pIcsTime(a)+"/"+pIcsTime(b));
 }
 const content=pICS({start:start.time,end:end.time,title,location:v.location,description:v.description,rdates});
 return pRes(title,["Zona: "+v.zone+" · duración: "+pDuration((end.time-start.time)/MIN)+".",count===1?"Un evento.":count+" ocurrencias con hora local conservada.",start.ambiguous||end.ambiguous?"En una hora repetida se eligió "+v.fold.toLowerCase()+".":"Descarga e importa el archivo en tu calendario."],{files:[pOut("evento.ics",content,"text/calendar")]});
}};
function pShift(a,b,pause){
 const from=pClock(a),to=pClock(b),end=to<from?to+1440:to,total=end-from,breaks=pInt(pause,0,total,"Pausa");
 return {from,to,end,total,breaks,net:total-breaks};
}
PT["sumar-jornadas"]={help:"Escribe una jornada por línea como fecha; entrada; salida; pausa en minutos. Si la salida es anterior a la entrada, se interpreta como el día siguiente.",fields:[pa("rows","Jornadas",P_TODAY+"; 09:00; 17:00; 30\n"+P_TOMORROW+"; 22:00; 06:00; 20"),pt("target","Objetivo por jornada (min)","480")],run(v){
 const target=pInt(v.target,0,1440,"Objetivo"),input=pLimit(pRows(v.rows));if(!input.length)throw Error("Introduce una jornada.");
 const table=[["Fecha","Entrada","Salida","Pausa (min)","Neto (min)","Diferencia (min)"]];let total=0;
 for(const r of input){const [date,a,b,p]=pParts(r,4),t=pShift(a,b,p);pDay(date);total+=t.net;table.push([date,a,b+(t.end>=1440?" (+1 día)":""),t.breaks,t.net,t.net-target]);}
 return pRes("Total: "+pDuration(total),["Diferencia frente al objetivo: "+pDuration(total-target*input.length)+".","Cálculo por hora de reloj. Para turnos durante un cambio de hora usa Duración de turnos."],{table,files:[pCSV("jornadas.csv",table)]});
}};
PT["duracion-turnos"]={fields:[pd("date","Fecha de entrada",P_TODAY),ph("from","Entrada","22:00"),pd("end","Fecha de salida (opcional)",""),ph("to","Salida","06:00"),pt("pause","Pausa total (min)","30"),pZone(),pFold()],run(v){
 const day=pDay(v.date),endDate=v.end||pISO(day+Number(pClock(v.to)<pClock(v.from))*DAY),a=pEpoch(v.date,v.from,v.zone,v.fold),b=pEpoch(endDate,v.to,v.zone,v.fold),mins=(b.time-a.time)/MIN;
 if(mins<0||mins>31*1440)throw Error("Selecciona un turno válido de hasta 31 días.");
 const rest=pInt(v.pause,0,Math.floor(mins),"Pausa"),table=[["Fecha","Tiempo bruto (min)"]];let cursor=a.time;
 for(let t=day;t<=pDay(endDate)&&cursor<b.time;t+=DAY){
  const next=pEpoch(pISO(t+DAY),"00:00",v.zone,v.fold).time,until=Math.min(next,b.time);
  if(until>cursor)table.push([pISO(t),(until-cursor)/MIN]);cursor=until;
 }
 return pRes(pDuration(mins-rest)+" de trabajo",["Bruto: "+pDuration(mins)+" · pausa: "+pDuration(rest)+".","La tabla reparte el tiempo bruto por día. La pausa se descuenta del total.",a.ambiguous||b.ambiguous?"Se eligió "+v.fold.toLowerCase()+" para la hora repetida.":"La duración se calcula entre instantes reales en "+v.zone+"."],{table,files:[pCSV("turno.csv",table)]});
}};
PT["turnos-rotativos"]={fields:[pd("date","Inicio del cuadrante",P_TODAY),pt("days","Días","28"),pa("pattern","Secuencia: un turno por línea","Mañana\nTarde\nNoche\nDescanso"),
 pa("teams","Equipo; desplazamiento opcional","Equipo A; 0\nEquipo B; 1\nEquipo C; 2\nEquipo D; 3")],run(v){
 const date=pDay(v.date),n=pInt(v.days,1,366,"Días"),pattern=pLimit(pRows(v.pattern),60),teams=pLimit(pRows(v.teams),40).map((s,i)=>{const a=s.split(";").map(x=>x.trim());if(a.length>2)throw Error("Equipo; desplazamiento.");return [pText(a[0],"el equipo",80),a[1]?pInt(a[1],-10000,10000,"Desplazamiento"):i];});
 if(!pattern.length||!teams.length)throw Error("Introduce al menos un turno y un equipo.");
 const table=[["Fecha",...teams.map(x=>x[0])]];
 for(let i=0;i<n;i++)table.push([pISO(date+i*DAY),...teams.map(([,j])=>pattern[((i+j)%pattern.length+pattern.length)%pattern.length])]);
 return pRes(n+" días · "+teams.length+" equipos",["Cada equipo empieza en su desplazamiento dentro de la misma secuencia."],{table,files:[pCSV("turnos-rotativos.csv",table)],print:true});
}};
PT["planificar-descansos"]={fields:[ph("from","Inicio","09:00"),ph("to","Fin","17:00"),pt("frequency","Minutos de trabajo entre pausas","60"),pt("short","Pausa corta (min)","5"),ph("longAt","Inicio opcional de la pausa larga","13:00"),pt("long","Duración de la pausa larga (min)","30")],run(v){
 const t=pShift(v.from,v.to,"0"),f=pInt(v.frequency,1,1440,"Frecuencia"),short=pInt(v.short,1,120,"Pausa"),long=pInt(v.long,0,180,"Pausa larga");
 let fixed=null;if(long&&v.longAt){let at=pClock(v.longAt);if(at<t.from&&t.end>=1440)at+=1440;if(at<t.from||at+long>t.end)throw Error("La pausa larga debe quedar dentro de la jornada.");fixed=[at,at+long];}
 const breaks=[];let cursor=t.from;
 while(cursor<t.end){
  const at=cursor+f;
  if(fixed&&at+short>fixed[0]){breaks.push([...fixed,"Larga"]);cursor=fixed[1];fixed=null;continue;}
  if(at+short>=t.end)break;breaks.push([at,at+short,"Corta"]);cursor=at+short;
 }
 const hour=n=>pHH(n)+(n>=1440?" (+1 día)":""),sum=breaks.reduce((n,[a,b])=>n+b-a,0),table=[["Tipo","Inicio","Fin","Minutos"],...breaks.map(([a,b,k])=>[k,hour(a),hour(b),b-a])];
 return pRes(breaks.length+" pausas · "+pDuration(sum),["Trabajo restante: "+pDuration(t.total-sum)+". La pausa larga reinicia el intervalo de trabajo."],{table,files:[pCSV("horario-descansos.csv",table)],print:true});
}};
PT["dependencias-tareas"]={help:"Una tarea por línea: ID; título; duración en días; IDs predecesores separados por coma. Usa IDs únicos. Se calcula un calendario continuo sin restricciones de recursos.",fields:[pa("tasks","Tareas","A; Preparación; 2;\nB; Diseño; 5; A\nC; Documentación; 3; A\nD; Entrega; 1; B,C")],run(v){
 const input=pLimit(pRows(v.tasks),200),tasks=new Map();if(!input.length)throw Error("Introduce al menos una tarea.");
 for(const line of input){const [id,label,d,deps]=pParts(line,4);if(!/^[A-Za-z0-9_-]{1,24}$/.test(id)||tasks.has(id))throw Error("ID inválido o repetido: "+id+".");tasks.set(id,{id,label:pText(label,"el nombre de tarea",150),d:pInt(d,0,3650,"Duración"),deps:[...new Set(deps.split(",").map(x=>x.trim()).filter(Boolean))],next:[],start:0});}
 for(const t of tasks.values())for(const id of t.deps){const a=tasks.get(id);if(!a)throw Error("La tarea "+t.id+" depende de un ID inexistente: "+id+".");a.next.push(t);}
 const waiting=new Map([...tasks.values()].map(t=>[t.id,t.deps.length])),queue=[...tasks.values()].filter(x=>!x.deps.length),sorted=[];
 for(let i=0;i<queue.length;i++){const t=queue[i];sorted.push(t);for(const n of t.next){n.start=Math.max(n.start,t.start+t.d);const k=waiting.get(n.id)-1;waiting.set(n.id,k);if(!k)queue.push(n);}}
 if(sorted.length!==tasks.size)throw Error("Hay un ciclo de dependencias entre: "+[...waiting].filter(([,n])=>n>0).map(([id])=>id).join(", ")+". Revisa esos vínculos.");
 const total=Math.max(...sorted.map(t=>t.start+t.d));
 for(const t of sorted.slice().reverse()){t.latest=(t.next.length?Math.min(...t.next.map(n=>n.latest)):total)-t.d;t.slack=t.latest-t.start;}
 const critical=sorted.filter(t=>!t.slack),chain=[];let t=critical.find(x=>x.start===0);
 while(t){chain.push(t.id);t=t.next.find(n=>!n.slack&&n.start===t.start+t.d);}
 const table=[["ID","Tarea","Predecesoras","Inicio temprano","Fin temprano","Inicio tardío","Holgura","Crítica"],...sorted.map(t=>[t.id,t.label,t.deps.join(","),t.start,t.start+t.d,t.latest,t.slack,t.slack===0?"Sí":"No"])];
 return pRes(total+" días de duración",["Orden calculado: "+sorted.map(t=>t.id).join(" → ")+".","Un camino crítico: "+chain.join(" → ")+". Hay "+critical.length+" tareas con holgura cero, incluidas las de otros caminos críticos."],{table,lanes:sorted.map(t=>pLane(t.id+" · "+t.label+" · "+t.start+"–"+(t.start+t.d),t.start,t.start+t.d,t.slack===0)),laneStart:0,laneEnd:total,files:[pCSV("camino-critico.csv",table)],print:true});
}};
