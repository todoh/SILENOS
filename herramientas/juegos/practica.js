import {createEmptyCard,fsrs,Rating} from "ts-fsrs";
import {field,area,csv,select,yes,advanced,report,parse,lines,keyMap,integer,number,optional,unique,total,mean,fmt,pct,seeded,shuffle,pick,newSeed,jsonFile,readJson,hash,panelState,pairKey} from "./motor.js";
const dayOf=value=>new Date(value).toISOString().slice(0,10);
function cardsWidget(deck,identity,retention,studyLimit,backup){
  return (host,ui)=>{
    const scheduler=fsrs({request_retention:retention,enable_fuzz:false});
    const validator=x=>x?.version===1&&x.identity===identity&&Array.isArray(x.cards)&&x.cards.length===deck.length&&x.cards.every(c=>c&&Number.isFinite(+new Date(c.due))&&Number.isFinite(c.reps)&&Number.isFinite(c.stability))&&Array.isArray(x.history);
    const base={version:1,identity,cards:deck.map(()=>createEmptyCard(new Date())),history:[]};
    const store=panelState("fsrs:"+identity,base,validator);
    if(backup&&validator(backup))store.set(backup);
    if(backup&&!validator(backup))throw Error("La copia no corresponde a este mazo o está dañada.");
    const root=ui.el("div"),status=ui.el("p","","note");
    let revealed=false,currently=null,studied=new Set();
    function draw(){
      const now=new Date(),state=store.value;
      const snapshot=state.cards.map((card,i)=>({i,card,due:+new Date(card.due)}));
      const due=snapshot.filter(x=>x.due<=+now).sort((a,b)=>a.due-b.due||a.i-b.i);
      if(!due.some(x=>x.i===currently))currently=due[0]?.i??null;
      const next=predict(snapshot,now);
      root.replaceChildren(ui.el("p","Pendientes ahora: "+due.length+" · Repasadas en esta sesión: "+studied.size,"note"));
      if(currently===null||studied.size>=studyLimit){
        root.append(ui.el("p",currently===null?"No quedan tarjetas programadas en este momento.":"Has alcanzado el límite de tarjetas de esta sesión.","game-display"));
      }else{
        const q=deck[currently],card=state.cards[currently],current=ui.el("section","","game-block");
        current.append(ui.el("p",q.front,"game-display"));
        if(q.tag)current.append(ui.el("p",q.tag,"note"));
        if(!revealed)current.append(ui.button("Mostrar respuesta",()=>{revealed=true;draw();},true));
        else{
          current.append(ui.el("p",q.back,"game-answer"));
          const actions=ui.el("div","","actions");
          for(const [text,grade] of [["Otra vez",Rating.Again],["Difícil",Rating.Hard],["Bien",Rating.Good],["Fácil",Rating.Easy]]){
            const preview=scheduler.next(card,now,grade).card;
            const days=Math.max(0,Math.round((+new Date(preview.due)-+now)/86400000)),mins=Math.max(1,Math.round((+new Date(preview.due)-+now)/60000));
            actions.append(ui.button(text+" · "+(days>=1?days+" d":mins+" min"),()=>{
              const currentTime=new Date(),updated=scheduler.next(card,currentTime,grade);
              state.cards[currently]=updated.card;state.history.push([currentTime.toISOString(),currently,text,updated.card.due]);
              if(state.history.length>20000)state.history.shift();
              studied.add(currently);store.set(state);revealed=false;currently=null;status.textContent="Repaso guardado en la sesión.";draw();
            },text==="Bien"));
          }
          current.append(actions);
        }
        root.append(current);
      }
      root.append(ui.table("Carga prevista",[["Fecha","Tarjetas"],...next],"prevision-repaso.csv"));
      const tools=ui.el("div","","actions");
      tools.append(ui.button("Descargar copia del mazo y progreso",()=>ui.save("copia-fsrs.json",JSON.stringify({...state,deck},null,2))),ui.button("Descargar historial",()=>ui.saveCSV("historial-fsrs.csv",[["Revisión","Tarjeta","Nivel","Siguiente revisión"],...state.history.map(([a,i,c,d])=>[a,deck[i]?.front||i,c,new Date(d).toISOString()])])));
      root.append(tools);
    }
    function predict(snapshot,now){
      const days=new Map();
      for(const row of snapshot){const key=dayOf(Math.max(+now,row.due));days.set(key,(days.get(key)||0)+1);}
      return [...days].sort(([a],[b])=>a.localeCompare(b)).slice(0,60);
    }
    host.append(ui.el("p",store.persistent?"El progreso se guarda en el navegador.":"Para conservar el progreso, abre el editor en su propia página o descarga una copia.","note"),status,root);draw();
  };
}
const skills=["Suma y resta","Multiplicación","Fracciones","Porcentajes"];
function challenge(skill,level,rng){
  const n=()=>2+Math.floor(rng()*(level*6+5)),a=n(),b=n();
  if(skill==="Suma y resta"){
    const add=rng()<.5;
    return {prompt:a+(add?" + ":" − ")+b,solution:add?a+b:a-b,hint:add?"Suma primero las unidades y luego las decenas.":"Calcula la diferencia y conserva el signo."};
  }
  if(skill==="Multiplicación")return {prompt:a+" × "+b,solution:a*b,hint:"Descompón "+b+" en decenas y unidades."};
  if(skill==="Fracciones"){
    const d=2+Math.floor(rng()*Math.min(12,level*2+2)),e=2+Math.floor(rng()*Math.min(12,level*2+2));
    return {prompt:a+"/"+d+" + "+b+"/"+e,solution:(a*e+b*d)/(d*e),hint:"Usa "+(d*e)+" como denominador común. Responde con una fracción o un decimal."};
  }
  const fraction=pick([5,10,12.5,15,20,25,30,40,50,75],rng),base=Math.round(a*b/10)*10;
  return {prompt:fraction+" % de "+base,solution:fraction*base/100,hint:"Multiplica "+base+" por "+fraction+" y divide entre 100."};
}
function numericAnswer(raw){
  const s=raw.trim().replace(",",".");
  if(/^[-+]?\d+(?:\.\d+)?\/[-+]?\d+(?:\.\d+)?$/.test(s)){
    const [a,b]=s.split("/").map(Number);return a/b;
  }
  return /^[-+]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(s)?Number(s):NaN;
}
function mentalWidget(topic,count,level,seed){
  return (host,ui)=>{
    const rng=seeded(seed),selected=topic==="Mezclar habilidades"?skills:[topic],records=[];
    const stats=Object.fromEntries(selected.map(s=>[s,{correct:0,total:0,level,streak:0}]));
    const work=ui.el("div"),status=ui.el("p","","note");
    let mistakes=[],lastSkill=null;
    function next(){
      if(records.length>=count){
        work.replaceChildren(ui.el("p","Sesión completada: "+records.filter(x=>x[3]==="Correcta").length+" / "+count,"game-display"),
          ui.table("Progreso por habilidad",[["Habilidad","Aciertos","Intentos","Nivel final"],...Object.entries(stats).map(([skill,x])=>[skill,x.correct,x.total,x.level])],"habilidades-calculo.csv"),
          ui.table("Ejercicios realizados",[["Habilidad","Ejercicio","Respuesta","Resultado","Segundos","Solución"],...records],"sesion-calculo.csv"));return;
      }
      const selectedSkill=mistakes.length&&records.length%3===0?mistakes.shift():pick(selected.filter(s=>s!==lastSkill).length?selected.filter(s=>s!==lastSkill):selected,rng);
      lastSkill=selectedSkill;const skill=stats[selectedSkill],exercise=challenge(selectedSkill,skill.level,rng),start=performance.now();
      work.replaceChildren(ui.el("p","Ejercicio "+(records.length+1)+" de "+count+" · "+selectedSkill+" · Nivel "+skill.level,"note"),ui.el("p",exercise.prompt,"game-display"));
      const input=ui.el("input"),note=ui.el("p","","note"),actions=ui.el("div","","actions");
      input.inputMode="decimal";input.setAttribute("aria-label","Respuesta al ejercicio");
      let settled=false;
      function verify(){
        if(settled)return;
        const actual=numericAnswer(input.value);
        if(!Number.isFinite(actual)){note.textContent="Introduce un número o una fracción válida.";return;}
        const real=exercise.solution,good=Math.abs(actual-real)<=Math.max(.0005,Math.abs(real)*1e-10),seconds=(performance.now()-start)/1000;
        settled=true;input.disabled=true;
        records.push([selectedSkill,exercise.prompt,input.value,good?"Correcta":"Incorrecta",fmt(seconds,1),fmt(real,6)]);
        skill.total++;
        if(good){skill.correct++;skill.streak++;if(skill.streak>=3&&seconds<18){skill.level=Math.min(8,skill.level+1);skill.streak=0;}}
        else{skill.level=Math.max(1,skill.level-1);skill.streak=0;mistakes.push(selectedSkill);}
        status.textContent=good?"Correcto.":"Resultado: "+fmt(real,6).replace(/\.?0+$/,"")+".";
        actions.replaceChildren(ui.button("Siguiente ejercicio",next,true));
      }
      input.onkeydown=e=>{if(e.key==="Enter")verify();};
      actions.append(ui.button("Comprobar respuesta",verify,true),ui.button("Ver pista",()=>{note.textContent=exercise.hint;}));
      work.append(input,actions,note);input.focus();
    }
    host.append(work,status);next();
  };
}
const gates={INPUT:0,BUF:1,NOT:1,AND:2,OR:2,XOR:2,NAND:2,NOR:2,XNOR:2,DFF:1};
function circuit(source){
  const nodes=keyMap(parse(source,["id","tipo","a","b"]),"id");
  if(!nodes.size||nodes.size>80)throw Error("Introduce entre 1 y 80 nodos.");
  for(const node of nodes.values()){
    const type=node.tipo.toUpperCase();node.type=type;
    if(!Object.hasOwn(gates,type))throw Error("Tipo de puerta no reconocido: "+type+".");
    if(gates[type]>0&&!nodes.has(node.a)||gates[type]>1&&!nodes.has(node.b))throw Error("Referencia de entrada ausente en "+node.id+".");
  }
  const pins=[...nodes.values()].filter(x=>x.type==="INPUT").map(x=>x.id),registers=[...nodes.values()].filter(x=>x.type==="DFF").map(x=>x.id);
  if(pins.length>10||registers.length>10)throw Error("El máximo es de 10 entradas y 10 biestables.");
  function run(assignment,state){
    const memo=new Map(),active=new Set();
    function get(id){
      if(memo.has(id))return memo.get(id);
      if(active.has(id))throw Error("Ciclo combinacional en "+id+". Inserta un DFF para separar estados.");
      const row=nodes.get(id);active.add(id);
      let value;
      if(row.type==="INPUT")value=assignment[id]||0;
      else if(row.type==="DFF")value=state[id]||0;
      else{
        const a=get(row.a),b=gates[row.type]>1?get(row.b):0;
        value={BUF:a,NOT:1-a,AND:a&b,OR:a|b,XOR:a^b,NAND:1-(a&b),NOR:1-(a|b),XNOR:1-(a^b)}[row.type];
      }
      active.delete(id);memo.set(id,value);return value;
    }
    for(const id of nodes.keys())get(id);
    return {values:memo,next:Object.fromEntries(registers.map(id=>[id,get(nodes.get(id).a)]))};
  }
  run({},{});
  return {nodes,pins,registers,run};
}
function logicWidget(c,pins,outputs){
  return (host,ui)=>{
    const assignment=Object.fromEntries(pins.map(x=>[x,0]));
    let registers=Object.fromEntries(c.registers.map(x=>[x,0])),cycle=0;
    const inputs=ui.el("fieldset"),result=ui.el("div"),actions=ui.el("div","","actions");
    inputs.append(ui.el("legend","Entradas del circuito"));
    pins.forEach(pin=>{
      const choice=ui.el("label",pin,"game-choice"),cb=ui.el("input");cb.type="checkbox";
      cb.onchange=()=>{assignment[pin]=cb.checked?1:0;sync();};choice.prepend(cb);inputs.append(choice);
    });
    function sync(){
      const current=c.run(assignment,registers);
      result.replaceChildren(ui.el("p","Ciclo "+cycle+" · "+outputs.map(k=>k+" = "+current.values.get(k)).join(" · "),"game-display"),
        ui.table("Señales y siguiente estado",[["Nodo","Valor","Próximo flanco"],...[...current.values].map(([id,value])=>[id,value,current.next[id]??"—"])],"senales.csv"));
    }
    actions.append(ui.button("Avanzar un ciclo",()=>{registers=c.run(assignment,registers).next;cycle++;sync();},true),ui.button("Reiniciar biestables",()=>{
      registers=Object.fromEntries(c.registers.map(x=>[x,0]));cycle=0;sync();
    }));
    host.append(inputs,actions,result);sync();
  };
}
const textExample="El grupo plantó seis semillas en seis macetas iguales. Tres macetas quedaron junto a una ventana y las demás en un lugar con luz indirecta.\nTodas recibieron la misma cantidad de agua y se midieron cada dos días.\nAl terminar, las plantas junto a la ventana eran, en promedio, dos centímetros más altas. El grupo decidió repetir la prueba con más plantas.";
const readingQuestions=JSON.stringify([
  {id:"q1",tipo:"Literal",pregunta:"¿Cuántas macetas quedaron junto a la ventana?",opciones:["Dos","Tres","Seis"],correcta:1,evidencia:[1],explicacion:"El primer fragmento indica que tres quedaron junto a la ventana."},
  {id:"q2",tipo:"Inferencia",pregunta:"¿Qué variable mantuvo constante el grupo?",opciones:["Cantidad de luz","Altura inicial","Cantidad de agua"],correcta:2,evidencia:[2],explicacion:"Todas recibieron la misma cantidad de agua."},
  {id:"q3",tipo:"Vocabulario",pregunta:"¿Qué indica «en promedio» en este contexto?",opciones:["Una diferencia de la media","La altura de una sola planta","Que todas crecieron igual"],correcta:0,evidencia:[3],explicacion:"La comparación resume la media de cada grupo."}
],null,2);
function readingWidget(passage,questions){
  return (host,ui)=>{
    const text=ui.el("ol","","passage"),form=ui.el("div"),summary=ui.el("p","","game-display");
    passage.forEach(x=>text.append(ui.el("li",x)));
    const selections=new Map(),evidence=new Map(),reasoning=new Map(),manual=new Map();
    for(const q of questions){
      const group=ui.el("fieldset"),options=ui.el("select"),selector=ui.el("select");
      group.append(ui.el("legend",q.pregunta));
      options.setAttribute("aria-label","Respuesta: "+q.id);selector.setAttribute("aria-label","Evidencia: "+q.id);
      for(const [input,defaultText] of [[options,"Selecciona una respuesta"],[selector,"Selecciona un fragmento"]]){
        const empty=ui.el("option",defaultText);empty.value="";input.append(empty);
      }
      q.opciones.forEach((value,i)=>{const entry=ui.el("option",value);entry.value=String(i);options.append(entry);});
      passage.forEach((value,i)=>{const entry=ui.el("option",(i+1)+". "+value.slice(0,105));entry.value=String(i+1);selector.append(entry);});
      options.onchange=()=>{selections.set(q.id,options.value);};selector.onchange=()=>{evidence.set(q.id,selector.value);};
      const justification=ui.el("textarea");justification.rows=2;justification.placeholder="Explica cómo el fragmento apoya tu respuesta";justification.setAttribute("aria-label","Justificación: "+q.id);
      justification.oninput=()=>reasoning.set(q.id,justification.value);
      const rubric=ui.el("details","","advanced"),score=ui.el("select");
      rubric.append(ui.el("summary","Rúbrica de revisión manual"),ui.el("p","2 · Cita un fragmento pertinente y explica su relación con la respuesta. 1 · Elige un fragmento pertinente con explicación parcial. 0 · La justificación no sustenta la respuesta.","note"));
      for(const value of ["Sin revisar","0","1","2"]){const option=ui.el("option",value);option.value=value;score.append(option);}
      score.setAttribute("aria-label","Puntuación manual de la evidencia: "+q.id);score.onchange=()=>manual.set(q.id,score.value);rubric.append(score);
      group.append(ui.el("p",q.tipo,"note"),options,selector,justification,rubric);form.append(group);
    }
    form.append(ui.button("Revisar comprensión y evidencia",()=>{
      let good=0,both=0;
      const result=questions.map(q=>{
        const choice=selections.get(q.id),chosen=evidence.get(q.id),answer=choice!==""&&choice!==undefined&&+choice===q.correcta;
        const supported=chosen&&q.evidencia.includes(+chosen);
        if(answer)good++;if(answer&&supported)both++;
        return [q.id,q.tipo,answer?"Correcta":"Revisar",supported?"Fragmento pertinente":"Evidencia insuficiente",reasoning.get(q.id)||"",manual.get(q.id)||"Sin revisar",q.explicacion||""];
      });
      summary.textContent=good+" respuestas correctas · "+both+" correctas con evidencia";
      host.querySelector(".reading-result")?.remove();
      const review=ui.el("div","","reading-result");review.append(ui.table("Revisión por pregunta",[["ID","Tipo","Respuesta","Evidencia","Justificación","Rúbrica","Explicación"],...result],"comprension.csv"));host.append(review);
    },true));
    host.append(ui.el("h3","Texto de lectura"),text,form,summary);
  };
}
const codeExample="function solve(numbers) {\n  return numbers.reduce((sum, n) => sum + n, 0);\n}";
const testsExample=JSON.stringify([{id:"suma",args:[[1,2,3]],esperado:6,visible:true},{id:"vacío",args:[[]],esperado:0,visible:true},{id:"negativos",args:[[-4,3,-2]],esperado:-3,visible:false}],null,2);
function normalJSON(value){
  if(Array.isArray(value))return value.map(normalJSON);
  if(value&&typeof value==="object")return Object.fromEntries(Object.keys(value).sort().map(k=>[k,normalJSON(value[k])]));
  return value;
}
function runner(code,test,limit,tasks){
  return new Promise(resolve=>{
    const token=newSeed();
    const program='"use strict"; const send=postMessage.bind(self); self.addEventListener("message",async({data})=>{try {const result=await (function(){\n'+code+'\n; if(typeof solve!=="function") throw Error("Define una función solve."); return solve;})()(...data.args); const encoded=JSON.stringify(result); if(encoded===undefined) throw Error("La función debe devolver un valor JSON."); if(encoded.length>150000) throw Error("Salida demasiado larga."); send({token:data.token,value:encoded}); } catch(error){send({token:data.token,error:String(error.message||error).slice(0,300)});}});';
    const url=URL.createObjectURL(new Blob([program],{type:"text/javascript"}));
    let worker;
    try{worker=new Worker(url);}catch(error){URL.revokeObjectURL(url);resolve({error:error.message});return;}
    const timer=setTimeout(()=>complete({error:"Se agotó el tiempo de ejecución."}),limit);
    const cancel=()=>complete({error:"Sesión interrumpida."});
    function complete(data){
      clearTimeout(timer);worker.terminate();URL.revokeObjectURL(url);tasks.delete(cancel);resolve(data);
    }
    tasks.add(cancel);
    worker.addEventListener("message",({data})=>{if(data?.token===token)complete(data);});
    worker.addEventListener("error",event=>{event.preventDefault();complete({error:event.message||"Error de sintaxis o ejecución."});});
    worker.postMessage({token,args:test.args});
  });
}
function codingWidget(v,tests,timeout){
  return (host,ui)=>{
    const code=ui.el("textarea","","code-input");code.rows=10;code.value=v.code;code.spellcheck=false;code.setAttribute("aria-label","Código JavaScript del reto");
    const result=ui.el("div"),notice=ui.el("p","","note");let revision=0;
    const input=ui.el("div","","actions"),tasks=new Set();
    function cancel(){
      revision++;for(const stop of [...tasks])stop();
    }
    async function run(include){
      cancel();const runId=revision;
      if(code.value.length>40000){notice.textContent="Limita el código a 40 000 caracteres.";return;}
      const selected=tests.filter(x=>include||x.visible!==false),rows=[],started=performance.now(),source=code.value;
      if(!selected.length){notice.textContent="No hay pruebas visibles.";return;}
      for(let i=0;i<selected.length;i++){
        if(runId!==revision)return;
        const test=selected[i];notice.textContent="Prueba "+(i+1)+" de "+selected.length+"…";
        const outcome=await runner(source,test,timeout,tasks);
        if(runId!==revision)return;
        let correct=false;
        if(!outcome.error)try{correct=JSON.stringify(normalJSON(JSON.parse(outcome.value)))===JSON.stringify(normalJSON(test.esperado));}catch{}
        rows.push([test.id,correct?"Correcta":"Revisar",test.visible===false?"Caso de evaluación":JSON.stringify(test.args),test.visible===false?"Resultado reservado":JSON.stringify(test.esperado),outcome.error|| (test.visible===false?"—":outcome.value)]);
      }
      if(runId!==revision)return;
      notice.textContent=rows.filter(x=>x[1]==="Correcta").length+" de "+rows.length+" correctas · "+Math.round(performance.now()-started)+" ms";
      result.replaceChildren(ui.table("Resultado de pruebas",[["Caso","Resultado","Entrada","Esperado","Obtenido o error"],...rows],"pruebas-programacion.csv"));
    }
    input.append(ui.button("Ejecutar pruebas visibles",()=>run(false),true),ui.button("Evaluar todos los casos",()=>run(true)),ui.button("Detener",()=>{cancel();notice.textContent="Ejecución detenida.";}));
    host.append(ui.el("p",v.prompt,"note"),code,input,notice,result);
    ui.cleanup(cancel);
  };
}
export const practice={
 "tarjetas-fsrs":{fields:{deck:csv("Mazo de tarjetas","frente;reverso;etiqueta\n¿Símbolo del sodio?;Na;Química\n¿Qué mide un termómetro?;La temperatura;Ciencia\n¿Capital de Portugal?;Lisboa;Geografía\n¿Qué es un número primo?;Tiene exactamente dos divisores positivos;Matemáticas","frente, reverso, etiqueta opcional"),retention:field("Retención objetivo (%)","90"),limit:field("Tarjetas por sesión","20"),backup:advanced(area("Copia JSON del progreso (opcional)","",{file:true}))},action:"Iniciar repaso FSRS",run:async v=>{
   const backup=v.backup.trim()?readJson(v.backup):null;
   const source=v.deck.trim()?parse(v.deck,["frente","reverso"]).map(x=>({front:x.frente,back:x.reverso,tag:x.etiqueta||""})):backup?.deck;
   if(!Array.isArray(source)||!source.length||source.length>1500||source.some(x=>!x.front||!x.back))throw Error("Introduce un mazo de 1 a 1500 tarjetas.");
   const identity=await hash(JSON.stringify(source));
   const retention=number(v.retention,"Retención",75,99)/100,limit=integer(v.limit,"Tarjetas por sesión",1,1500);
   return report("Repaso con FSRS",[["Tarjetas",source.length],["Retención objetivo",pct(retention)]],[],{activity:cardsWidget(source,identity,retention,limit,backup)});
 }},
 "calculo-mental-adaptativo":{fields:{topic:select("Habilidad",["Mezclar habilidades",...skills]),count:field("Ejercicios de la sesión","10"),level:field("Nivel inicial de 1 a 8","2"),seed:advanced(field("Semilla opcional",""))},action:"Empezar práctica",run(v){
   const count=integer(v.count,"Ejercicios",1,100),level=integer(v.level,"Nivel",1,8);
   return report("Entrenador de cálculo mental",[["Ejercicios",count],["Nivel inicial",level]],[],{activity:mentalWidget(v.topic,count,level,v.seed||newSeed())});
 }},
 "laboratorio-logica-digital":{fields:{source:csv("Circuito de puertas","id;tipo;a;b\nA;INPUT;;\nB;INPUT;;\nS;XOR;A;B\nC;AND;A;B\nQ;DFF;S;","id, tipo, a, b. Tipos INPUT, BUF, NOT, AND, OR, XOR, NAND, NOR, XNOR, DFF"),outputs:field("Salidas separadas por |","S | C | Q"),compare:advanced(csv("Circuito alternativo opcional","","id, tipo, a, b. Debe usar las mismas entradas y salidas."))},action:"Simular circuito y tabla de verdad",run(v){
   const base=circuit(v.source),outputs=v.outputs.split("|").map(x=>x.trim()).filter(Boolean);
   if(!outputs.length||outputs.some(x=>!base.nodes.has(x)))throw Error("Introduce salidas válidas del circuito.");
   const alt=v.compare.trim()?circuit(v.compare):null;
   if(alt&&(base.pins.length!==alt.pins.length||base.pins.some(x=>!alt.pins.includes(x))||outputs.some(x=>!alt.nodes.has(x))))throw Error("Los circuitos deben compartir entradas y salidas indicadas.");
   const numeric=base.pins,compareStates=alt&&base.registers.length===alt.registers.length&&base.registers.every(x=>alt.registers.includes(x));
   const pins=[...numeric,...base.registers];
   if(pins.length>10)throw Error("Limita a 10 señales la suma de entradas y biestables para generar la tabla.");
   const rows=[],differences=[];
   for(let i=0;i<2**pins.length;i++){
     const bit=Object.fromEntries(pins.map((x,j)=>[x,(i>>(pins.length-j-1))&1]));
     const result=base.run(bit,bit),alternative=alt&&compareStates?alt.run(bit,bit):null;
     const provided=outputs.map(x=>result.values.get(x)),next=base.registers.map(x=>result.next[x]);
     const equal=!alternative||outputs.every(x=>result.values.get(x)===alternative.values.get(x))&&base.registers.every(x=>result.next[x]===alternative.next[x]);
     if(!equal)differences.push(i);
     rows.push([...pins.map(x=>bit[x]),...provided,...next,...(alt?[alternative?(equal?"Sí":"No"):"Modelo de estado distinto"]:[])]);
   }
   const first=differences[0];
   return report("Circuito lógico",[["Entradas",base.pins.length],["Biestables",base.registers.length],["Combinaciones",rows.length],...(alt?[["Equivalencia",!compareStates?"Estados distintos":differences.length?"No · primera diferencia: "+rows[first].slice(0,pins.length).join(""):"Sí"]]:[])],
     [[...numeric,...base.registers.map(x=>x+" previo"),...outputs,...base.registers.map(x=>x+" siguiente"),...(alt?["Igual al alternativo"]:[])],...rows],{activity:logicWidget(base,numeric,outputs),notes:["La tabla evalúa combinaciones de entrada y del estado previo. Los biestables DFF se actualizan juntos al avanzar un ciclo."]});
 }},
 "comprension-lectora":{fields:{text:area("Texto separado en fragmentos, uno por línea",textExample,{file:true}),questions:area("Preguntas JSON con evidencia",readingQuestions,{file:true,help:"Incluye id, tipo, pregunta, opciones, correcta (índice desde cero), evidencia (fragmentos desde uno) y explicación."})},action:"Abrir actividad de comprensión",run(v){
   const passage=lines(v.text),questions=readJson(v.questions);
   if(!passage.length||passage.length>60||!Array.isArray(questions)||!questions.length||questions.length>50)throw Error("Introduce entre 1 y 60 fragmentos y hasta 50 preguntas.");
   keyMap(questions,"id");
   for(const q of questions)if(typeof q.pregunta!=="string"||!Array.isArray(q.opciones)||q.opciones.length<2||!Number.isInteger(q.correcta)||q.correcta<0||q.correcta>=q.opciones.length||!Array.isArray(q.evidencia)||!q.evidencia.length||q.evidencia.some(x=>!Number.isInteger(x)||x<1||x>passage.length))throw Error("Pregunta, índice o evidencia inválidos en "+q.id+".");
   return report("Comprensión con evidencias",[["Fragmentos",passage.length],["Preguntas",questions.length]],[],{activity:readingWidget(passage,questions),files:[jsonFile("lectura-y-preguntas.json",{passage,questions})]});
 }},
 "retos-programacion":{fields:{prompt:area("Enunciado del reto","Escribe solve(numbers) para devolver la suma de una lista de números. Para una lista vacía, devuelve 0."),code:area("Código JavaScript inicial",codeExample,{file:true}),tests:area("Casos de prueba JSON",testsExample,{file:true,help:"Cada caso necesita id, args (array), esperado (valor JSON) y visible opcional."}),timeout:advanced(field("Tiempo máximo por caso (ms)","500"))},action:"Abrir evaluador de JavaScript",run(v){
   const tests=readJson(v.tests),timeout=integer(v.timeout,"Tiempo máximo",100,2000);
   if(!Array.isArray(tests)||!tests.length||tests.length>40||tests.some(x=>!x?.id||!Array.isArray(x.args)||!Object.hasOwn(x,"esperado")))throw Error("Define entre 1 y 40 objetos de prueba válidos.");
   keyMap(tests,"id");
   return report("Reto de JavaScript",[["Casos de prueba",tests.length],["Casos visibles",tests.filter(x=>x.visible!==false).length],["Límite por caso",timeout+" ms"]],[],{activity:codingWidget(v,tests,timeout),notes:["Los casos de evaluación se ocultan en el resultado. Este editor local está orientado a practicar con datos de prueba."]});
 }}
};

