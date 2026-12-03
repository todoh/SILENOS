import {field,area,csv,select,yes,advanced,report,parse,lines,keyMap,grouped,integer,number,optional,unique,total,mean,pct,fmt,seeded,shuffle,pick,newSeed,hash,jsonFile,readJson,pairKey} from "./motor.js";
const names="Ada\nBruno\nCelia\nDiego\nEmma\nFélix";
function entrants(value){
  const list=lines(value);
  if(!list.length||list.length>10000||new Set(list).size!==list.length)throw Error("Introduce entre 1 y 10 000 identificadores únicos, uno por línea.");
  return list;
}
async function commitment(list,winners,reserves,seed){
  const listHash=await hash(JSON.stringify(list));
  const rules={version:1,algoritmo:"SHA-256 con muestreo por rechazo",ganadores:winners,suplentes:reserves,lista:listHash};
  const commit=await hash(JSON.stringify({rules,seed}));
  return {rules,commit};
}
async function extraction(list,config,seed){
  const pool=[...list],out=[];
  let index=0;
  const count=config.rules.ganadores+config.rules.suplentes;
  while(out.length<count){
    const value=parseInt((await hash(JSON.stringify([config.commit,seed,index++]))).slice(0,8),16);
    const limit=2**32-2**32%pool.length;
    if(value>=limit)continue;
    const chosen=value%pool.length;
    out.push(pool[chosen]);pool[chosen]=pool.at(-1);pool.pop();
  }
  return out;
}
const drawTable=(out,winners)=>[["Orden","Identificador","Resultado"],...out.map((x,i)=>[i+1,x,i<winners?"Ganador":"Suplente"])];
function weighted(people,prizes,maximum,rng){
  const caps=new Map(),output=[];
  for(const prize of prizes){
    for(let i=0;i<prize.count;i++){
      const candidates=people.filter(p=>p.group!=="Excluido"&&p.weight>0&&(prize.group==="*"||p.group===prize.group)&&(caps.get(p.name)||0)<maximum);
      if(!candidates.length){output.push([prize.name,"—",prize.group,"Sin elegibles"]);continue;}
      let location=rng()*total(candidates.map(x=>x.weight)),chosen=candidates.at(-1);
      for(const row of candidates){location-=row.weight;if(location<0){chosen=row;break;}}
      caps.set(chosen.name,(caps.get(chosen.name)||0)+1);
      output.push([prize.name,chosen.name,chosen.group,"Asignado"]);
    }
  }
  return output;
}
function teamSolutions(people,count,must,avoid,slots,seed){
  const ids=new Map(people.map((x,i)=>[x.name,i])),parent=people.map((_,i)=>i);
  const root=i=>{while(i!==parent[i]){parent[i]=parent[parent[i]];i=parent[i];}return i;};
  for(const [a,b] of must)parent[root(ids.get(a))]=root(ids.get(b));
  const groups=[...grouped(people,x=>root(ids.get(x.name))).values()];
  const rejects=new Set(avoid.map(([a,b])=>pairKey(a,b)));
  const bad=(g,h)=>g.some(p=>h.some(q=>rejects.has(pairKey(p.name,q.name))));
  if(groups.some(g=>bad(g,g)))throw Error("Una pareja obligatoria contiene también una incompatibilidad.");
  const max=Math.ceil(people.length/count),min=Math.floor(people.length/count);
  if(groups.some(g=>g.length>max))throw Error("Un grupo obligatorio no cabe en ningún equipo.");
  const found=[];let steps=0;
  const rng=seeded(seed),target=total(people.map(x=>x.level))/count;
  for(let trial=0;trial<32&&steps<120000;trial++){
    const order=shuffle(groups,rng).sort((a,b)=>b.length-a.length||(trial%2===0?Math.max(...b.map(x=>x.level))-Math.max(...a.map(x=>x.level)):0));
    const sets=Array.from({length:count},()=>[]),strength=sets.map(()=>0);
    function assign(i){
      if(++steps>120000)return true;
      if(i===order.length){
        if(sets.some(g=>g.length<min))return false;
        const value=total(strength.map(x=>(x-target)**2));
        const key=sets.map(g=>g.map(x=>x.name).sort().join("|")).join("/");
        if(!found.some(x=>x.key===key)){found.push({key,score:value,best:sets.map(g=>[...g])});found.sort((a,b)=>a.score-b.score);if(found.length>3)found.pop();}
        return true;
      }
      const group=order[i],level=total(group.map(x=>x.level));
      const orderTeams=shuffle(sets.map((_,j)=>j),rng).sort((a,b)=>strength[a]-strength[b]);
      const empty=new Set();
      for(const j of orderTeams){
        const slot=slots[j];
        if(sets[j].length+group.length>max||bad(group,sets[j])||slot!=="*"&&group.some(x=>!x.available.includes("*")&&!x.available.includes(slot)))continue;
        if(!sets[j].length){if(empty.has(slot))continue;empty.add(slot);}
        sets[j].push(...group);strength[j]+=level;
        if(assign(i+1))return true;
        sets[j].splice(-group.length);strength[j]-=level;
      }
      return false;
    }
    assign(0);
  }
  if(!found.length)throw Error("No se encontró un reparto válido con los tamaños y disponibilidades indicados dentro del límite de búsqueda.");
  return found;
}
function pairRules(value,ids){
  return lines(value).map(line=>{
    const parts=line.split("|").map(x=>x.trim());
    if(parts.length!==2||parts[0]===parts[1]||parts.some(x=>!ids.has(x)))throw Error("Pareja no reconocida: "+line+". Usa Nombre | Nombre.");
    return parts;
  });
}
function stationOptimizer(slots,people,previous,locked){
  const n=slots.length,m=people.length,N=2+n+m,source=N-2,sink=N-1;
  const graph=Array.from({length:N},()=>[]);
  function edge(a,b,cap,cost){
    const f={to:b,cap,cost,rev:graph[b].length};const r={to:a,cap:0,cost:-cost,rev:graph[a].length};
    graph[a].push(f);graph[b].push(r);return f;
  }
  const assignment=[];
  slots.forEach((s,i)=>edge(source,i,1,0));people.forEach((p,j)=>edge(n+j,sink,1,0));
  const locks=new Map(locked.map(x=>[x.puesto,x.persona]));
  const lockedNames=new Set(locks.values());
  if(locks.size!==locked.length||lockedNames.size!==locks.size)throw Error("Los bloqueos deben asociar puestos concretos a personas distintas.");
  for(const [slot,name] of locks)if(!slots.some(x=>x.id===slot)||!people.some(p=>p.name===name))throw Error("Bloqueo no reconocido: "+slot+" / "+name+".");
  for(let i=0;i<n;i++)for(let j=0;j<m;j++){
    const s=slots[i],p=people[j],fixed=locks.get(s.id)===p.name;
    if(locks.has(s.id)&&!fixed||lockedNames.has(p.name)&&!fixed)continue;
    if(!p.available.includes("*")&&!p.available.includes(s.when)){if(fixed)throw Error("La persona bloqueada no está disponible en "+s.id+".");continue;}
    const prefer=p.preferences.indexOf(s.role),repeat=previous.has(pairKey(p.name,s.role));
    const cost=(prefer<0?8:prefer)+(repeat?15:0)+(fixed?-1000:0);
    assignment.push({i,j,reference:edge(i,n+j,1,cost),repeat,prefer:prefer>=0});
  }
  for(let iteration=0;iteration<Math.min(n,m);iteration++){
    const d=Array(N).fill(Infinity),parent=Array(N),inQueue=new Set([source]),queue=[source];d[source]=0;
    for(let k=0;k<queue.length;k++){
      const a=queue[k];inQueue.delete(a);
      graph[a].forEach((e,index)=>{
        if(e.cap&&d[a]+e.cost<d[e.to]){d[e.to]=d[a]+e.cost;parent[e.to]=[a,index];if(!inQueue.has(e.to)){inQueue.add(e.to);queue.push(e.to);}}
      });
    }
    if(!parent[sink])break;
    for(let cursor=sink;cursor!==source;){
      const [a,k]=parent[cursor],e=graph[a][k];e.cap--;graph[cursor][e.rev].cap++;cursor=a;
    }
  }
  const found=assignment.filter(x=>x.reference.cap===0);
  if([...locks].some(([s,p])=>!found.some(x=>slots[x.i].id===s&&people[x.j].name===p)))throw Error("No se pudo respetar uno de los bloqueos.");
  return new Map(found.map(x=>[x.i,x]));
}
export const draws={
 "sorteo-verificable":{fields:{mode:select("Operación",["Preparar compromiso","Revelar y extraer","Verificar acta"],"Revelar y extraer"),list:area("Identificadores, uno por línea",names,{file:true,help:"Usa identificadores públicos o seudónimos."}),winners:field("Ganadores","2"),reserves:field("Suplentes","2"),seed:field("Semilla privada en preparación o pública tras revelar","silenos-ejemplo-2026"),published:field("Compromiso SHA-256 publicado (opcional al extraer)",""),proof:advanced(area("Acta JSON para verificar","",{file:true}))},action:"Procesar sorteo",run:async v=>{
   if(v.mode==="Verificar acta"){
     const proof=readJson(v.proof,"Acta");
     const list=entrants(v.list||proof.participantes?.join("\n")||"");
     const seed=String(proof.semilla??"");
     if(!seed||seed.length>500)throw Error("Semilla del acta inválida.");
     const win=integer(proof.reglas?.ganadores,"Ganadores",1,1000),res=integer(proof.reglas?.suplentes,"Suplentes",0,1000);
     if(win+res>list.length)throw Error("Los puestos superan al número de participantes.");
     const config=await commitment(list,win,res,seed),out=await extraction(list,config,seed);
     const valid=config.commit===proof.compromiso&&Object.keys(config.rules).every(k=>config.rules[k]===proof.reglas[k])&&JSON.stringify(out)===JSON.stringify(proof.resultado)&&(!v.published.trim()||v.published.trim().toLowerCase()===config.commit);
     return report("Comprobación del sorteo",[["Acta reproducible",valid?"Sí":"No"],["Participantes",list.length]],drawTable(out,win),{notes:[v.published.trim()?"Se comparó también con el compromiso publicado aportado.":"Para comprobar la publicación previa, aporta el compromiso que se anunció antes del sorteo."]});
   }
   const list=entrants(v.list),win=integer(v.winners,"Ganadores",1,1000),res=integer(v.reserves,"Suplentes",0,1000);
   if(win+res>list.length)throw Error("Hay más puestos que participantes.");
   const seed=v.seed.trim()||newSeed();
   if(seed.length>500)throw Error("La semilla supera 500 caracteres.");
   const config=await commitment(list,win,res,seed);
   if(v.mode==="Preparar compromiso")return report("Compromiso listo",[["Compromiso SHA-256",config.commit],["Huella de la lista",config.rules.lista],["Participantes",list.length]],[],{fill:{seed,published:config.commit},files:[jsonFile("compromiso-publico.json",{compromiso:config.commit,reglas:config.rules})],notes:["Publica el compromiso y las reglas antes de revelar la semilla. Guarda la semilla por separado."]});
   if(v.published.trim()&&v.published.trim().toLowerCase()!==config.commit)throw Error("La lista, las reglas o la semilla no corresponden al compromiso publicado.");
   const result=await extraction(list,config,seed);
   const proof={compromiso:config.commit,reglas:config.rules,semilla:seed,resultado:result};
   return report("Resultado reproducible",[["Ganadores",win],["Suplentes",res],["Compromiso SHA-256",config.commit]],drawTable(result,win),{fill:{proof:JSON.stringify(proof,null,2)},files:[jsonFile("acta-sorteo.json",proof)],notes:["El acta excluye la lista de participantes. Para verificarla, debe aportarse la lista original en el mismo orden."]});
 }},
 "sorteo-ponderado":{fields:{people:csv("Participaciones","persona;grupo;peso\nAda;A;4\nBruno;A;1\nCelia;B;3\nDiego;B;2\nEmma;B;1","persona, grupo, peso"),prizes:csv("Premios y cupos","premio;grupo;cantidad\nPrincipal;*;1\nGrupo A;A;1\nGrupo B;B;1","premio, grupo (* para cualquiera), cantidad"),max:field("Máximo de premios por persona","1"),excluded:advanced(area("Identificadores excluidos","")),simulations:advanced(field("Simulaciones","1200")),seed:advanced(field("Semilla para reproducir","silenos-premios"))},action:"Extraer premios y estimar opciones",run(v){
   const excluded=new Set(lines(v.excluded));
   const people=[...keyMap(parse(v.people,["persona","grupo","peso"]),"persona").values()].map(r=>({name:r.persona,group:excluded.has(r.persona)?"Excluido":r.grupo,weight:number(r.peso,"Peso",0,1e9)}));
   const prizes=parse(v.prizes,["premio","grupo","cantidad"]).map(r=>({name:r.premio,group:r.grupo,count:integer(r.cantidad,"Cantidad",1,100)}));
   const maximum=integer(v.max,"Máximo",1,100),runs=integer(v.simulations,"Simulaciones",1,10000),seed=v.seed||newSeed();
   if(!people.length||!prizes.length||runs*people.length*total(prizes.map(x=>x.count))>9e6)throw Error("Reduce el total de participantes, premios o simulaciones.");
   const result=weighted(people,prizes,maximum,seeded(seed)),seen=new Map(),rng=seeded(seed+"/simulacion");
   for(let i=0;i<runs;i++)for(const p of new Set(weighted(people,prizes,maximum,rng).map(x=>x[1])))seen.set(p,(seen.get(p)||0)+1);
   const first=people.filter(p=>p.group!=="Excluido"&&(prizes[0].group==="*"||p.group===prizes[0].group));
   const weight=total(first.map(x=>x.weight));
   const rows=[["Persona","Grupo","Primera extracción exacta","Al menos un premio (simulado)"],...people.map(p=>[p.name,p.group,pct(weight&&first.includes(p)?p.weight/weight:0),pct((seen.get(p.name)||0)/runs)])];
   return report("Premios ponderados",[["Asignados",result.filter(x=>x[3]==="Asignado").length],["Semilla",seed],["Simulaciones",runs]],[["Premio","Persona","Grupo","Resultado"],...result],{sections:[{title:"Probabilidades por persona",rows}],files:[jsonFile("acta-sorteo-ponderado.json",{seed,people,prizes,maximum,result})]});
 }},
 "ruleta-turnos":{fields:{people:area("Nombres o identificadores",names,{file:true}),mode:select("Modo",["Azar puro","Rondas sin repetición","Menos intervenciones"],"Rondas sin repetición"),seed:advanced(field("Semilla opcional",""))},action:"Abrir ruleta de turnos",run(v){
   const list=entrants(v.people);
   return report("Ruleta de turnos",[["Participantes",list.length],["Modo",v.mode]],[],{activity(host,ui){
     let history=[],paused=new Set(),roundSeen=new Set(),undo=[];
     const seed=v.seed||newSeed();let rng=seeded(seed);
     const headline=ui.el("p","Listo para elegir","game-display"),controls=ui.el("div","","actions"),flags=ui.el("fieldset");
     flags.append(ui.el("legend","Disponibilidad"));
     list.forEach(name=>{
       const label=ui.el("label",name,"game-choice");
       const cb=ui.el("input");cb.type="checkbox";cb.checked=true;label.prepend(cb);
       cb.onchange=()=>{if(cb.checked)paused.delete(name);else paused.add(name);};flags.append(label);
     });
     const status=ui.el("p","","note"),log=ui.el("p","","note");
     const sync=()=>{log.textContent=history.length?"Últimos turnos: "+history.slice(-12).join(" · "):"Sin turnos registrados.";};
     controls.append(ui.button("Elegir siguiente",()=>{
       let pool=list.filter(name=>!paused.has(name));
       if(!pool.length){status.textContent="Activa al menos una persona.";return;}
       undo.push(new Set(roundSeen));
       if(v.mode==="Rondas sin repetición"){
         if(pool.every(x=>roundSeen.has(x)))roundSeen.clear();
         pool=pool.filter(x=>!roundSeen.has(x));
       }else if(v.mode==="Menos intervenciones"){
         const counts=new Map();history.forEach(x=>counts.set(x,(counts.get(x)||0)+1));
         const min=Math.min(...pool.map(x=>counts.get(x)||0));pool=pool.filter(x=>(counts.get(x)||0)===min);
       }
       const chosen=pick(pool,rng);roundSeen.add(chosen);history.push(chosen);headline.textContent=chosen;status.textContent="Turno "+history.length;sync();
     },true),ui.button("Deshacer",()=>{
       if(!history.length)return;history.pop();roundSeen=undo.pop();rng=seeded(seed);for(let i=0;i<history.length;i++)rng();
       headline.textContent=history.at(-1)||"Listo para elegir";status.textContent="Último turno deshecho.";sync();
     }),ui.button("Descargar historial",()=>ui.saveCSV("turnos.csv",[["Turno","Persona"],...history.map((x,i)=>[i+1,x])])),ui.button("Alternar presentación",()=>host.classList.toggle("game-present")));
     host.append(headline,controls,status,log,flags);sync();
   }});
 }},
 "equipos-equilibrados":{fields:{people:csv("Participantes y nivel","persona;nivel;franjas\nAda;8;mañana\nBruno;7;mañana|tarde\nCelia;6;tarde\nDiego;5;mañana|tarde\nEmma;4;mañana|tarde\nFélix;3;mañana","persona, nivel, franjas opcionales separadas por |"),count:field("Número de equipos","3"),together:area("Parejas obligatorias, una por línea","Ada | Félix"),avoid:area("Parejas incompatibles, una por línea","Bruno | Celia"),slots:advanced(area("Franjas de cada equipo, una por línea (* para cualquiera)","mañana\ntarde\n*")),seed:advanced(field("Semilla","silenos-equipos"))},action:"Generar equipos",run(v){
   const people=[...keyMap(parse(v.people,["persona","nivel"]),"persona").values()].map(r=>({name:r.persona,level:number(r.nivel,"Nivel",0,1000),available:r.franjas?r.franjas.split("|").map(x=>x.trim()):["*"]}));
   if(people.length<2||people.length>100)throw Error("Introduce entre 2 y 100 participantes.");
   const count=integer(v.count,"Equipos",2,Math.min(20,people.length)),ids=new Set(people.map(x=>x.name));
   const must=pairRules(v.together,ids),avoid=pairRules(v.avoid,ids),seed=v.seed||newSeed();
   const slots=v.slots.trim()?lines(v.slots):Array(count).fill("*");
   if(slots.length!==count)throw Error("Indica una franja por equipo o deja la lista vacía.");
   const variants=teamSolutions(people,count,must,avoid,slots,seed);
   const teamRows=best=>[["Equipo","Franja","Participantes","Tamaño","Nivel total","Nivel medio"],...best.map((x,i)=>["Equipo "+(i+1),slots[i],x.map(p=>p.name).join(" · "),x.length,fmt(total(x.map(p=>p.level))),fmt(mean(x.map(p=>p.level)))])];
   return report("Equipos equilibrados",[["Equipos",count],["Personas",people.length],["Desviación del mejor reparto",fmt(variants[0].score)]],teamRows(variants[0].best),{sections:variants.slice(1).map((variant,i)=>({title:"Alternativa "+(i+1)+" · desviación "+fmt(variant.score),rows:teamRows(variant.best)})),notes:["La optimización compara repartos factibles dentro de un límite de búsqueda. Un equipo respeta los tamaños máximo y mínimo y las parejas indicadas."]});
 }},
 "repartir-estaciones":{fields:{people:csv("Personas y disponibilidad","persona;franjas;preferencias\nAda;mañana|tarde;Recepción|Material\nBruno;mañana;Material\nCelia;tarde;Guía\nDiego;mañana|tarde;Guía|Material","persona, franjas separadas por |, preferencias separadas por |"),slots:csv("Puestos y cupos","puesto;franja;cupo\nRecepción;mañana;1\nMaterial;mañana;1\nGuía;tarde;2","puesto, franja, cupo"),locked:advanced(csv("Bloqueos opcionales","puesto;persona","puesto exacto en formato Puesto@franja#n, persona")),history:advanced(csv("Historial anterior","persona;puesto\nAda;Recepción","persona, puesto"))},action:"Asignar personas a puestos",run(v){
   const people=[...keyMap(parse(v.people,["persona","franjas","preferencias"]),"persona").values()].map(x=>({name:x.persona,available:x.franjas.split("|").map(s=>s.trim()),preferences:x.preferencias.split("|").map(s=>s.trim())}));
   const slots=parse(v.slots,["puesto","franja","cupo"]).flatMap(x=>Array.from({length:integer(x.cupo,"Cupo",1,100)},(_,i)=>({id:x.puesto+"@"+x.franja+"#"+(i+1),role:x.puesto,when:x.franja})));
   if(!people.length||!slots.length||people.length>100||slots.length>100)throw Error("Introduce entre 1 y 100 personas y puestos.");
   if(unique(slots.map(x=>x.id)).length!==slots.length)throw Error("Hay puestos con nombre y franja duplicados.");
   const prior=new Set(v.history.trim()?parse(v.history,["persona","puesto"]).map(x=>pairKey(x.persona,x.puesto)):[]);
   const locks=v.locked.trim()?parse(v.locked,["puesto","persona"]):[];
   const found=stationOptimizer(slots,people,prior,locks),all=[...found.values()];
   return report("Cuadrante de estaciones",[["Puestos cubiertos",found.size+" / "+slots.length],["Preferencias atendidas",all.filter(x=>x.prefer).length],["Repeticiones",all.filter(x=>x.repeat).length]],
     [["Puesto","Franja","Cupo","Persona","Condición"],...slots.map((s,i)=>{const a=found.get(i);return [s.role,s.when,s.id,a?people[a.j].name:"Sin cubrir",a?.repeat?"Repite estación":a?.prefer?"Preferencia":"—"];})],
     {notes:["Cada persona recibe un puesto en este reparto. Para asignarla en distintas rondas, genera un cuadrante por ronda y usa el historial."]});
 }}
};

