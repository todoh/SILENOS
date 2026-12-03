import {field,area,csv,select,yes,advanced,report,parse,lines,keyMap,integer,number,optional,unique,total,mean,fmt,pct,seeded,shuffle,pick,newSeed,jsonFile} from "./motor.js";
import {bingoPDF} from "./pdf.js";
function dice(value){
   const match=value.toLowerCase().replace(/\s/g,"").match(/^(\d+)d(\d+)(?:k([hl])(\d+))?(?:r(\d+))?([+-]\d+)?$/);
   if(!match)throw Error("Usa NdS, kh/kl para conservar, rN para repetir una vez y un modificador final. Ejemplo: 4d6kh3r1+2.");
   const n=integer(match[1],"Dados",1,25),s=integer(match[2],"Caras",2,100);
   const count=match[4]?integer(match[4],"Dados conservados",1,n):n;
   const reroll=match[5]?integer(match[5],"Repetir resultado hasta",1,s-1):0,bonus=match[6]?integer(match[6],"Modificador",-1000,1000):0;
   const best=match[3]!=="l";
   const valueOf=items=>total((count===n?items:[...items].sort((a,b)=>best?b-a:a-b).slice(0,count)))+bonus;
   const faceWeights=Array.from({length:s},(_,i)=>(i+1<=reroll?0:1/s)+reroll/(s*s));
   return {n,s,count,reroll,bonus,best,valueOf,faceWeights};
}
function distribution(spec,budget,rng){
   const {n,s,count,valueOf,faceWeights,bonus}=spec,result=new Map();
   if(count===n){
      let acc=[1];
      for(let d=0;d<n;d++){
         const next=Array(acc.length+s).fill(0);
         for(let i=0;i<acc.length;i++)if(acc[i])for(let f=1;f<=s;f++)next[i+f]+=acc[i]*faceWeights[f-1];
         acc=next;
      }
      acc.forEach((value,i)=>{if(value)result.set(i+bonus,value);});
      return {exact:true,result};
   }
   if(s**n<=600000){
      function enumerate(values,prob){
         if(values.length===n){const score=valueOf(values);result.set(score,(result.get(score)||0)+prob);return;}
         for(let f=1;f<=s;f++)enumerate([...values,f],prob*faceWeights[f-1]);
      }
      enumerate([],1);return {exact:true,result};
   }
   for(let i=0;i<budget;i++){
      const values=Array.from({length:n},()=>{const face=1+Math.floor(rng()*s);return face<=spec.reroll?1+Math.floor(rng()*s):face;});
      const score=valueOf(values);result.set(score,(result.get(score)||0)+1/budget);
   }
   return {exact:false,result};
}
function choose(n,k){
   if(k<0||k>n)return 0;
   let q=1;for(let i=1;i<=Math.min(k,n-k);i++)q=q*(n-i+1)/i;return q;
}
function handProbability(cards,n){
   let dp=[1,...Array(n).fill(0)];
   for(const card of cards){
     const next=Array(n+1).fill(0);
     for(let have=0;have<=n;have++)if(dp[have])for(let k=card.min;k<=Math.min(card.count,n-have);k++)next[have+k]+=dp[have]*choose(card.count,k);
     dp=next;
   }
   return dp[n]/choose(total(cards.map(x=>x.count)),n);
}
function playout(actions,strategies,rounds,target,rng){
   const scores=strategies.map(()=>0);
   let turn=0;
   for(let i=0;i<rounds;i++){
     for(let seat=0;seat<strategies.length;seat++){
       const strategy=strategies[seat],available=actions.filter(a=>scores[seat]>=a.cost);
       if(available.length){
         let action;
         if(strategy==="Aleatoria")action=pick(available,rng);
         else {
           const utility=a=>strategy==="Conservadora"?a.certain-a.cost:strategy==="Agresiva"?a.max-a.cost:a.certain+(a.max-a.certain)*a.prob-a.cost;
           action=[...available].sort((a,b)=>utility(b)-utility(a))[0];
         }
         const gain=action.certain+(rng()<action.prob?action.max-action.certain:0);
         scores[seat]+=gain-action.cost;
       }
       turn++;
       if(scores[seat]>=target)return {winners:[seat],turn};
     }
   }
   const best=Math.max(...scores);
   return {winners:scores.flatMap((x,i)=>x===best?[i]:[]),turn};
}
function boardWidget(size,k,symbols,layout,initial,misere){
   return (host,ui)=>{
     let board=[...layout],turn=initial,done=false,history=[];
     const grid=ui.el("div","","game-grid logic-board"),status=ui.el("p","","game-display"),hint=ui.el("p","","note"),actions=ui.el("div","","actions");
     grid.style.setProperty("--columns",size);
     const winning=[];
     for(let i=0;i<size*size;i++)for(const [dx,dy] of [[1,0],[0,1],[1,1],[-1,1]]){
       const x=i%size,y=Math.floor(i/size),tx=x+(k-1)*dx,ty=y+(k-1)*dy;
       if(tx>=0&&tx<size&&ty>=0&&ty<size)winning.push(Array.from({length:k},(_,j)=>(y+dy*j)*size+x+dx*j));
     }
     function verdict(a){
       for(const ids of winning){
         const first=a[ids[0]];
         if(symbols.includes(first)&&ids.every(x=>a[x]===first))return misere?symbols.find(s=>s!==first):first;
       }
       return a.includes(".")?null:"Empate";
     }
     function move(i){
       if(done||board[i]!==".")return;
       history.push({before:[...board],turn});board[i]=turn;
       turn=symbols.find(x=>x!==turn);render();
     }
     function analyze(){
       const player=turn,other=symbols.find(x=>x!==player),memo=new Map();
       let seen=0,truncated=false;
       function evaluate(p,depth){
         const end=verdict(board);
         if(end)return end==="Empate"?0:end===player?10+depth:-10-depth;
         if(depth===0||++seen>100000){truncated=true;return 0;}
         const key=board.join("")+"|"+p+"|"+depth;
         if(memo.has(key))return memo.get(key);
         const result=[];
         for(let i=0;i<board.length;i++)if(board[i]==="."){
           board[i]=p;result.push(evaluate(p===player?other:player,depth-1));board[i]=".";
           if(seen>100000)break;
         }
         const value=p===player?Math.max(...result):Math.min(...result);
         memo.set(key,value);return value;
       }
       const moves=[],maxDepth=size<=3?board.filter(x=>x===".").length:Math.min(5,board.filter(x=>x===".").length);
       for(let i=0;i<board.length;i++)if(board[i]==="."){
         board[i]=player;const score=evaluate(other,maxDepth-1);board[i]=".";moves.push({i,score});
       }
       return {moves:moves.sort((a,b)=>b.score-a.score),truncated};
     }
     function render(){
       grid.replaceChildren();
       const winner=verdict(board);done=!!winner;
       status.textContent=winner?winner==="Empate"?"Empate":"Gana "+winner:"Turno de "+turn;
       board.forEach((cell,i)=>{
         const node=ui.button(cell==="."?"·":cell==="#"?"■":cell,()=>move(i));
         node.disabled=done||cell!==".";node.setAttribute("aria-label","Fila "+(Math.floor(i/size)+1)+", columna "+(i%size+1)+" "+cell);grid.append(node);
       });
     }
     actions.append(ui.button("Analizar jugadas",()=>{
       if(done){hint.textContent="La partida ya terminó.";return;}
       const {moves,truncated}=analyze();
       hint.textContent="Mejor jugada: "+(Math.floor(moves[0].i/size)+1)+", "+(moves[0].i%size+1)+". "+(truncated?"Búsqueda limitada.":moves[0].score>0?"Victoria forzada.":moves[0].score<0?"Derrota forzada ante juego óptimo.":"Empate con juego óptimo.");
     }),ui.button("Jugar sugerencia",()=>{if(!done){const best=analyze().moves[0];if(best)move(best.i);}}),ui.button("Deshacer",()=>{
       const last=history.pop();if(!last)return;board=last.before;turn=last.turn;hint.textContent="Jugada deshecha.";render();
     }),ui.button("Reiniciar",()=>{board=[...layout];turn=initial;history=[];hint.textContent="";render();}));
     host.append(status,grid,actions,hint);render();
   };
}
function patterns(n,type){
   const rows=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i*n+j));
   const columns=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>j*n+i));
   const diagonal=[Array.from({length:n},(_,i)=>i*(n+1)),Array.from({length:n},(_,i)=>i*n+n-i-1)];
   return type==="Cartón completo"?[Array.from({length:n*n},(_,i)=>i)]:type==="Cuatro esquinas"?[[0,n-1,n*(n-1),n*n-1]]:[...rows,...columns,...diagonal];
}
function bingoWidget(cards,n,entries,type,hints){
   return (host,ui)=>{
     let call=0,choice=0;
     const view=ui.el("div"),status=ui.el("p","","game-display"),menu=ui.el("select");
     menu.setAttribute("aria-label","Cartón a comprobar");
     cards.forEach((_,i)=>{const entry=ui.el("option","Cartón "+(i+1));entry.value=String(i);menu.append(entry);});
     menu.onchange=()=>{choice=+menu.value;render();};
     const render=()=>{
       const called=new Set(entries.slice(0,call)),card=cards[choice],grid=ui.el("div","","game-grid bingo-grid");
       grid.style.setProperty("--columns",n);
       const ready=patterns(n,type).some(set=>set.every(i=>called.has(card[i])));
       const winners=cards.flatMap((x,i)=>patterns(n,type).some(set=>set.every(j=>called.has(x[j])))?[i+1]:[]);
       status.textContent=call?"Última llamada: "+(hints.get(entries[call-1])||entries[call-1]):"Todavía no hay llamadas";
       card.forEach(x=>{const cell=ui.el("div",x,"bingo-cell");if(called.has(x))cell.dataset.called="true";grid.append(cell);});
       view.replaceChildren(grid,ui.el("p",ready?"Este cartón cumple el patrón.":"Este cartón aún no cumple el patrón.","note"),
         ui.el("p",winners.length?"Cartones ganadores: "+winners.join(", "):"Sin cartones ganadores.","note"),
         ui.el("p",call+" de "+entries.length+" llamadas · "+[...called].map(x=>hints.get(x)||x).join(" · "),"note"));
     };
     const controls=ui.el("div","","actions");
     controls.append(ui.button("Llamar siguiente",()=>{if(call<entries.length){call++;render();}},true),ui.button("Revelar respuesta",()=>{if(call)status.textContent="Respuesta: "+entries[call-1];}),ui.button("Deshacer llamada",()=>{if(call){call--;render();}}),ui.button("Exportar llamadas",()=>ui.saveCSV("llamadas-bingo.csv",[["Número","Pista","Respuesta"],...entries.slice(0,call).map((x,i)=>[i+1,hints.get(x)||x,x])])),ui.button("Alternar presentación",()=>host.classList.toggle("game-present")));
     host.append(status,controls,menu,view);render();
   };
}
export const labs={
 "analizar-dados":{fields:{a:field("Expresión principal","4d6kh3r1+2"),b:field("Expresión alternativa","3d6+2"),target:field("Umbral que interesa alcanzar","15"),budget:advanced(field("Tiradas si se necesita simulación","20000")),seed:advanced(field("Semilla reproducible","silenos-dados"))},action:"Comparar distribuciones",run(v){
   const target=integer(v.target,"Umbral",-1000,4000),n=integer(v.budget,"Tiradas",100,100000),seed=v.seed||newSeed();
   const a=distribution(dice(v.a),n,seeded(seed+"/a")),b=v.b.trim()?distribution(dice(v.b),n,seeded(seed+"/b")):null;
   const keys=unique([...a.result.keys(),...(b?[...b.result.keys()]:[])]).sort((a,b)=>a-b);
   const chance=d=>total([...d.result].filter(([x])=>x>=target).map(x=>x[1]));
   const avg=d=>total([...d.result].map(([x,p])=>x*p));
   const confidence=d=>{
     const p=chance(d),z=1.96,den=1+z*z/n,center=(p+z*z/(2*n))/den,range=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n)/den;
     return pct(Math.max(0,center-range))+" – "+pct(Math.min(1,center+range));
   };
   return report("Probabilidades de tiradas",[["Principal ≥ "+target,pct(chance(a))],["Media principal",fmt(avg(a))],["Método",a.exact?"Exacto":"Simulación"],...(b?[["Alternativa ≥ "+target,pct(chance(b))],["Método alternativa",b.exact?"Exacto":"Simulación"]]:[])],
     [["Puntos","Principal","Alternativa"],...keys.map(x=>[x,pct(a.result.get(x)||0),b?pct(b.result.get(x)||0):"—"])],
     {chart:{caption:"Distribución de probabilidad (%)",labels:keys.map(String),series:[{name:"Principal",values:keys.map(x=>(a.result.get(x)||0)*100)},...(b?[{name:"Alternativa",values:keys.map(x=>(b.result.get(x)||0)*100)}]:[])]},notes:["rN repite una sola vez cuando el valor es igual o inferior a N.",...(!a.exact?["Intervalo aproximado del 95 % para el umbral principal: "+confidence(a)]:[]),...(b&&!b.exact?["Intervalo aproximado del 95 % para el umbral alternativo: "+confidence(b)]:[])]});
 }},
 "simular-mazos":{fields:{deck:csv("Composición del mazo","carta;cantidad;minimo\nEnergía;20;2\nExplorador;8;1\nOtros;32;0","carta, cantidad, mínimo requerido"),hand:field("Tamaño de mano inicial","7"),extra:field("Robos posteriores","2"),redraw:select("Política para volver a robar",["Volver a robar si no cumple","Volver a robar si falta toda carta objetivo"]),runs:advanced(field("Simulaciones","5000")),seed:advanced(field("Semilla","silenos-mazo"))},action:"Calcular y simular manos",run(v){
   const cards=[...keyMap(parse(v.deck,["carta","cantidad","minimo"]),"carta").values()].map(r=>({name:r.carta,count:integer(r.cantidad,"Cantidad",0,250),min:integer(r.minimo,"Mínimo",0,100)}));
   const deck=cards.flatMap((x,i)=>Array(x.count).fill(i));
   if(!deck.length||deck.length>250)throw Error("El mazo debe tener entre 1 y 250 cartas.");
   const hand=integer(v.hand,"Mano inicial",1,deck.length),extra=integer(v.extra,"Robos extra",0,deck.length-hand),runs=integer(v.runs,"Simulaciones",100,30000),rng=seeded(v.seed||newSeed());
   const probability=handProbability(cards,hand),later=handProbability(cards,hand+extra);
   let kept=0,replaced=0,success=0;
   const count=items=>{const counts=Array(cards.length).fill(0);for(const index of items)counts[index]++;return counts;};
   const pass=counts=>cards.every((x,j)=>counts[j]>=x.min);
   for(let i=0;i<runs;i++){
     let order=shuffle(deck,rng);
     const draw=count(order.slice(0,hand));
     const retry=v.redraw==="Volver a robar si no cumple"?!pass(draw):cards.every((x,j)=>x.min===0||!draw[j]);
     if(retry){order=shuffle(deck,rng);replaced++;}else kept++;
     if(pass(count(order.slice(0,hand+extra))))success++;
   }
   return report("Probabilidad de completar la mano",[["Éxito exacto en mano inicial",pct(probability)],["Éxito exacto tras robos sin cambio",pct(later)],["Éxito simulado con cambio de mano",pct(success/runs)]],
     [["Indicador","Valor"],["Cartas",deck.length],["Manos conservadas",kept],["Manos reemplazadas",replaced],["Simulaciones",runs],["Éxitos con política de cambio",success]],{notes:["Al cambiar la mano se devuelve toda la mano al mazo y se baraja de nuevo una sola vez. Las probabilidades exactas se calculan sin cambiar la mano."]});
 }},
 "equilibrar-juego-mesa":{fields:{actions:csv("Acciones del prototipo","accion;coste;seguro;maximo;probabilidad\nRecolectar;0;2;2;100\nExplorar;1;0;7;45\nConstruir;3;5;9;60","accion, coste, ganancia segura, ganancia máxima, probabilidad del máximo %"),players:field("Estrategias separadas por |","Esperada | Conservadora | Agresiva"),target:field("Puntos para ganar","30"),turns:field("Rondas máximas","20"),runs:advanced(field("Partidas por escenario","1000")),shock:advanced(field("Cambio relativo en probabilidad (%)","15")),seed:advanced(field("Semilla","silenos-prototipo"))},action:"Simular equilibrio y sensibilidad",run(v){
   const strategies=v.players.split("|").map(x=>x.trim());
   if(strategies.length<2||strategies.length>8||strategies.some(x=>!["Esperada","Conservadora","Agresiva","Aleatoria"].includes(x)))throw Error("Usa de 2 a 8 estrategias: Esperada, Conservadora, Agresiva o Aleatoria.");
   const actions=parse(v.actions,["accion","coste","seguro","maximo","probabilidad"]).map(r=>{
     const certain=number(r.seguro,"Ganancia segura",0,100000),max=number(r.maximo,"Ganancia máxima",certain,100000);
     return {name:r.accion,cost:number(r.coste,"Coste",0,100000),certain,max,prob:number(r.probabilidad,"Probabilidad",0,100)/100};
   });
   const runs=integer(v.runs,"Partidas",100,10000),target=integer(v.target,"Objetivo",1,100000),rounds=integer(v.turns,"Rondas",1,200),shock=number(v.shock,"Cambio",0,100)/100;
   if(!actions.length||actions.length>25||runs*rounds*strategies.length*actions.length>3e7)throw Error("Reduce acciones, rondas o partidas.");
   const seed=v.seed||newSeed(),scenarios=[["Base",1],["Probabilidades reducidas",1-shock],["Probabilidades aumentadas",1+shock]].map(([name,factor])=>{
     const rng=seeded(seed),wins=Array(strategies.length).fill(0),seatWins=[...wins];let turns=0;
     const adjusted=actions.map(a=>({...a,prob:Math.min(1,a.prob*factor)}));
     for(let i=0;i<runs;i++){
       const spin=i%strategies.length,positions=strategies.map((_,j)=>(j+spin)%strategies.length);
       const game=playout(adjusted,positions.map(j=>strategies[j]),rounds,target,rng);
       turns+=game.turn;
       game.winners.forEach(j=>{wins[positions[j]]+=1/game.winners.length;seatWins[j]+=1/game.winners.length;});
     }
     return {name,wins,seatWins,turns};
   });
   return report("Equilibrio del prototipo",[["Partidas por escenario",runs],["Turnos medios",fmt(scenarios[0].turns/runs,1)],["Semilla",seed]],
     [["Escenario",...strategies.map((s,i)=>s+" "+(i+1)),"Turnos medios"],...scenarios.map(x=>[x.name,...x.wins.map(n=>pct(n/runs)),fmt(x.turns/runs,1)])],
     {sections:[{title:"Ventaja por posición de salida",rows:[["Escenario",...strategies.map((_,i)=>"Posición "+(i+1))],...scenarios.map(x=>[x.name,...x.seatWins.map(n=>pct(n/runs))])]}],notes:["Se rota la posición de cada estrategia. Las victorias empatadas al alcanzar el límite se reparten. Los puntos también sirven para pagar acciones."]});
 }},
 "estrategias-por-turnos":{fields:{size:select("Tamaño de tablero",["3","4","5"]),target:field("Casillas seguidas para terminar","3"),mode:select("Regla de victoria",["Hacer línea","Evitar hacer línea"]),layout:advanced(area("Tablero inicial: . libre, # bloqueo, A o B","")),turn:advanced(select("Primer turno",["A","B"]))},action:"Abrir tablero original",run(v){
   const size=integer(v.size,"Tamaño",3,5),k=integer(v.target,"Longitud objetivo",2,size);
   const grid=v.layout.trim()?v.layout.replace(/\s+/g,"").toUpperCase():".".repeat(size*size);
   if(grid.length!==size*size||!/^[.#AB]+$/.test(grid))throw Error("El tablero inicial debe contener exactamente "+size*size+" símbolos.");
   return report("Estrategia por turnos",[["Tablero",size+" × "+size],["Patrón",k+" en línea"],["Regla",v.mode]],[],{activity:boardWidget(size,k,["A","B"],[...grid],v.turn,v.mode==="Evitar hacer línea")});
 }},
 "bingo-educativo":{fields:{entries:area("Elementos del bingo, uno por línea","Suma\nResta\nMultiplicación\nDivisión\nTriángulo\nCuadrado\nCírculo\nFracción\nDecimal\nPerímetro\nÁrea\nVolumen\nMetro\nLitro\nGramo\nSimetría\nÁngulo\nEcuación\nPotencia\nRaíz\nPrimo\nMúltiplo\nPar\nImpar\nPorcentaje\nMedia\nMediana\nModa\nEscala\nVértice",{file:true}),size:select("Tamaño",["3","4","5"],"4"),count:field("Número de cartones","6"),pattern:select("Patrón ganador",["Una línea","Cuatro esquinas","Cartón completo"]),seed:advanced(field("Semilla","silenos-bingo"))},action:"Crear cartones y abrir sorteo",run:async v=>{
   const hints=new Map();
   for(const line of lines(v.entries)){
     const [answer,...parts]=line.split("|");
     const label=answer.trim();
     if(!label||hints.has(label))throw Error("Las respuestas de bingo deben ser únicas.");
     hints.set(label,parts.join("|").trim());
   }
   const entries=[...hints.keys()],n=integer(v.size,"Tamaño",3,5),count=integer(v.count,"Cartones",1,40);
   if(entries.length<n*n||entries.length>70||entries.some(x=>x.length>180))throw Error("Introduce entre "+n*n+" y 70 elementos distintos de hasta 180 caracteres.");
   const seed=v.seed||newSeed(),rng=seeded(seed),cards=[],seen=new Set();
   for(let i=0;i<count;i++){
     let valid=false;
     for(let attempt=0;attempt<500&&!valid;attempt++){
       const row=shuffle(entries,rng).slice(0,n*n),key=JSON.stringify(row);
       if(seen.has(key))continue;
       seen.add(key);cards.push(row);valid=true;
     }
     if(!valid)throw Error("No se pudieron generar todos los cartones únicos.");
   }
   const calls=shuffle(entries,seeded(seed+"/llamadas"));
   const control=calls.map(x=>hints.get(x)?hints.get(x)+" → "+x:x);
   return report("Bingo educativo",[["Cartones únicos",count],["Elementos",entries.length],["Semilla",seed]],[],{files:[["cartones-y-control.pdf",await bingoPDF(cards,control,n,v.pattern)],jsonFile("bingo.json",{seed,n,pattern:v.pattern,cards,calls,pistas:Object.fromEntries(hints)})],activity:bingoWidget(cards,n,calls,v.pattern,hints),notes:["Para llamar con una definición u operación, escribe la entrada como Respuesta | Pista."]});
 }}
};

