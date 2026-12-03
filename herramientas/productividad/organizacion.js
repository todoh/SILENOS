"use strict";

const pTitle=(value="Revisar el proyecto")=>pt("title","Título",value);
const pDateField=()=>pd("date","Fecha",P_TODAY);
const pNotes=()=>pa("notes","Notas");
const pTitleOf=v=>pText(v.title,"un título",180);
const pNoteOf=v=>String(v.notes||"").slice(0,2000);
const pWeekStart=date=>{const d=pDay(date);return d-(new Date(d).getUTCDay()+6)%7*DAY;};
const pWeekDate=(date,i)=>pISO(pWeekStart(date)+i*DAY);
function pLoadFields(ctx,row,keys){
 for(const k of keys)if(k in row)ctx.set(k,row[k]);
}
function pValidateItems(o){
 if(o.items!==undefined&&(!Array.isArray(o.items)||o.items.length>1000||new Set(o.items.map(x=>x?.id)).size!==o.items.length||
  o.items.some(x=>!x||typeof x.id!=="string"||!x.id||x.id.length>120||Object.values(x).some(v=>typeof v==="string"&&v.length>10000))))throw Error("La copia contiene registros no válidos.");
 if(o.edit!==undefined&&o.edit!==null&&typeof o.edit!=="string")throw Error("La copia tiene una selección no válida.");
}
function pRecords(spec){
 const keys=spec.keys||spec.fields.map(f=>f.key);
 return {
  fields:spec.fields,help:spec.help,persist:true,store:["items","edit",...(spec.store||[])],
  validate(o){pValidateItems(o);for(const r of o.items||[])spec.validate?.(r);spec.validateState?.(o);},
  primary:pAct(spec.saveLabel||"Guardar registro",ctx=>{
   const existing=ctx.state.items?.find(x=>x.id===ctx.state.edit),next=spec.make(ctx.values,existing||{},ctx),id=existing?.id||pID();
   ctx.state.edit=null;
   if(existing)pUpdate(ctx,id,()=>({...existing,...next,id}));else pAdd(ctx,{...next,id});
  }),
  example(ctx){if(!ctx.state.items?.length){ctx.state.items=(spec.sample?.()||[]).map(x=>({...x,id:pID()}));ctx.state.edit=null;}},
  run(v,s){
   const items=s.items||[];
   const commands=(x,actions=[])=>[...actions,pAct("Editar",ctx=>{
    ctx.state.edit=x.id;pLoadFields(ctx,x,keys);ctx.changed();document.querySelector(".pt-controls")?.scrollIntoView({block:"start"});
   }),pAct("Eliminar",ctx=>{if(ctx.state.edit===x.id)ctx.state.edit=null;pRemove(ctx,x.id);})];
   const r=spec.run(v,s,items,commands);
   if(s.edit){
    r.steps=[...(r.steps||[]),"Estás editando un registro. Pulsa Guardar para aplicar los cambios."];
    r.actions=[...(r.actions||[]),pAct("Cancelar edición",ctx=>{ctx.state.edit=null;ctx.changed();})];
   }
   return r;
  }
 };
}
const pCheckText=(row,keys)=>{if(keys.some(k=>typeof row[k]!=="string"))throw Error("Faltan campos de texto en la copia.");};
const pCard=(x,controls,details=[],actions=[],extra={})=>pItem(x.title,details,controls(x,actions),extra);
PT["planificador-semanal"]=pRecords({
 fields:[pd("week","Fecha de la semana visible",P_TODAY),pTitle("Reunión de equipo"),ps("day","Día de la tarea",P_WEEK),ph("clock","Hora opcional","09:00"),pNotes()],
 keys:["title","clock","notes"],saveLabel:"Guardar tarea semanal",
 make(v,old){return {title:pTitleOf(v),date:pWeekDate(v.week,P_WEEK.indexOf(v.day)),clock:v.clock?(pClock(v.clock),v.clock):"",notes:pNoteOf(v)};},
 validate(x){pCheckText(x,["title","date","clock","notes"]);pDay(x.date);if(x.clock)pClock(x.clock);},
 sample:()=>[{title:"Reunión de equipo",date:pWeekDate(P_TODAY,0),clock:"09:00",notes:"Revisar objetivos"},{title:"Enviar borrador",date:pWeekDate(P_TODAY,2),clock:"15:00",notes:""}],
 run(v,s,data,controls){
  const first=pWeekStart(v.week),last=first+6*DAY,list=data.filter(x=>pDay(x.date)>=first&&pDay(x.date)<=last).sort((a,b)=>a.date.localeCompare(b.date)||a.clock.localeCompare(b.clock));
  const table=[["Día","Hora","Actividad","Notas"],...list.map(x=>[x.date,x.clock,x.title,x.notes])];
  const groups=P_WEEK.map((d,i)=>{const date=pISO(first+i*DAY);return {name:d+" "+date,items:list.filter(x=>x.date===date).map(x=>pItem(x.title,[x.clock,x.notes],controls(x).map(a=>a.name!=="Editar"?a:pAct("Editar",ctx=>{ctx.set("week",x.date);ctx.set("day",P_WEEK[i]);a.run(ctx);})) ))};});
  const move=d=>pAct(d>0?"Semana siguiente":"Semana anterior",ctx=>{ctx.set("week",pISO(first+d*7*DAY));ctx.changed();});
  const duplicate=pAct("Duplicar en la semana siguiente",ctx=>{
   if(!list.length)throw Error("La semana está vacía.");
   const copies=list.map(x=>({...x,id:pID(),date:pISO(pDay(x.date)+7*DAY)}));
   ctx.state.items=pLimit([...data,...copies]);ctx.set("week",pISO(first+7*DAY));ctx.changed();
  });
  return pRes(pISO(first)+" a "+pISO(last),[list.length+" tareas o citas en la semana visible."],{groups,table,actions:[move(-1),move(1),duplicate],print:true,files:list.length?[pCSV("plan-semanal.csv",table)]:[]});
 }
});
PT["bloques-tiempo"]=pRecords({
 fields:[pDateField(),pTitle("Trabajo concentrado"),ph("from","Inicio del bloque","09:00"),ph("to","Fin del bloque","10:30"),pNotes(),
 ph("dayStart","Inicio de la ventana disponible","08:00"),ph("dayEnd","Fin de la ventana disponible","18:00")],keys:["date","title","from","to","notes"],saveLabel:"Guardar bloque",
 make(v){if(pClock(v.to)<=pClock(v.from))throw Error("El fin debe quedar después del inicio en el mismo día.");pDay(v.date);return {date:v.date,title:pTitleOf(v),from:v.from,to:v.to,notes:pNoteOf(v)};},
 validate(x){pCheckText(x,["date","title","from","to","notes"]);pDay(x.date);if(pClock(x.to)<=pClock(x.from))throw Error("Bloque inválido.");},
 sample:()=>[{date:P_TODAY,title:"Trabajo concentrado",from:"09:00",to:"10:30",notes:""},{date:P_TODAY,title:"Reunión",from:"10:00",to:"11:00",notes:""}],
 run(v,s,data,controls){
  pDay(v.date);const a=pClock(v.dayStart),b=pClock(v.dayEnd);
  if(a>=b)throw Error("El fin de la ventana debe quedar después de su inicio.");
  const list=data.filter(x=>x.date===v.date).sort((a,b)=>a.from.localeCompare(b.from)),intervals=list.map(x=>[pClock(x.from),pClock(x.to)]),
  clipped=intervals.map(([l,r])=>[Math.max(a,l),Math.min(b,r)]).filter(([l,r])=>l<r),o=pOverlap(intervals),busy=pOverlap(clipped).total;
  const lanes=list.map((x,i)=>pLane(x.from+"–"+x.to+" · "+x.title,...intervals[i],o.out.some(([a,b])=>Math.max(a,intervals[i][0])<Math.min(b,intervals[i][1]))));
  const table=[["Inicio","Fin","Bloque"],...list.map(x=>[x.from,x.to,x.title])];
  return pRes(pDuration(busy)+" reservadas · "+pDuration(b-a-busy)+" libres",[v.date+" · "+o.out.length+" solapamientos detectados. El tiempo compartido se cuenta una vez."],{
   groups:[{name:"Bloques del día",items:list.map(x=>pCard(x,controls,[x.from+"–"+x.to,x.notes]))}],lanes,table,print:true,files:list.length?[pCSV("bloques.csv",table)]:[]
  });
 }
});
const pPriority=["Alta","Media","Baja"];
PT["lista-tareas"]=pRecords({
 fields:[pTitle(),pd("date","Fecha límite (opcional)",P_TOMORROW),ps("priority","Prioridad",pPriority,"Media"),pNotes(),ps("filter","Mostrar",["Todas","Pendientes","Vencidas","Completadas"])],keys:["title","date","priority","notes"],saveLabel:"Guardar tarea",
 make(v,old){if(v.date)pDay(v.date);return {title:pTitleOf(v),date:v.date,priority:v.priority,notes:pNoteOf(v),done:old.done||false};},
 validate(x){pCheckText(x,["title","date","priority","notes"]);if(x.date)pDay(x.date);if(!pPriority.includes(x.priority)||typeof x.done!=="boolean")throw Error("Tarea inválida.");},
 sample:()=>[{title:"Preparar informe",date:P_TOMORROW,priority:"Alta",notes:"Revisar cifras",done:false},{title:"Enviar confirmación",date:P_TODAY,priority:"Baja",notes:"",done:true}],
 run(v,s,data,controls){
  const today=pToday(),list=data.filter(x=>v.filter==="Todas"||v.filter==="Pendientes"&&!x.done||v.filter==="Vencidas"&&!x.done&&x.date&&x.date<today||v.filter==="Completadas"&&x.done).sort((a,b)=>pPriority.indexOf(a.priority)-pPriority.indexOf(b.priority)||(a.date||"9999").localeCompare(b.date||"9999"));
  const table=[["Tarea","Fecha","Prioridad","Estado","Notas"],...list.map(x=>[x.title,x.date,x.priority,x.done?"Completada":"Pendiente",x.notes])];
  return pRes(list.length+" tareas",[data.filter(x=>x.done).length+" completadas de "+data.length+" registradas."],{
   groups:[{name:v.filter,items:list.map(x=>pCard(x,controls,[x.priority+" · "+(x.done?"Completada":x.date||"Sin fecha"),x.notes],[pAct(x.done?"Reabrir":"Completar",ctx=>pUpdate(ctx,x.id,r=>({...r,done:!r.done})))]))}],
   files:list.length?[pCSV("tareas.csv",table)]:[]
  });
 }
});
function pColumns(s){const c=[...new Set(pRows(s))];if(!c.length||c.length>12||c.some(n=>n.length>80))throw Error("Define entre 1 y 12 columnas, con nombres de hasta 80 caracteres.");return c;}
PT["kanban-personal"]=pRecords({
 fields:[pa("columns","Columnas, una por línea","Pendiente\nEn curso\nHecho"),pTitle("Preparar la entrega"),pt("column","Columna de destino","Pendiente"),pNotes()],keys:["title","column","notes"],saveLabel:"Guardar tarjeta",
 make(v){const c=pColumns(v.columns);if(!c.includes(v.column.trim()))throw Error("Escribe el nombre exacto de una columna del tablero.");return {title:pTitleOf(v),column:v.column.trim(),notes:pNoteOf(v)};},
 validate(x){pCheckText(x,["title","column","notes"]);},
 sample:()=>[{title:"Preparar la entrega",column:"Pendiente",notes:"Revisar los archivos"},{title:"Diseño",column:"En curso",notes:""}],
 run(v,s,data,controls){
  const cols=pColumns(v.columns),extra=data.some(x=>!cols.includes(x.column))?["Sin columna asignada"]:[];
  const move=(id,c,ctx)=>{if(!data.some(x=>x.id===id)||!cols.includes(c))return;pUpdate(ctx,id,x=>({...x,column:c}));};
  const groups=[...cols,...extra].map((c,i)=>({name:c,accept:i<cols.length?(id,ctx)=>move(id,c,ctx):null,items:data.filter(x=>i<cols.length?x.column===c:!cols.includes(x.column)).map(x=>{
   const neighbors=i<cols.length?[[i-1,"Mover a "],[i+1,"Mover a "]]:[[0,"Mover a "]];
   const actions=neighbors.filter(([j])=>j>=0&&j<cols.length).map(([j,k])=>pAct(k+cols[j],ctx=>move(x.id,cols[j],ctx)));
   return pCard(x,controls,[x.notes],actions,{dragId:x.id});
  })}));
  return pRes(data.length+" tarjetas",["Puedes arrastrar tarjetas o moverlas con los botones. Para cambiar una columna sin mover sus tarjetas existentes, renombra también la columna de cada tarjeta."],{
   groups,files:data.length?[pCSV("tablero.csv",[["Columna","Tarjeta","Notas"],...data.map(x=>[x.column,x.title,x.notes])])]:[]
  });
 }
});
const pQuadrants=["Urgente e importante","Importante, no urgente","Urgente, no importante","No urgente ni importante"];
PT["matriz-eisenhower"]=pRecords({
 fields:[pTitle(),ps("quadrant","Cuadrante",pQuadrants),pt("next","Siguiente acción o persona delegada","Resolver hoy"),pd("review","Fecha de revisión (opcional)",""),pNotes()],
 saveLabel:"Guardar tarea en la matriz",
 make(v,old){if(v.review)pDay(v.review);return {title:pTitleOf(v),quadrant:v.quadrant,next:v.next.trim(),review:v.review,notes:pNoteOf(v),done:old.done||false};},
 validate(x){pCheckText(x,["title","quadrant","next","review","notes"]);if(!pQuadrants.includes(x.quadrant)||typeof x.done!=="boolean")throw Error("Tarea de matriz inválida.");if(x.review)pDay(x.review);},
 sample:()=>[{title:"Enviar documentación",quadrant:pQuadrants[0],next:"Enviar hoy",review:P_TODAY,notes:"",done:false},{title:"Confirmar asistentes",quadrant:pQuadrants[2],next:"Delegar al equipo",review:P_TOMORROW,notes:"",done:false}],
 run(v,s,data,controls){
  const groups=pQuadrants.map((q,i)=>({name:q+" · "+["Hacer","Programar","Delegar","Descartar o revisar"][i],items:data.filter(x=>x.quadrant===q).map(x=>pCard(x,controls,[x.done?"Resuelta":x.next,x.review?"Revisión: "+x.review:"",x.notes],[pAct(x.done?"Reabrir":"Marcar resuelta",ctx=>pUpdate(ctx,x.id,r=>({...r,done:!r.done})))]))}));
  const table=[["Cuadrante","Tarea","Acción","Revisión","Resuelta"],...data.map(x=>[x.quadrant,x.title,x.next,x.review,x.done?"Sí":"No"])];
  return pRes(data.length+" tareas clasificadas",[data.filter(x=>x.done).length+" resueltas."],{groups,files:data.length?[pCSV("matriz-eisenhower.csv",table)]:[],print:true});
 }
});
function pChecklistItems(text){const list=pLimit(pRows(text),120);if(!list.length||list.some(s=>s.length>240))throw Error("Añade de 1 a 120 pasos, de hasta 240 caracteres.");return list;}
function pChecklistStart(ctx,t){
 const all=ctx.state.runs||[];
 if(all.length>=300)throw Error("Has alcanzado el límite de ejecuciones.");
 const x={id:pID(),title:t.title,date:pToday(),steps:t.steps.slice(),marked:[],note:""};
 ctx.state.runs=[...all,x];ctx.state.active=x.id;ctx.changed();
}
PT.checklists={
 fields:[pTitle("Revisión antes de publicar"),pa("steps","Pasos, uno por línea","Revisar enlaces\nProbar en móvil\nComprobar el resultado"),pa("note","Observaciones de la ejecución")],
 persist:true,store:["items","runs","active","edit"],
 validate(o){
  pValidateItems(o);
  const steps=x=>Array.isArray(x.steps)&&x.steps.length>=1&&x.steps.length<=120&&x.steps.every(s=>typeof s==="string"&&s.length<=240);
  if((o.items||[]).some(x=>typeof x.title!=="string"||!steps(x))||o.runs!==undefined&&(!Array.isArray(o.runs)||o.runs.length>300||
    o.runs.some(x=>typeof x?.id!=="string"||typeof x.title!=="string"||typeof x.date!=="string"||typeof x.note!=="string"||!steps(x)||!Array.isArray(x.marked)||x.marked.some(i=>!Number.isInteger(i)||i<0||i>=x.steps.length))))throw Error("La copia tiene listas inválidas.");
 },
 primary:pAct("Guardar plantilla",ctx=>{
  const r={title:pTitleOf(ctx.values),steps:pChecklistItems(ctx.values.steps)},id=ctx.state.edit;
  ctx.state.edit=null;
  if(id&&ctx.state.items?.some(x=>x.id===id))pUpdate(ctx,id,x=>({...x,...r}));else pAdd(ctx,{...r,id:pID()});
 }),
 example(ctx){if(!ctx.state.items?.length)ctx.state.items=[{id:pID(),title:ctx.values.title,steps:pChecklistItems(ctx.values.steps)}];},
 run(v,s){
  const templates=s.items||[],runs=s.runs||[],active=runs.find(x=>x.id===s.active);
  const change=(ctx,fn)=>{ctx.state.runs=(ctx.state.runs||[]).map(x=>x.id===active.id?fn(x):x);ctx.changed();};
  const groups=[{name:"Plantillas",items:templates.map(x=>pItem(x.title,[x.steps.length+" pasos"],[pAct("Iniciar ejecución",ctx=>pChecklistStart(ctx,x)),pAct("Editar plantilla",ctx=>{ctx.state.edit=x.id;ctx.set("title",x.title);ctx.set("steps",x.steps.join("\n"));ctx.changed();}),pAct("Quitar plantilla",ctx=>{if(ctx.state.edit===x.id)ctx.state.edit=null;pRemove(ctx,x.id);})]))},
   {name:"Ejecuciones",items:runs.slice().reverse().map(x=>pItem(x.title,[x.date+" · "+x.marked.length+"/"+x.steps.length],[pAct("Abrir",ctx=>{ctx.state.active=x.id;ctx.set("note",x.note);ctx.changed();}),pAct("Quitar",ctx=>{ctx.state.runs=runs.filter(t=>t.id!==x.id);if(ctx.state.active===x.id)ctx.state.active=null;ctx.changed();})]))}];
  if(active)groups.push({name:"Pasos en ejecución",items:active.steps.map((name,i)=>pItem(name,[active.marked.includes(i)?"Hecho":"Pendiente"],[pAct(active.marked.includes(i)?"Desmarcar":"Marcar",ctx=>change(ctx,x=>({...x,marked:x.marked.includes(i)?x.marked.filter(n=>n!==i):[...x.marked,i]})))]))});
  const actions=active?[pAct("Guardar observaciones",ctx=>change(ctx,x=>({...x,note:String(ctx.values.note).slice(0,2000)})))]:[];
  if(s.edit)actions.push(pAct("Cancelar edición de plantilla",ctx=>{ctx.state.edit=null;ctx.changed();}));
  const files=active?[pCSV("ejecucion-checklist.csv",[["Fecha","Lista","Paso","Hecho","Observaciones"],...active.steps.map((x,i)=>[active.date,active.title,x,active.marked.includes(i)?"Sí":"No",active.note])])]:[];
  return pRes(active?active.marked.length+"/"+active.steps.length+" pasos":"Listas reutilizables",[active?active.note||"Puedes registrar observaciones y exportar esta ejecución.":"Guarda una plantilla e inicia una ejecución independiente."],{groups,actions,files});
 }
};
function pHabitPeriod(t,mode){return mode==="Semanal"?pWeekStart(pISO(t)):t;}
PT["rastreador-habitos"]=pRecords({
 fields:[pTitle("Leer 20 minutos"),ps("frequency","Frecuencia",["Diaria","Semanal"]),pd("date","Día que quieres marcar",P_TODAY)],keys:["title","frequency"],saveLabel:"Guardar hábito",
 make(v,old){return {title:pTitleOf(v),frequency:v.frequency,days:old.days||[]};},
 validate(x){pCheckText(x,["title","frequency"]);if(!["Diaria","Semanal"].includes(x.frequency)||!Array.isArray(x.days)||x.days.length>3000)throw Error("Hábito inválido.");x.days.forEach(pDay);},
 sample:()=>[{title:"Leer 20 minutos",frequency:"Diaria",days:[0,1,2].map(n=>pISO(pDay(P_TODAY)-n*DAY))}],
 run(v,s,data,controls){
  const d=pDay(v.date),week=pWeekStart(v.date),today=pDay(pToday());
  const table=[["Hábito",...P_WEEK.map((w,i)=>w+" "+pISO(week+i*DAY).slice(8))]];
  const cards=data.map(x=>{
   const entries=new Set(x.days.map(pDay)),keys=new Set([...entries].map(t=>pHabitPeriod(t,x.frequency))),step=x.frequency==="Semanal"?7*DAY:DAY,target=pHabitPeriod(today,x.frequency);
   let recent=keys.has(target)?target:target-step,current=0,best=0,streak=0,prev;
   while(keys.has(recent)){current++;recent-=step;}
   for(const t of [...keys].sort((a,b)=>a-b)){streak=t-prev===step?streak+1:1;best=Math.max(best,streak);prev=t;}
   const marked=entries.has(d),thisWeek=[...entries].filter(t=>t>=week&&t<week+7*DAY).length;
   table.push([x.title,...P_WEEK.map((_,i)=>entries.has(week+i*DAY)?"✓":"—")]);
   return pCard(x,controls,[x.frequency+" · "+thisWeek+" días marcados esta semana","Racha actual: "+current+" · mejor: "+best],[pAct(marked?"Quitar marca del "+v.date:"Marcar "+v.date,ctx=>pUpdate(ctx,x.id,r=>{
    const days=marked?r.days.filter(t=>t!==v.date):[...r.days,v.date];return {...r,days:pLimit(days,3000)};
   }))]);
  });
  return pRes(data.length+(data.length===1?" hábito":" hábitos"),[v.date+" · las rachas semanales cuentan semanas con al menos una marca."],{groups:[{name:"Hábitos",items:cards}],table,files:data.length?[pCSV("historial-habitos.csv",[["Hábito","Frecuencia","Fecha"],...data.flatMap(x=>x.days.map(d=>[x.title,x.frequency,d]))])]:[]});
 }
});
function pDurationFilter(data,v){
 const start=v.start?pDay(v.start):-Infinity,end=v.finish?pDay(v.finish):Infinity;if(start>end)throw Error("El final del filtro precede al inicio.");
 return data.filter(x=>pDay(x.date)>=start&&pDay(x.date)<=end&&(!v.groupFilter.trim()||x.group.toLocaleLowerCase("es").includes(v.groupFilter.trim().toLocaleLowerCase("es"))));
}
function pActivity(project){
 const fields=[pDateField(),pTitle(project?"Desarrollo":"Preparar material"),pt("group",project?"Proyecto":"Categoría",project?"SILENOS":"Trabajo"),
  pt("minutes","Duración manual (min)","45"),pNotes(),pd("start","Filtrar desde",""),pd("finish","Filtrar hasta",""),pt("groupFilter",project?"Filtrar por proyecto":"Filtrar por categoría")];
 return pRecords({fields,keys:["date","title","group","notes","minutes"],store:project?["stopwatch"]:[],saveLabel:project?"Guardar tiempo manual":"Guardar actividad",
  make(v){pDay(v.date);return {date:v.date,title:pTitleOf(v),group:pText(v.group,project?"el proyecto":"la categoría",120),minutes:String(pInt(v.minutes,1,1440,"Minutos")),notes:pNoteOf(v)};},
  validate(x){pCheckText(x,["date","title","group","minutes","notes"]);pDay(x.date);pInt(x.minutes,1,1440,"Minutos");},
  validateState(o){if(o.stopwatch!==undefined&&o.stopwatch!==null&&(!Number.isFinite(o.stopwatch.since)||o.stopwatch.since<0||o.stopwatch.since>Date.now()+MIN||typeof o.stopwatch.title!=="string"||typeof o.stopwatch.group!=="string"))throw Error("Cronómetro guardado inválido.");},
  sample:()=>[{date:P_TODAY,title:project?"Desarrollo":"Preparar material",group:project?"SILENOS":"Trabajo",minutes:"45",notes:""},{date:P_TOMORROW,title:"Revisión",group:project?"SILENOS":"Organización",minutes:"25",notes:""}],
  run(v,s,data,controls){
   const list=pDurationFilter(data,v).sort((a,b)=>b.date.localeCompare(a.date)),table=[["Fecha",project?"Proyecto":"Categoría","Actividad","Minutos","Notas"],...list.map(x=>[x.date,x.group,x.title,x.minutes,x.notes])],by=new Map(),week=new Map();let total=0;
   for(const x of list){const n=Number(x.minutes),k=pISO(pWeekStart(x.date));total+=n;by.set(x.group,(by.get(x.group)||0)+n);week.set(k,(week.get(k)||0)+n);}
   const steps=[list.length+" registros en el filtro.",...Array.from(by,([k,n])=>k+": "+pDuration(n)).slice(0,20),...(project?[]:Array.from(week,([k,n])=>"Semana del "+k+": "+pDuration(n)).slice(0,12))];
   const actions=[];let live;
   if(project){
    if(s.stopwatch){
     live=()=>({time:pTime(Date.now()-s.stopwatch.since),label:s.stopwatch.group+" · "+s.stopwatch.title});
     actions.push(pAct("Detener y guardar sesión",ctx=>{
      const o=ctx.state.stopwatch,m=Math.max(1,Math.round((Date.now()-o.since)/MIN)),date=pLocal(o.since,P_ZONE).date,pieces=[];
      for(let j=m;j>0;j-=1440)pieces.push({id:pID(),date,title:o.title,group:o.group,minutes:String(Math.min(1440,j)),notes:"Sesión cronometrada. Redondeo al minuto."});
      ctx.state.items=pLimit([...(ctx.state.items||[]),...pieces]);ctx.state.stopwatch=null;ctx.changed();
     }),pAct("Descartar sesión",ctx=>{ctx.state.stopwatch=null;ctx.changed();}));
    }else actions.push(pAct("Iniciar sesión cronometrada",ctx=>{ctx.state.stopwatch={since:Date.now(),title:pTitleOf(ctx.values),group:pText(ctx.values.group,"el proyecto",120)};ctx.changed();}));
   }
   return pRes(pDuration(total),steps,{actions,live,groups:[{name:"Registros",items:list.map(x=>pCard(x,controls,[x.date+" · "+x.group+" · "+pDuration(+x.minutes),x.notes]))}],table,files:list.length?[pCSV(project?"parte-de-horas.csv":"actividades.csv",table)]:[]});
  }
 });
}
PT["diario-actividades"]=pActivity(false);
PT["horas-proyecto"]=pActivity(true);
PT["planificar-hitos"]=pRecords({
 fields:[pTitle("Entrega de la versión"),pd("target","Fecha objetivo",P_TOMORROW),pd("actual","Fecha real (opcional)",""),pNotes()],saveLabel:"Guardar hito",
 make(v){pDay(v.target);if(v.actual)pDay(v.actual);return {title:pTitleOf(v),target:v.target,actual:v.actual,notes:pNoteOf(v)};},
 validate(x){pCheckText(x,["title","target","actual","notes"]);pDay(x.target);if(x.actual)pDay(x.actual);},
 sample:()=>[{title:"Diseño",target:P_TODAY,actual:P_TODAY,notes:"Revisado"},{title:"Entrega",target:P_TOMORROW,actual:"",notes:""}],
 run(v,s,data,controls){
  const today=pDay(pToday()),sorted=data.slice().sort((a,b)=>a.target.localeCompare(b.target)),flags=x=>x.actual?(pDay(x.actual)>pDay(x.target)?"Entregado con retraso":"Entregado"):pDay(x.target)<today?"Retrasado":"Pendiente";
  const table=[["Hito","Objetivo","Fecha real","Estado","Días de retraso"],...sorted.map(x=>[x.title,x.target,x.actual,flags(x),Math.max(0,((x.actual?pDay(x.actual):today)-pDay(x.target))/DAY)])];
  const lanes=sorted.map(x=>{const a=pDay(x.target),b=x.actual?pDay(x.actual):Math.max(today,a);return pLane(x.target+" · "+x.title,Math.min(a,b),Math.max(a,b),flags(x).includes("retraso")||flags(x)==="Retrasado");});
  return pRes(sorted.length+" hitos",[sorted.filter(x=>flags(x)==="Retrasado").length+" pendientes con retraso."],{
   groups:[{name:"Hitos",items:sorted.map(x=>pCard(x,controls,[x.target+" · "+flags(x),x.actual?"Real: "+x.actual:"",x.notes],[pAct(x.actual?"Marcar pendiente":"Marcar entregado hoy",ctx=>pUpdate(ctx,x.id,r=>({...r,actual:r.actual?"":pToday()})))]))}],
   lanes,table,print:true,files:sorted.length?[pCSV("hitos.csv",table)]:[]
  });
 }
});
