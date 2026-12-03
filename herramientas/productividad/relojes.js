"use strict";

let pAudio;
function pArm(){try{pAudio||=new AudioContext();pAudio.resume().catch(()=>{});}catch{/* Aviso visual disponible. */}}
function pBell(){
 if(!pAudio||pAudio.state!=="running")return;
 for(let i=0;i<2;i++){
  const t=pAudio.currentTime+i*.17,o=pAudio.createOscillator(),g=pAudio.createGain();
  o.frequency.value=i?740:550;g.gain.setValueAtTime(.035,t);g.gain.exponentialRampToValueAtTime(.0001,t+.14);
  o.connect(g);g.connect(pAudio.destination);o.start(t);o.stop(t+.15);
 }
}
function pTicks(state,clock=Date.now()){return Math.max(0,(state.elapsed||0)+(state.since==null?0:clock-state.since));}
function pStart(ctx){
 pArm();if(ctx.state.since==null)ctx.state.since=Date.now();ctx.changed();
}
function pPause(ctx){ctx.state.elapsed=pTicks(ctx.state);ctx.state.since=null;ctx.changed();}
function pResetClock(ctx){ctx.state.elapsed=0;ctx.state.since=null;ctx.state.laps=[];delete ctx.state.lastPhase;ctx.changed();}
function pValidateClock(o){
 if(o.elapsed!==undefined&&(!Number.isFinite(o.elapsed)||o.elapsed<0||o.elapsed>Number.MAX_SAFE_INTEGER)||o.since!=null&&(!Number.isFinite(o.since)||o.since<0||o.since>Date.now()+MIN))throw Error("La copia contiene un tiempo no válido.");
 if(o.laps!==undefined&&(!Array.isArray(o.laps)||o.laps.length>500||o.laps.some((t,i)=>!Number.isFinite(t)||t<0||t>Number.MAX_SAFE_INTEGER||i>0&&t<o.laps[i-1])))throw Error("La copia tiene vueltas inválidas.");
}
const pClockStore=["elapsed","since"];
PT["cronometro-vueltas"]={fields:[],persist:true,store:[...pClockStore,"laps"],validate:pValidateClock,example:ctx=>{ctx.state.elapsed=47890;ctx.state.since=null;ctx.state.laps=[13620,30680,47890];},run(v,s){
 const laps=s.laps||[],rows=laps.map((n,i)=>[i+1,pTime(n-(laps[i-1]||0),true),pTime(n,true)]),best=laps.length?laps.reduce((idx,n,i)=>n-(laps[i-1]||0)<laps[idx]-(laps[idx-1]||0)?i:idx,0)+1:null;
 const table=[["Vuelta","Parcial","Acumulado"],...rows];
 return pRes("Cronómetro con vueltas",[best?"Vuelta más rápida: "+best+".":"Pulsa Iniciar para empezar y Vuelta para marcar un parcial."],{
  live:()=>({time:pTime(pTicks(s),true),label:s.since==null?"En pausa":"En marcha"}),tick:35,table,
  actions:[pAct(s.since==null?"Iniciar o reanudar":"Pausar",s.since==null?pStart:pPause),pAct("Vuelta",ctx=>{
   if(ctx.state.since==null)throw Error("Inicia el cronómetro antes de marcar una vuelta.");
   ctx.state.laps=pLimit([...(ctx.state.laps||[]),pTicks(ctx.state)],500);ctx.changed();
  }),pAct("Reiniciar",pResetClock)],
  files:rows.length?[pCSV("vueltas.csv",table)]:[]
 });
}};
function pPhaseAt(phases,t,rounds){
 const total=phases.reduce((n,x)=>n+x.ms,0),all=total*rounds;
 if(t>=all)return {done:true,remaining:0,round:rounds,index:phases.length-1,offset:all,next:all};
 const round=Math.floor(t/total),elapsed=t-round*total;let start=0;
 for(const [index,p] of phases.entries()){
  if(elapsed<start+p.ms)return {done:false,round:round+1,index,remaining:start+p.ms-elapsed,offset:t,next:round*total+start+p.ms,name:p.name};
  start+=p.ms;
 }
}
function pTimerTool(isPomodoro){
 const fields=isPomodoro?[pt("focus","Concentración (minutos)","25"),pt("short","Descanso corto (minutos)","5"),pt("long","Descanso largo (minutos)","15"),pt("cycles","Sesiones hasta el descanso largo","4"),pt("rounds","Bloques completos","2")]:
  [pa("phases","Una fase por línea: nombre; segundos","Preparación; 5\nTrabajo; 40\nDescanso; 20"),pt("rounds","Repeticiones","3")];
 const config=v=>{
  const rounds=pInt(v.rounds,1,100,"Repeticiones");let phases;
  if(isPomodoro){
   const f=pInt(v.focus,1,180,"Concentración")*MIN,s=pInt(v.short,1,60,"Descanso corto")*MIN,l=pInt(v.long,1,120,"Descanso largo")*MIN,n=pInt(v.cycles,1,30,"Sesiones");
   phases=Array.from({length:n},(_,i)=>[{name:"Concentración",ms:f,focus:true},{name:i===n-1?"Descanso largo":"Descanso corto",ms:i===n-1?l:s}]).flat();
  }else{
   phases=pRows(v.phases).map(line=>{const [name,n]=pParts(line,2);return {name:pText(name,"el nombre de la fase",80),ms:pInt(n,1,86400,"Segundos de fase")*1000};});
   if(!phases.length||phases.length>60)throw Error("Introduce entre 1 y 60 fases.");
  }
  return {phases,rounds,sound:v.sound};
 };
 return {fields:[...fields,pc("sound","Aviso sonoro")],persist:true,store:[...pClockStore,"config"],
  validate(o){
   pValidateClock(o);
   if(o.config!==undefined&&(!Array.isArray(o.config.phases)||o.config.phases.length<1||o.config.phases.length>60||
      o.config.phases.some(p=>typeof p?.name!=="string"||p.name.length>100||!Number.isFinite(p.ms)||p.ms<1000||p.ms>DAY)||
      !Number.isInteger(o.config.rounds)||o.config.rounds<1||o.config.rounds>100))throw Error("La secuencia guardada es inválida.");
  },
  primary:pAct("Aplicar ajustes",ctx=>{const c=config(ctx.values);pArm();ctx.state.config=c;pResetClock(ctx);}),
  example:ctx=>{delete ctx.state.config;ctx.state.elapsed=0;ctx.state.since=null;delete ctx.state.lastPhase;},
  run(v,s){
   const c=s.config||config(v),{phases,rounds,sound}=c;
   let current=pPhaseAt(phases,pTicks(s),rounds);
   if(current.done&&s.since!=null){s.elapsed=current.next;s.since=null;}
   const table=[["Fase","Duración"],...phases.map(p=>[p.name,pTime(p.ms)])];
   const complete=(x)=>{const prev=x.done?phases.length:x.index,each=phases.filter(p=>p.focus).length;return (x.round-1)*each+phases.slice(0,prev).filter(p=>p.focus).length;};
   return pRes(isPomodoro?"Temporizador Pomodoro":"Secuencia de intervalos",["El reloj recupera el tiempo transcurrido al volver a la pestaña. Los avisos dependen del navegador."],{
    table,tick:150,live(ctx){
     const x=pPhaseAt(phases,pTicks(s),rounds),key=x.done?"fin":x.round+"/"+x.index;
     if(s.lastPhase!==undefined&&s.lastPhase!==key&&sound&&s.since!=null)pBell();s.lastPhase=key;
     const refresh=x.done&&s.since!=null;
     if(refresh){s.elapsed=x.next;s.since=null;ctx.save();}
     return {time:pTime(Math.ceil(x.remaining/1000)*1000),label:(x.done?"Secuencia completada":x.name+" · bloque "+x.round+" de "+rounds)+(isPomodoro?" · sesiones completadas: "+complete(x):""),refresh};
    },
    actions:[pAct(s.since==null?"Iniciar o reanudar":"Pausar",ctx=>{
     if(s.since!=null){pPause(ctx);return;}
     if(current.done)s.elapsed=0;
     s.config=c;delete s.lastPhase;pStart(ctx);
    }),pAct("Saltar fase",ctx=>{
     const x=pPhaseAt(phases,pTicks(s),rounds);if(x.done)return;
     s.config=c;s.elapsed=x.next;if(s.since!=null)s.since=Date.now();delete s.lastPhase;ctx.changed();
    }),pAct("Reiniciar",pResetClock)]
   });
  }
 };
}
PT.pomodoro=pTimerTool(true);
PT["temporizador-intervalos"]=pTimerTool(false);
PT["cuenta-atras"]={
 fields:[pt("title","Nombre del evento","Próximo evento"),pd("date","Fecha",P_TOMORROW),ph("clock","Hora","09:00"),pZone(),pFold()],
 persist:true,store:["items","selected"],help:"Añade eventos para guardarlos en el navegador. La zona determina el instante hasta el que cuenta el reloj.",
 primary:pAct("Guardar evento",ctx=>{
  const v=ctx.values,title=pText(v.title,"el nombre",120),r=pEpoch(v.date,v.clock,v.zone,v.fold),id=pID();
  ctx.state.selected=id;pAdd(ctx,{id,title,date:v.date,clock:v.clock,zone:v.zone,time:r.time});
 }),
 validate(o){if(o.items!==undefined&&(!Array.isArray(o.items)||o.items.length>1000||o.items.some(x=>typeof x?.id!=="string"||typeof x.title!=="string"||typeof x.zone!=="string"||!Number.isFinite(x.time))))throw Error("Eventos guardados inválidos.");},
 run(v,s){
  const events=s.items||[],active=events.find(x=>x.id===s.selected);
  let current=active;
  if(!current){const x=pEpoch(v.date,v.clock,v.zone,v.fold);current={title:v.title,date:v.date,clock:v.clock,zone:v.zone,time:x.time,ambiguous:x.ambiguous};}
  const cards=events.slice().sort((a,b)=>a.time-b.time).map(x=>pItem(x.title,[x.date+" · "+x.clock+" · "+x.zone],[
   pAct("Ver cuenta atrás",ctx=>{ctx.state.selected=x.id;ctx.changed();}),pAct("Quitar",ctx=>pRemove(ctx,x.id))
  ]));
  return pRes(current.title||"Cuenta atrás",[current.date+" · "+current.clock+" · "+current.zone+(current.ambiguous?" · hora repetida":"")],{
   tick:250,live:()=>{const left=current.time-Date.now(),days=Math.floor(Math.max(0,left)/DAY);return {time:days+" d "+pTime(Math.ceil(Math.max(0,left)%DAY/1000)*1000),label:left<=0?"El evento ya ha comenzado":"Tiempo restante"};},
   groups:cards.length?[{name:"Eventos guardados",items:cards}]:[]
  });
 }
};
