import {field,area,csv,select,yes,advanced,report,parse,lines,keyMap,integer,number,optional,unique,total,fmt,seeded,shuffle,newSeed,jsonFile,readJson,pairKey,panelState} from "./motor.js";
const names="Ada\nBruno\nCelia\nDiego\nEmma\nFélix";
function players(value,min=2,max=128){
  const list=lines(value);
  if(list.length<min||list.length>max||unique(list).length!==list.length)throw Error("Introduce entre "+min+" y "+max+" jugadores únicos.");
  return list;
}
function scoreInputs(ui,home,away,initial,save,maximum=1000){
  const row=ui.el("div","","game-score");
  const values=[home,away].map((name,i)=>{
    const label=ui.el("label",name),input=ui.el("input");
    input.type="number";input.min="0";input.max=String(maximum);input.step="1";input.value=initial?.[i]??"";
    label.append(input);row.append(label);return input;
  });
  const note=ui.el("p","","note");
  row.append(ui.button("Guardar marcador",()=>{
    try{save(values.map(n=>integer(n.value,"Marcador",0,maximum)));}catch(e){note.textContent=e.message;}
  }),note);
  return row;
}
function ranking(names,matches,points=[3,1,0],breakBy="Diferencia",byePoints=3){
  const stats=new Map(names.map(name=>[name,{name,p:0,w:0,d:0,l:0,gf:0,ga:0,matches:0,opponents:[],buchholz:0,head:0,bye:0}]));
  for(const match of matches){
    if(!match.score)continue;
    const a=stats.get(match.a),b=stats.get(match.b);
    if(!a)continue;
    if(!b){a.p+=byePoints;a.bye++;continue;}
    const [x,y]=match.score;
    a.matches++;b.matches++;a.gf+=x;a.ga+=y;b.gf+=y;b.ga+=x;a.opponents.push(b.name);b.opponents.push(a.name);
    if(x===y){a.d++;b.d++;a.p+=points[1];b.p+=points[1];}
    else if(x>y){a.w++;b.l++;a.p+=points[0];b.p+=points[2];}
    else{b.w++;a.l++;b.p+=points[0];a.p+=points[2];}
  }
  for(const a of stats.values())a.buchholz=total(a.opponents.map(x=>stats.get(x).p));
  if(breakBy==="Enfrentamientos directos")for(const match of matches){
    if(!match.score||!match.b)continue;
    const a=stats.get(match.a),b=stats.get(match.b);
    if(a.p!==b.p)continue;
    const [x,y]=match.score;
    a.head+=x===y?points[1]:x>y?points[0]:points[2];
    b.head+=x===y?points[1]:x<y?points[0]:points[2];
  }
  return [...stats.values()].sort((a,b)=>b.p-a.p||(breakBy==="Buchholz"?b.buchholz-a.buchholz:breakBy==="Enfrentamientos directos"?b.head-a.head:0)||(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf||a.name.localeCompare(b.name));
}
function guarded(action,notice){try{action();}catch(e){notice.textContent=e.message;}}
function bracketWidget(names,needed,bronze,startScores){
  return (host,ui)=>{
    const size=2**Math.ceil(Math.log2(names.length));
    let position=[1,2];
    for(let n=4;n<=size;n*=2)position=position.flatMap(x=>[x,n+1-x]);
    const scores=new Map(startScores),root=ui.el("div"),status=ui.el("p","","note");
    const render=()=>{
      root.replaceChildren();
      let seeds=position.map(x=>({resolved:true,winner:names[x-1]||null})),semifinal=[];
      const history=[["Ronda","Partido","Jugador A","Jugador B","Marcador","Ganador"]];
      for(let r=1;seeds.length>1;r++){
        const card=ui.el("section","","game-block");
        card.append(ui.el("h3",seeds.length===2?"Final":seeds.length===4?"Semifinal":"Ronda "+r));
        const next=[];
        for(let i=0;i<seeds.length;i+=2){
          const a=seeds[i],b=seeds[i+1],id=r+"-"+(i/2+1),left=a.winner,right=b.winner;
          if(!a.resolved||!b.resolved){
            scores.delete(id);next.push({resolved:false,winner:null,loser:null});
            card.append(ui.el("p","Partido "+id+" · Pendiente de la ronda anterior","note"));continue;
          }
          if(!left||!right){
            scores.delete(id);next.push({resolved:true,winner:left||right,loser:null});
            if(left||right)history.push([r,id,left||"—",right||"—","Pase automático",left||right]);continue;
          }
          const existing=scores.get(id);const score=existing?.a===left&&existing?.b===right?existing.score:null;
          if(!score)scores.delete(id);
          const winner=score?(score[0]>score[1]?left:right):null;
          const loser=winner?(winner===left?right:left):null;
          next.push({resolved:!!score,winner,loser});
          card.append(scoreInputs(ui,left,right,score,value=>{
            if(Math.max(...value)!==needed||value[0]===value[1])throw Error("El vencedor necesita "+needed+" victorias de partida.");
            scores.set(id,{a:left,b:right,score:value});status.textContent="Marcador guardado.";render();
          },needed));
          history.push([r,id,left,right,score?.join("–")||"Pendiente",winner||"—"]);
        }
        if(seeds.length===4)semifinal=next;
        seeds=next;root.append(card);
      }
      const champion=seeds[0]?.winner;root.prepend(ui.el("p",champion?"Campeón: "+champion:"Cuadro en curso","game-display"));
      if(bronze&&semifinal.length===2&&semifinal.every(x=>x.loser)){
        const [a,b]=semifinal.map(x=>x.loser),existing=scores.get("bronce"),score=existing?.a===a&&existing?.b===b?existing.score:null;
        const card=ui.el("section","","game-block");card.append(ui.el("h3","Tercer puesto"),scoreInputs(ui,a,b,score,v=>{
          if(Math.max(...v)!==needed||v[0]===v[1])throw Error("Introduce un ganador con "+needed+" partidas.");
          scores.set("bronce",{a,b,score:v});render();
        },needed));
        history.push(["Tercer puesto","bronce",a,b,score?.join("–")||"Pendiente",score?(score[0]>score[1]?a:b):"—"]);root.append(card);
      }else scores.delete("bronce");
      const actions=ui.el("div","","actions");
      actions.append(ui.button("Descargar cuadro CSV",()=>ui.saveCSV("cuadro.csv",history)),ui.button("Descargar estado JSON",()=>ui.save("cuadro.json",JSON.stringify([...scores],null,2))));root.append(actions);
    };
    host.append(status,root);render();
  };
}
function leagueCalendar(names,legs){
  const order=[...names];if(order.length%2)order.push(null);
  const rounds=order.length-1,results=[];
  for(let r=0;r<rounds;r++){
    for(let j=0;j<order.length/2;j++){
      const left=order[j],right=order[order.length-1-j],swap=(r+j)%2===1;
      if(left&&right)results.push({id:"L"+(r+1)+"-"+(j+1),round:r+1,a:swap?right:left,b:swap?left:right});
    }
    order.splice(1,0,order.pop());
  }
  if(legs===2)results.push(...results.map(x=>({id:"V"+x.id,round:x.round+rounds,a:x.b,b:x.a})));
  return results;
}
function leagueWidget(players, schedule, points, tiebreak, verified){
  return (host,ui)=>{
    const matches=schedule.map(x=>({...x,round:verified.get(x.id)?.round??x.round,score:verified.get(x.id)?.score??null})),league=ui.el("div");
    const scheduleKeys=matches.flatMap(m=>[m.a,m.b].map(n=>JSON.stringify([m.round,n])));
    if(new Set(scheduleKeys).size!==scheduleKeys.length)throw Error("El estado importado asigna más de un encuentro a un equipo en una jornada.");
    let edit=matches[0].id;
    const standings=()=>ranking(players,matches,points,tiebreak);
    const render=()=>{
      const active=matches.find(x=>x.id===edit);
      league.replaceChildren();
      const rankRows=[["Pos.","Equipo","PJ","PG","PE","PP","GF","GC","Dif.","Pts"],...standings().map((x,i)=>[i+1,x.name,x.matches,x.w,x.d,x.l,x.gf,x.ga,x.gf-x.ga,x.p])];
      league.append(ui.table("Clasificación",rankRows,"clasificacion-liga.csv"));
      const card=ui.el("section","","game-block");
      const select=ui.el("select"),round=ui.el("input"),note=ui.el("p","","note");
      round.type="number";round.min="1";round.max="300";round.value=active.round;round.setAttribute("aria-label","Jornada de destino");
      matches.forEach(x=>{const option=ui.el("option","J"+x.round+" · "+x.a+" / "+x.b);option.value=x.id;select.append(option);});
      select.value=edit;select.onchange=()=>{edit=select.value;render();};select.setAttribute("aria-label","Partido a editar");
      card.append(ui.el("h3","Resultados y calendario"),select,scoreInputs(ui,active.a,active.b,active.score,score=>{active.score=score;render();}),round,ui.button("Mover a jornada",()=>guarded(()=>{
        const next=integer(round.value,"Jornada",1,300);
        if(matches.some(x=>x!==active&&x.round===next&&[x.a,x.b].some(n=>n===active.a||n===active.b)))throw Error("Un equipo ya juega en esa jornada.");
        active.round=next;render();
      },note)),note);
      const scheduleRows=[["Id","Jornada","Local","Visitante","Resultado"],...[...matches].sort((a,b)=>a.round-b.round||a.id.localeCompare(b.id)).map(x=>[x.id,x.round,x.a,x.b,x.score?.join("–")||"Pendiente"])];
      const byRound=[...new Set(matches.map(x=>x.round))].sort((a,b)=>a-b).map(r=>[r,players.filter(p=>!matches.some(m=>m.round===r&&(m.a===p||m.b===p))).join(" · ")||"—"]);
      league.append(card,ui.table("Calendario",scheduleRows,"calendario-liga.csv"),ui.table("Descansos por jornada",[["Jornada","Sin partido"],...byRound],"descansos-liga.csv"),ui.button("Exportar estado editable",()=>ui.saveCSV("resultados-liga.csv",[["partido","local","visitante","jornada"],...matches.map(x=>[x.id,...(x.score||["",""]),x.round])])));
    };
    host.append(league);render();
  };
}
function swissPair(names,finished){
  const order=ranking(names,finished,[1,.5,0],"Buchholz",1);
  let bye=null;
  if(order.length%2){
    const reversed=[...order].reverse(),chosen=reversed.find(x=>!x.bye)||reversed[0];
    bye=chosen.name;order.splice(order.indexOf(chosen),1);
  }
  const styles=new Map(names.map(x=>[x,0]));
  const played=new Set();
  for(const x of finished)if(x.b){played.add(pairKey(x.a,x.b));styles.set(x.a,styles.get(x.a)+1);styles.set(x.b,styles.get(x.b)-1);}
  let steps=0;
  function search(pool,relax){
    if(!pool.length)return [];
    if(++steps>25000)return null;
    const a=pool[0];
    const candidates=pool.slice(1).filter(b=>relax||!played.has(pairKey(a.name,b.name))).sort((x,y)=>{
      const cost=b=>Math.abs(a.p-b.p)*10+(played.has(pairKey(a.name,b.name))?1000:0)+Math.abs(styles.get(a.name)+styles.get(b.name))*.1;
      return cost(x)-cost(y);
    });
    for(const b of candidates){
      const suffix=search(pool.filter(x=>x!==a&&x!==b),relax);
      if(suffix)return [styles.get(a.name)>styles.get(b.name)?[b.name,a.name]:[a.name,b.name],...suffix];
      if(steps>25000)break;
    }
    return null;
  }
  let pairs=search(order,false), relaxed=false;
  if(!pairs){steps=0;pairs=search(order,true);relaxed=true;}
  if(!pairs)throw Error("No se pudo completar un emparejamiento dentro del límite de búsqueda.");
  return {pairs,bye,relaxed};
}
function swissWidget(people,limit,prior,tiebreak){
  return (host,ui)=>{
    const matches=[...prior],root=ui.el("div"),notice=ui.el("p","","note");
    let round=Math.max(0,...prior.map(x=>x.round));
    const render=()=>{
      const current=matches.filter(x=>x.round===round),scores=matches.filter(x=>x.score);
      root.replaceChildren(ui.table("Clasificación suiza",[["Pos.","Jugador","Puntos","Buchholz","Descansos"],...ranking(people,scores,[1,.5,0],tiebreak,1).map((x,i)=>[i+1,x.name,fmt(x.p,1),fmt(x.buchholz,1),x.bye])],"clasificacion-suiza.csv"));
      const game=ui.el("section","","game-block");
      game.append(ui.el("h3",round?"Ronda "+round:"Preparar primera ronda"));
      for(const x of current){
        if(!x.b){game.append(ui.el("p","Descansa: "+x.a+" · 1 punto","note"));continue;}
        game.append(scoreInputs(ui,x.a,x.b,x.score,score=>{x.score=score;render();}));
      }
      const buttons=ui.el("div","","actions");
      buttons.append(ui.button("Generar siguiente ronda",()=>guarded(()=>{
        if(round>=limit)throw Error("Se alcanzó el número de rondas.");
        if(current.some(x=>!x.score))throw Error("Completa los marcadores de esta ronda.");
        const {pairs,bye,relaxed}=swissPair(people,scores);round++;
        for(const [a,b] of pairs)matches.push({round,a,b,score:null});
        if(bye)matches.push({round,a:bye,b:null,score:[1,0]});
        notice.textContent=relaxed?"Búsqueda ampliada. Puede haber un enfrentamiento repetido.":"Ronda preparada sin repetir enfrentamientos.";render();
      },notice),true),ui.button("Descargar resultados",()=>ui.saveCSV("resultados-suizo.csv",[["ronda","a","b","puntos_a","puntos_b"],...scores.map(x=>[x.round,x.a,x.b||"",...x.score])])));
      root.append(game,buttons);
    };
    host.append(notice,root);render();
  };
}
function elo(v){
  const initial=number(v.initial,"Elo inicial",100,5000),k=number(v.k,"Factor K",1,100),other=number(v.other,"K alternativo",1,100);
  const entries=parse(v.games,["fecha","a","b","resultado"]);
  const sort=entries.map((x,i)=>({...x,i})).sort((a,b)=>a.fecha.localeCompare(b.fecha)||a.i-b.i);
  if(!sort.length)throw Error("Añade al menos una partida.");
  const custom=v.ratings.trim()?keyMap(parse(v.ratings,["jugador","elo"]),"jugador"):new Map();
  const names=unique(sort.flatMap(x=>[x.a,x.b]));if(names.some(x=>!x))throw Error("Identificador de jugador vacío.");
  const expected=(a,b)=>1/(1+10**((b-a)/400));
  function run(factor){
    const values=new Map(names.map(x=>[x,custom.has(x)?number(custom.get(x).elo,"Elo",100,5000):initial]));
    const lines=[];
    for(const row of sort){
      const date=new Date(row.fecha+"T00:00:00Z");
      if(row.a===row.b||!(/^\d{4}-\d{2}-\d{2}$/.test(row.fecha))||!Number.isFinite(+date)||date.toISOString().slice(0,10)!==row.fecha)throw Error("Hay una partida con jugadores o fecha incorrectos.");
      const score=number(row.resultado,"Resultado",0,1);
      if(![0,.5,1].includes(score))throw Error("El resultado debe ser 0, 0,5 o 1.");
      const a=values.get(row.a),b=values.get(row.b),delta=factor*(score-expected(a,b));
      values.set(row.a,a+delta);values.set(row.b,b-delta);
      lines.push([row.fecha,row.a,row.b,score,fmt(delta),fmt(a+delta),fmt(b-delta)]);
    }
    return {values,lines};
  }
  const base=run(k),alt=run(other),order=[...base.values].sort((a,b)=>b[1]-a[1]);
  const a=v.a||order[0][0],b=v.b||order[1][0];
  if(a===b||!base.values.has(a)||!base.values.has(b))throw Error("Selecciona dos jugadores presentes en el historial.");
  return report("Clasificación Elo",[["Jugadores",names.length],["Partidas",sort.length],["Líder",order[0][0]],["Probabilidad esperada de "+a,pct_(expected(base.values.get(a),base.values.get(b)))]],
    [["Posición","Jugador","Elo K "+k,"Elo K "+other],...order.map(([p,e],i)=>[i+1,p,fmt(e),fmt(alt.values.get(p))])],
    {sections:[{title:"Historial de actualización",rows:[["Fecha","A","B","Resultado A","Cambio A","Elo A","Elo B"],...base.lines]},{title:"Próxima partida: "+a+" contra "+b,rows:[["Resultado de "+a,"Elo de "+a,"Elo de "+b],...[1,.5,0].map((s,i)=>{const change=k*(s-expected(base.values.get(a),base.values.get(b)));return [["Victoria","Empate","Derrota"][i],fmt(base.values.get(a)+change),fmt(base.values.get(b)-change)];})]}]});
}
const pct_=n=>fmt(n*100)+" %";
function scoreboard(configuration){
  return (host,ui)=>{
    const root=ui.el("div","","game-boards"),notice=ui.el("p","","note");
    const key="marcador:"+configuration.teams.join("/")+"|"+configuration.mode+"|"+configuration.duration+"|"+configuration.increment;
    const initials=configuration.teams.map(x=>({names:x.split("|").map(s=>s.trim()),scores:[0,0],times:[configuration.duration,configuration.duration],turn:0,started:null,log:[]}));
    const store=panelState(key,initials,raw=>Array.isArray(raw)&&raw.length===initials.length&&raw.every((x,i)=>Array.isArray(x.names)&&x.names.join("|")===initials[i].names.join("|")&&Array.isArray(x.times)&&x.times.length===2&&x.times.every(Number.isFinite)&&Array.isArray(x.scores)&&x.scores.length===2&&x.scores.every(Number.isFinite)&&Array.isArray(x.log)));
    let boards=store.value;
    const labelTime=n=>{const seconds=Math.max(0,Math.ceil(n/1000));return String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");};
    const elapsed=board=>board.started===null?0:Math.max(0,Date.now()-board.started);
    const live=board=>board.times.map((x,i)=>configuration.mode==="Tiempo total"?x-elapsed(board):i===board.turn?x-elapsed(board):x);
    const stop=board=>{board.times=live(board).map(x=>Math.max(0,x));board.started=null;};
    function record(board,action){board.log.push([new Date().toISOString(),action,...board.scores,...board.times.map(labelTime)]);if(board.log.length>5000)board.log.shift();store.set(boards);}
    function render(){
      root.replaceChildren();
      boards.forEach((board,i)=>{
        const card=ui.el("section","","game-block");
        card.append(ui.el("h3","Mesa "+(i+1)+" · "+board.names.join(" / ")));
        const score=ui.el("p",board.scores.join(" : "),"game-display");
        const clocks=ui.el("p",live(board).map(labelTime).join("  /  "),"game-clock");
        clocks.dataset.board=String(i);
        const actions=ui.el("div","","actions");
        board.names.forEach((name,j)=>{
          actions.append(ui.button("+1 "+name,()=>{board.scores[j]++;record(board,"Punto: "+name);render();}),ui.button("−1 "+name,()=>{if(board.scores[j]>0){board.scores[j]--;record(board,"Corrección: "+name);render();}}));
        });
        actions.append(ui.button(board.started!==null?"Pausar":"Iniciar",()=>{
          if(board.started!==null){stop(board);record(board,"Pausa");}
          else if(board.times[board.turn]>0){board.started=Date.now();record(board,"Inicio");}
          render();
        },true),ui.button("Cambiar turno",()=>{
          if(configuration.mode!=="Por turnos")return;
          const running=board.started!==null;
          stop(board);if(running)board.times[board.turn]+=configuration.increment;
          board.turn=1-board.turn;board.started=running?Date.now():null;record(board,"Turno: "+board.names[board.turn]);render();
        }),ui.button("Descargar acta",()=>ui.saveCSV("mesa-"+(i+1)+".csv",[["Fecha UTC","Acción","Puntos A","Puntos B","Reloj A","Reloj B"],...board.log])));
        card.append(score,clocks,ui.el("p",configuration.mode==="Por turnos"?"Turno: "+board.names[board.turn]:"Reloj compartido","note"),actions);root.append(card);
      });
    }
    const timer=setInterval(()=>{
      root.querySelectorAll("[data-board]").forEach(node=>{
        const board=boards[+node.dataset.board],times=live(board);node.textContent=times.map(labelTime).join("  /  ");
        if(board.started!==null&&times[board.turn]<=0){stop(board);record(board,"Tiempo agotado");render();}
      });
    },200);
    ui.cleanup(()=>clearInterval(timer));
    notice.textContent=store.persistent?"El estado se guarda en este navegador.":"El estado permanece en este editor mientras esté abierto. Puedes descargar el acta.";
    const presentation=ui.button("Alternar vista de presentación",()=>host.classList.toggle("game-present"));
    host.append(notice,presentation,root);render();
  };
}
export const tournaments={
 "cuadro-eliminacion":{fields:{people:area("Cabezas de serie en orden",names,{file:true}),sets:select("Serie al mejor de",["1","3","5","7"],"3"),bronze:yes("Partido por el tercer puesto","Sí"),history:advanced(area("Estado JSON opcional","",{file:true}))},action:"Crear cuadro",run(v){
   const list=players(v.people),wins=(+v.sets+1)/2;
   const state=v.history.trim()?readJson(v.history):[];
   if(!Array.isArray(state)||state.some(x=>!Array.isArray(x)||typeof x[0]!=="string"||!x[1]||!Array.isArray(x[1].score)||x[1].score.length!==2||x[1].score.some(n=>!Number.isInteger(n)||n<0||n>wins)||Math.max(...x[1].score)!==wins||x[1].score[0]===x[1].score[1]))throw Error("El estado del cuadro es inválido.");
   return report("Cuadro de eliminación",[["Participantes",list.length],["Victorias por serie",wins]],[],{activity:bracketWidget(list,wins,v.bronze==="Sí",state)});
 }},
 "organizar-liga":{fields:{teams:area("Equipos",names,{file:true}),legs:select("Formato",["Ida","Ida y vuelta"]),tie:select("Desempate",["Diferencia","Enfrentamientos directos"]),wins:advanced(field("Puntos por victoria","3")),draw:advanced(field("Puntos por empate","1")),loss:advanced(field("Puntos por derrota","0")),scores:advanced(csv("Estado anterior","partido;local;visitante;jornada","partido, local, visitante, jornada opcional"))},action:"Crear liga y calendario",run(v){
   const list=players(v.teams,2,24),schedule=leagueCalendar(list,v.legs==="Ida"?1:2);
   const points=[v.wins,v.draw,v.loss].map(x=>integer(x,"Puntos",0,20));
   const previous=new Map();
   if(v.scores.trim())for(const row of parse(v.scores,["partido","local","visitante"])){
     if(previous.has(row.partido)||!schedule.some(x=>x.id===row.partido))throw Error("Identificador de partido desconocido o repetido.");
     previous.set(row.partido,{score:row.local||row.visitante?[integer(row.local,"Resultado",0,1000),integer(row.visitante,"Resultado",0,1000)]:null,round:row.jornada?integer(row.jornada,"Jornada",1,300):null});
   }
   return report("Liga y calendario",[["Equipos",list.length],["Partidos",schedule.length]],[],{activity:leagueWidget(list,schedule,points,v.tie,previous)});
 }},
 "torneo-suizo":{fields:{people:area("Jugadores",names,{file:true}),rounds:field("Rondas máximas","4"),tiebreak:select("Desempate",["Buchholz","Diferencia"]),history:advanced(csv("Resultados anteriores","ronda;a;b;puntos_a;puntos_b","ronda, a, b (vacío si descansa), puntos_a, puntos_b"))},action:"Preparar torneo suizo",run(v){
   const list=players(v.people,2,60),limit=integer(v.rounds,"Rondas",1,30);
   const prior=v.history.trim()?parse(v.history,["ronda","a","b","puntos_a","puntos_b"]).map(r=>{
     if(!list.includes(r.a)||r.b&&(!list.includes(r.b)||r.a===r.b))throw Error("Jugador no reconocido o repetido.");
     return {round:integer(r.ronda,"Ronda",1,limit),a:r.a,b:r.b||null,score:r.b?[integer(r.puntos_a,"Resultado",0,1000),integer(r.puntos_b,"Resultado",0,1000)]:[1,0]};
   }):[];
   const seen=new Set();for(const m of prior)for(const p of [m.a,m.b].filter(Boolean)){const k=m.round+"|"+p;if(seen.has(k))throw Error("Un jugador aparece dos veces en la misma ronda.");seen.add(k);}
   return report("Torneo por sistema suizo",[["Jugadores",list.length],["Rondas previstas",limit]],[],{activity:swissWidget(list,limit,prior,v.tiebreak)});
 }},
 "calculadora-elo":{fields:{games:csv("Historial","fecha;a;b;resultado\n2026-10-01;Ada;Bruno;1\n2026-10-03;Celia;Ada;0,5\n2026-10-06;Bruno;Celia;1\n2026-10-07;Ada;Bruno;1","fecha AAAA-MM-DD, a, b, resultado (1, 0,5 o 0)"),initial:field("Elo inicial","1500"),k:field("Factor K","32"),other:field("Factor K alternativo","16"),a:advanced(field("Próximo jugador A","Ada")),b:advanced(field("Próximo jugador B","Celia")),ratings:advanced(csv("Elo inicial individual","jugador;elo","jugador, elo"))},action:"Calcular clasificación y escenarios",run:elo},
 "marcador-multimesa":{fields:{teams:area("Una mesa por línea: A | B","Ada | Bruno\nCelia | Diego"),minutes:field("Minutos iniciales de reloj","8"),increment:field("Incremento por turno (segundos)","5"),mode:select("Modo de reloj",["Por turnos","Tiempo total"])},action:"Abrir marcador",run(v){
   const teams=lines(v.teams);if(!teams.length||teams.length>12||teams.some(x=>x.split("|").length!==2||x.split("|").some(s=>!s.trim())))throw Error("Introduce entre 1 y 12 mesas con dos nombres separados por |.");
   const duration=number(v.minutes,"Minutos",.1,300)*60000,increment=number(v.increment,"Incremento",0,90)*1000;
   return report("Marcador multimesa",[["Mesas",teams.length],["Reloj",v.mode]],[],{activity:scoreboard({teams,duration,increment,mode:v.mode})});
 }}
};

