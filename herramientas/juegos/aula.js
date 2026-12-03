import {zipSync} from "fflate";
import {field,area,csv,select,yes,advanced,report,parse,lines,keyMap,grouped,integer,number,optional,unique,total,mean,fmt,pct,seeded,shuffle,pick,newSeed,jsonFile,readJson,esc,enc} from "./motor.js";
import {sheetPDF} from "./pdf.js";
const questions="id;tema;nivel;pregunta;a;b;c;correcta;puntos\nM1;Cálculo;Básico;¿Cuánto es 7 × 8?;54;56;58;B;1\nM2;Cálculo;Básico;¿Cuánto es 6 × 9?;54;56;63;A;1\nM3;Cálculo;Básico;¿Cuánto es 9 × 9?;72;81;90;B;1\nL1;Lengua;Medio;¿Cuál es un adjetivo?;correr;verde;árbol;B;2\nL2;Lengua;Medio;¿Qué palabra es un verbo?;mesa;suave;leer;C;2\nL3;Lengua;Medio;¿Cuál es un sustantivo?;saltar;cuaderno;rápido;B;2";
function parseQuestions(value){
  return [...keyMap(parse(value,["id","tema","nivel","pregunta","a","b","c","correcta","puntos"]),"id").values()].map(row=>{
    const options=[row.a,row.b,row.c,row.d].filter(x=>x);
    const answer=row.correcta.toUpperCase().charCodeAt(0)-65;
    if(!row.pregunta||options.length<2||new Set(options).size!==options.length||!/^[A-D]$/i.test(row.correcta)||!([row.a,row.b,row.c,row.d][answer]))throw Error("Pregunta u opciones inválidas en "+row.id+".");
    const correct=[row.a,row.b,row.c,row.d][answer];
    return {id:row.id,theme:row.tema,level:row.nivel,question:row.pregunta,options,correct,points:number(row.puntos,"Puntos",.01,100)};
  });
}
function mixExam(chosen,rng){
  return shuffle(chosen,rng).map(q=>({...q,options:shuffle(q.options,rng)}));
}
function questionZIP(variants){
  const files={},resources=[];
  variants.forEach((variant,i)=>variant.forEach((q,j)=>{
    const id="v"+(i+1)+"_p"+(j+1),path="items/"+id+".xml",correct="O"+q.options.indexOf(q.correct);
    const options=q.options.map((o,k)=>'<simpleChoice identifier="O'+k+'">'+esc(o)+'</simpleChoice>').join("");
    const xml='<?xml version="1.0" encoding="UTF-8"?><assessmentItem xmlns="http://www.imsglobal.org/xsd/imsqti_v2p1" identifier="'+id+'" title="'+esc(q.question)+'" adaptive="false" timeDependent="false"><responseDeclaration identifier="RESPONSE" cardinality="single" baseType="identifier"><correctResponse><value>'+correct+'</value></correctResponse><mapping defaultValue="0"><mapEntry mapKey="'+correct+'" mappedValue="'+q.points+'"/></mapping></responseDeclaration><outcomeDeclaration identifier="SCORE" cardinality="single" baseType="float"><defaultValue><value>0</value></defaultValue></outcomeDeclaration><itemBody><choiceInteraction responseIdentifier="RESPONSE" shuffle="false" maxChoices="1"><prompt>'+esc(q.question)+'</prompt>'+options+'</choiceInteraction></itemBody><responseProcessing template="http://www.imsglobal.org/question/qti_v2p1/rptemplates/map_response"/></assessmentItem>';
    files[path]=enc(xml);
    resources.push('<resource identifier="'+id+'" type="imsqti_item_xmlv2p1" href="'+path+'"><file href="'+path+'"/></resource>');
  }));
  files["imsmanifest.xml"]=enc('<?xml version="1.0" encoding="UTF-8"?><manifest xmlns="http://www.imsglobal.org/xsd/imscp_v1p1" identifier="silenos-banco"><organizations/><resources>'+resources.join("")+'</resources></manifest>');
  return zipSync(files);
}
function examActivity(variants){
  return (host,ui)=>{
    const select=ui.el("select"),body=ui.el("div"),status=ui.el("p","","game-display");
    select.setAttribute("aria-label","Variante del examen");
    variants.forEach((_,i)=>{const option=ui.el("option","Versión "+(i+1));option.value=String(i);select.append(option);});
    function render(){
      const qs=variants[+select.value],answers=new Array(qs.length);
      body.replaceChildren();status.textContent="Responde y comprueba el resultado.";
      qs.forEach((q,i)=>{
        const set=ui.el("fieldset");set.append(ui.el("legend",(i+1)+". "+q.question));
        q.options.forEach((text,j)=>{
          const label=ui.el("label",text,"game-choice"),input=ui.el("input");
          input.type="radio";input.name="q"+i;input.value=String(j);
          input.onchange=()=>{answers[i]=text;};label.prepend(input);set.append(label);
        });
        body.append(set);
      });
      body.append(ui.button("Corregir ejercicio",()=>{
        const points=total(qs.map((q,i)=>answers[i]===q.correct?q.points:0));
        status.textContent=fmt(points)+"/"+fmt(total(qs.map(x=>x.points)))+" puntos · "+answers.filter(Boolean).length+" respuestas";
        const detail=[["Pregunta","Respuesta","Solución"],...qs.map((q,i)=>[q.id,answers[i]||"Sin responder",q.correct])];
        body.querySelector(".exam-feedback")?.remove();
        const correction=ui.el("div","","exam-feedback");correction.append(ui.table("Corrección",detail,"correccion-examen.csv"));body.append(correction);
      },true));
    }
    select.onchange=render;host.append(select,status,body);render();
  };
}
function itemAnalysis(v){
  const keys=keyMap(parse(v.keys,["id","correcta","tema","puntos"]),"id");
  const sessions=keyMap(parse(v.responses,["alumno",...keys.keys()]),"alumno");
  if(!keys.size||!sessions.size||sessions.size*keys.size>250000)throw Error("Introduce una clave de respuestas y hasta 250 000 celdas de evaluación.");
  const weights=new Map([...keys].map(([key,q])=>[key,{answer:q.correcta.trim().toUpperCase(),theme:q.tema,points:number(q.puntos,"Puntos",.01,100)}]));
  const scores=[...sessions.values()].map(s=>{
    const results=new Map([...weights].map(([id,k])=>[id,(s[id]||"").toUpperCase()===k.answer?k.points:0]));
    return {name:s.alumno,answers:s,results,total:total([...results.values()])};
  });
  const count=scores.length,n=Math.max(1,Math.floor(count*.27));
  const rows=[...weights].map(([id,key])=>{
    const order=[...scores].sort((a,b)=>(b.total-b.results.get(id))-(a.total-a.results.get(id)));
    const block=order.slice(0,n).every(x=>x.total-x.results.get(id)===order.at(-1).total-order.at(-1).results.get(id));
    const high=mean(order.slice(0,n).map(x=>x.results.get(id)/key.points)),low=mean(order.slice(-n).map(x=>x.results.get(id)/key.points));
    const histogram=grouped(scores,x=>x.answers[id]?.toUpperCase()||"(sin responder)");
    return [id,key.theme,pct(mean(scores.map(x=>x.results.get(id)/key.points))),count<4||block?"—":fmt(high-low),histogram.get("(sin responder)")?.length||0,[...histogram].map(([k,x])=>k+": "+x.length).join(" · ")];
  });
  const themes=[...grouped([...weights],([,k])=>k.theme)].map(([theme,items])=>[theme,items.length,pct(total(items.map(([id,k])=>mean(scores.map(x=>x.results.get(id)/k.points))))/items.length)]);
  return report("Análisis de preguntas",[["Participantes",count],["Ítems",keys.size],["Puntuación media",fmt(mean(scores.map(x=>x.total)))],["Máximo posible",fmt(total([...weights.values()].map(x=>x.points)))]],
    [["Ítem","Tema","Acierto","Discriminación alto menos bajo","Omisiones","Respuestas"],...rows],{sections:[{title:"Resultados por tema",rows:[["Tema","Preguntas","Tasa media de acierto"],...themes]}],notes:["Los grupos de discriminación se forman con la puntuación del resto del examen. Con grupos pequeños o puntuaciones empatadas, interpreta el índice con cautela."]});
}
function assessRubric(v){
  const criteria=[...keyMap(parse(v.criteria,["criterio","peso","maximo","descripcion"]),"criterio").values()].map(x=>({...x,weight:number(x.peso,"Peso",.01,1000),max:number(x.maximo,"Máximo",.01,100)}));
  const weights=total(criteria.map(x=>x.weight)),index=new Map(criteria.map(x=>[x.criterio,x]));
  const scale=new Map();
  if(v.levels.trim())for(const row of parse(v.levels,["criterio","nivel","descripcion"])){
    const criterion=index.get(row.criterio);
    if(!criterion)throw Error("Nivel para un criterio desconocido: "+row.criterio+".");
    const number_=number(row.nivel,"Nivel",0,criterion.max);
    if(!scale.has(row.criterio))scale.set(row.criterio,new Map());
    if(scale.get(row.criterio).has(number_))throw Error("Hay un nivel duplicado en "+row.criterio+".");
    scale.get(row.criterio).set(number_,row.descripcion);
  }
  const marks=parse(v.marks,["entrega","evaluador","criterio","nivel","comentario"]),used=new Set();
  for(const row of marks){
    if(!row.entrega||!row.evaluador)throw Error("Cada evaluación necesita entrega y evaluador.");
    const k=JSON.stringify([row.entrega,row.evaluador,row.criterio]);
    if(used.has(k)||!index.has(row.criterio))throw Error("Criterio desconocido o evaluado dos veces.");
    used.add(k);row.score=number(row.nivel,"Nivel",0,index.get(row.criterio).max);
    if(scale.has(row.criterio)&&!scale.get(row.criterio).has(row.score))throw Error("Nivel sin descriptor para "+row.criterio+": "+row.score+".");
  }
  if(!criteria.length||!marks.length)throw Error("Introduce criterios y evaluaciones.");
  const threshold=number(v.threshold,"Umbral",0,100),summary=[],disagreements=[],all=[];
  for(const [id,rows] of grouped(marks,x=>x.entrega)){
    const evaluators=grouped(rows,x=>x.evaluador);
    const results=[...evaluators].map(([name,data])=>{
      const score=total(data.map(x=>x.score/index.get(x.criterio).max*index.get(x.criterio).weight));
      return [name,data.length===criteria.length?score/weights*100:null];
    });
    const good=results.filter(x=>x[1]!==null),average=good.length?mean(good.map(x=>x[1])):null;
    summary.push([id,[...evaluators.keys()].join(" · "),good.length,average===null?"Incompleta":fmt(average)]);
    for(const criterion of criteria){
      const items=rows.filter(x=>x.criterio===criterion.criterio);
      if(items.length>1){
        const values=items.map(x=>x.score/criterion.max*100),difference=Math.max(...values)-Math.min(...values);
        if(difference>=threshold)disagreements.push([id,criterion.criterio,fmt(difference),items.map(x=>x.evaluador+": "+x.score).join(" · ")]);
      }
    }
    all.push(...rows.map(x=>[x.entrega,x.evaluador,x.criterio,x.score,index.get(x.criterio).max,scale.get(x.criterio)?.get(x.score)||index.get(x.criterio).descripcion,x.comentario]));
  }
  return report("Rúbrica y moderación",[["Criterios",criteria.length],["Entregas",summary.length],["Discrepancias",disagreements.length]],
    [["Entrega","Evaluadores","Evaluaciones completas","Nota media / 100"],...summary],{sections:[{title:"Discrepancias por criterio",rows:[["Entrega","Criterio","Diferencia en puntos porcentuales","Niveles"],...disagreements]},{title:"Desglose y comentarios",rows:[["Entrega","Evaluador","Criterio","Nivel","Máximo","Descriptor","Comentario"],...all]}],notes:["La media incluye las evaluaciones completas. Los pesos se normalizan al total de los criterios."]});
}
function compileExpression(source){
  const tokens=source.match(/\d+(?:\.\d+)?|[A-Za-z_][A-Za-z_0-9]*|[+\-*\/%^()]|[^\s]/g)||[];
  if(tokens.length>100)throw Error("La expresión es demasiado larga.");
  let i=0;
  function primary(){
    const t=tokens[i++];
    if(t==="+")return binary(3);
    if(t==="-"){const operand=binary(3);return vars=>-operand(vars);}
    if(t==="("){const expr=binary(0);if(tokens[i++]!==")")throw Error("Falta cerrar un paréntesis.");return expr;}
    if(/^\d+(?:\.\d+)?$/.test(t||""))return ()=>+t;
    if(/^[A-Za-z_][A-Za-z_0-9]*$/.test(t||""))return vars=>{if(!Object.hasOwn(vars,t))throw Error("Variable desconocida: "+t+".");return vars[t];};
    throw Error("Expresión no válida en «"+source+"».");
  }
  const ops={"+":[1,(a,b)=>a+b],"-":[1,(a,b)=>a-b],"*":[2,(a,b)=>a*b],"/":[2,(a,b)=>a/b],"%":[2,(a,b)=>a%b],"^":[3,(a,b)=>a**b]};
  function binary(level){
    let out=primary();
    while(Object.hasOwn(ops,tokens[i])&&ops[tokens[i]][0]>=level){
      const sign=tokens[i++],[p,f]=ops[sign],left=out,right=binary(p+(sign==="^"?0:1));
      out=vars=>f(left(vars),right(vars));
    }
    return out;
  }
  const fn=binary(0);
  if(i!==tokens.length)throw Error("No se pudo interpretar «"+source+"».");
  return vars=>fn(vars);
}
function constraints(raw){
  const ops={"=":(a,b)=>a===b,"==":(a,b)=>a===b,"!=":(a,b)=>a!==b,"<":(a,b)=>a<b,"<=":(a,b)=>a<=b,">":(a,b)=>a>b,">=":(a,b)=>a>=b};
  return lines(raw).map(s=>{
    const m=s.match(/^(.+?)\s*(<=|>=|!=|==|=|<|>)\s*(.+)$/);
    if(!m)throw Error("Restricción inválida: "+s);
    const a=compileExpression(m[1]),b=compileExpression(m[3]);
    return values=>ops[m[2]](a(values),b(values));
  });
}
function branchGraph(value,start){
  const doc=readJson(value,"Actividad");
  if(!Array.isArray(doc)||!doc.length||doc.length>250)throw Error("Introduce una lista de hasta 250 nodos.");
  const nodes=keyMap(doc,"id");
  if(!nodes.has(start))throw Error("El nodo inicial no existe.");
  for(const item of nodes.values()){
    if(typeof item.id!=="string"||typeof item.texto!=="string"||!Array.isArray(item.opciones)||item.opciones.length>20)throw Error("Cada nodo necesita id, texto y lista de opciones.");
    for(const option of item.opciones)if(typeof option.texto!=="string"||!nodes.has(option.destino))throw Error("Opción con texto o destino inválido en "+item.id+".");
  }
  const reachable=new Set(),todo=[start];
  while(todo.length){const id=todo.pop();if(reachable.has(id))continue;reachable.add(id);todo.push(...nodes.get(id).opciones.map(x=>x.destino));}
  const exit=new Set([...nodes].filter(([,n])=>!n.opciones.length).map(([id])=>id));
  for(let i=0;i<nodes.size;i++)for(const [id,node] of nodes)if(node.opciones.some(option=>exit.has(option.destino)))exit.add(id);
  return {nodes,reachable,exit,doc};
}
function offlineBranch(title,doc,start){
  return '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+esc(title)+'</title><style>body{font:18px/1.6 system-ui;max-width:42rem;margin:2rem auto;padding:0 1rem}button{display:block;margin:.5rem 0;padding:.6rem;font:inherit}</style><main><h1>'+esc(title)+'</h1><p id="texto"></p><p id="feedback"></p><section id="opciones"></section></main><script>const items=new Map('+JSON.stringify(doc.map(x=>[x.id,x])).replace(/</g,"\\u003c")+');const first='+JSON.stringify(start).replace(/</g,"\\u003c")+';const by=id=>document.getElementById(id);function draw(id,msg=""){const n=items.get(id);by("texto").textContent=n.texto;by("feedback").textContent=msg;by("opciones").replaceChildren();for(const o of n.opciones){const b=document.createElement("button");b.textContent=o.texto;b.onclick=()=>draw(o.destino,o.feedback||"");by("opciones").append(b)}const r=document.createElement("button");r.textContent="Volver al inicio";r.onclick=()=>draw(first);by("opciones").append(r)}draw(first);</script>';
}
const story=JSON.stringify([
  {id:"inicio",texto:"Tu equipo quiere medir si una planta crece más con otra luz. ¿Cómo empieza la prueba?",opciones:[{texto:"Cambiar solo la luz",destino:"control",feedback:"Así puedes atribuir diferencias a una variable."},{texto:"Cambiar luz y riego a la vez",destino:"pista"}]},
  {id:"pista",texto:"Si cambias dos variables, ¿cómo sabrás cuál influyó?",opciones:[{texto:"Rediseñar el experimento",destino:"inicio"}]},
  {id:"control",texto:"Ahora define durante cuántos días medirás y qué resultado observarás.",opciones:[{texto:"Terminar",destino:"fin"}]},
  {id:"fin",texto:"Actividad completada. Compara tus respuestas con otro equipo.",opciones:[]}
],null,2);
export const classroom={
 "banco-preguntas":{fields:{questions:csv("Banco de preguntas",questions,"id, tema, nivel, pregunta, a, b, c, d opcional, correcta (A–D), puntos"),blueprint:csv("Distribución por variante","tema;nivel;cantidad\nCálculo;Básico;2\nLengua;Medio;1","tema, nivel, cantidad"),count:field("Variantes","3"),seed:advanced(field("Semilla para reproducir","silenos-examen"))},action:"Generar variantes, PDF y QTI",run:async v=>{
   const items=parseQuestions(v.questions),distribution=parse(v.blueprint,["tema","nivel","cantidad"]),groups=grouped(items,x=>JSON.stringify([x.theme,x.level]));
   const count=integer(v.count,"Variantes",1,15),seed=v.seed||newSeed(),rng=seeded(seed);
   if(!distribution.length||new Set(distribution.map(r=>JSON.stringify([r.tema,r.nivel]))).size!==distribution.length)throw Error("La distribución necesita grupos únicos.");
   const pools=distribution.map(r=>{
     const list=groups.get(JSON.stringify([r.tema,r.nivel]))||[],n=integer(r.cantidad,"Cantidad",1,60);
     if(list.length<n)throw Error("Faltan preguntas en "+r.tema+" / "+r.nivel+".");
     if(new Set(list.map(x=>x.points)).size!==1)throw Error("Para variantes con igual puntuación, un mismo tema y nivel debe tener el mismo valor por pregunta.");
     return {list:shuffle(list,rng),n};
   });
   if(total(pools.map(p=>p.n))*count>450)throw Error("Limita el conjunto a 450 preguntas generadas.");
   const variants=Array.from({length:count},(_,i)=>mixExam(pools.flatMap(({list,n})=>Array.from({length:n},(_,j)=>list[(i*n+j)%list.length])),rng));
   const pdf=await sheetPDF("Examen y soluciones",[
     ...variants.map((qs,i)=>({page:true,lines:[{text:"Versión "+(i+1),bold:true,size:16},...qs.flatMap((q,j)=>[{text:(j+1)+". "+q.question+" · "+q.points+" puntos",bold:true},...q.options.map((o,k)=>String.fromCharCode(65+k)+". "+o)])]})),
     {page:true,lines:[{text:"Soluciones",bold:true,size:16},...variants.flatMap((qs,i)=>["Versión "+(i+1),...qs.map((q,j)=>(j+1)+". "+q.correct)])]}
   ]);
   return report("Exámenes equivalentes",[["Variantes",count],["Preguntas por variante",variants[0].length],["Puntos por variante",fmt(total(variants[0].map(x=>x.points)))],["Semilla",seed]],[],
     {files:[["examen-y-soluciones.pdf",pdf],["preguntas-qti-2.1.zip",questionZIP(variants)]],activity:examActivity(variants),notes:["El ZIP QTI 2.1 contiene ítems de elección única con su puntuación. Las variantes completas y sus soluciones se incluyen en el PDF."]});
 }},
 "analizar-examenes":{fields:{keys:csv("Claves y objetivos","id;correcta;tema;puntos\np1;B;Cálculo;1\np2;C;Lengua;1\np3;A;Cálculo;2","id, correcta, tema, puntos. Usa IDs en minúsculas para las columnas de respuestas."),responses:csv("Matriz de respuestas","alumno;p1;p2;p3\nA-01;B;C;A\nA-02;A;C;A\nA-03;B;B;A\nA-04;C;;C\nA-05;B;C;B\nA-06;B;C;A","alumno, una columna por ID de pregunta")},action:"Calcular análisis por ítem",run:itemAnalysis},
 "rubricas-notas":{fields:{criteria:csv("Rúbrica","criterio;peso;maximo;descripcion\nclaridad;35;4;Comunica el argumento\nrigor;45;4;Presenta evidencias\nforma;20;4;Estructura y presentación","criterio, peso, maximo, descripcion"),marks:csv("Evaluaciones","entrega;evaluador;criterio;nivel;comentario\nE-1;Docente A;claridad;4;Buena introducción\nE-1;Docente A;rigor;3;Completar fuentes\nE-1;Docente A;forma;3;Orden claro\nE-1;Docente B;claridad;3;Falta una transición\nE-1;Docente B;rigor;2;Pocas evidencias\nE-1;Docente B;forma;4;Presentación clara","entrega, evaluador, criterio, nivel y comentario"),threshold:field("Diferencia mínima a revisar (%)","20"),levels:advanced(csv("Descriptores por nivel opcionales","criterio;nivel;descripcion\nrigor;2;Presenta una fuente sin contextualizar\nrigor;3;Relaciona evidencias con el argumento","criterio, nivel, descripcion"))},action:"Calcular notas y discrepancias",run:assessRubric},
 "ejercicios-parametrizados":{fields:{template:area("Plantilla con variables entre llaves","Una caja contiene {a} paquetes con {b} piezas cada uno. Si se retiran {c}, ¿cuántas quedan?"),variables:csv("Variables","variable;minimo;maximo;paso\na;3;12;1\nb;4;15;1\nc;2;18;1","variable, minimo, maximo, paso"),conditions:area("Restricciones (una por línea)","a*b > c"),answer:field("Expresión de la respuesta","a*b-c"),steps:advanced(area("Pasos de resolución, con expresiones entre llaves","Total inicial: {a} × {b} = {a*b}\nRestamos {c}: {a*b-c}")),count:field("Número de ejercicios","12"),seed:advanced(field("Semilla","silenos-ficha"))},action:"Generar ficha y soluciones",run:async v=>{
   const variables=[...keyMap(parse(v.variables,["variable","minimo","maximo","paso"]),"variable").values()].map(x=>{
     if(!/^[A-Za-z_][A-Za-z_0-9]*$/.test(x.variable))throw Error("Nombre de variable inválido.");
     const min=number(x.minimo,"Mínimo",-1e7,1e7),max=number(x.maximo,"Máximo",min,1e7),step=number(x.paso,"Paso",.0001,1e7);
     return {name:x.variable,min,step,count:Math.floor((max-min)/step+1e-10)+1};
   });
   if(!variables.length||variables.length>15||!v.template.trim())throw Error("Añade una plantilla y entre 1 y 15 variables.");
   const conditions_=constraints(v.conditions),answer=compileExpression(v.answer),seed=v.seed||newSeed(),rng=seeded(seed),count=integer(v.count,"Ejercicios",1,100);
   const countSet=new Set(),result=[];
   const expressions=new Map();
   const interpolate=(template,vars)=>template.replace(/\{([^{}]+)\}/g,(_,expr)=>{
     if(!expressions.has(expr))expressions.set(expr,compileExpression(expr));
     return String(+expressions.get(expr)(vars).toPrecision(12));
   });
   for(let i=0;i<count*200&&result.length<count;i++){
     const vars=Object.fromEntries(variables.map(x=>[x.name,+(x.min+Math.floor(rng()*x.count)*x.step).toPrecision(12)]));
     const key=JSON.stringify(vars);if(countSet.has(key)||!conditions_.every(fn=>fn(vars)))continue;
     const solution=answer(vars);if(!Number.isFinite(solution))continue;
     const prompt=interpolate(v.template,vars),steps=lines(v.steps).map(x=>interpolate(x,vars));
     countSet.add(key);result.push({vars,prompt,solution,steps});
   }
   if(!result.length)throw Error("No existe una combinación encontrada para las restricciones indicadas.");
   const pdf=await sheetPDF("Ficha de práctica",[{lines:result.map((r,i)=>(i+1)+". "+r.prompt+" __________________")},{page:true,lines:[{text:"Soluciones",bold:true,size:17},...result.flatMap((r,i)=>[{text:(i+1)+". "+String(+r.solution.toPrecision(10)),bold:true},...r.steps])]}]);
   return report("Ejercicios parametrizados",[["Ejercicios válidos",result.length+" / "+count],["Semilla",seed]],[],{sections:[{title:"Ejercicios y solución",rows:[["N.º","Enunciado","Resultado","Pasos"],...result.map((r,i)=>[i+1,r.prompt,r.solution,r.steps.join(" · ")])]}],files:[["ficha-y-soluciones.pdf",pdf],jsonFile("ejercicios.json",result)],notes:result.length<count?["La búsqueda no encontró tantas combinaciones distintas como se pidieron. Amplía los rangos o relaja las restricciones."]:[]});
 }},
 "actividades-ramificadas":{fields:{title:field("Título","Cómo diseñar un experimento"),start:field("Identificador del nodo inicial","inicio"),source:area("Nodos JSON",story,{file:true,help:"Cada nodo tiene id, texto y opciones. Cada opción tiene texto, destino y feedback opcional."})},action:"Validar y jugar actividad",run:v=>{
   const g=branchGraph(v.source,v.start);
   return report("Actividad ramificada",[["Nodos",g.nodes.size],["Nodos inaccesibles",g.nodes.size-g.reachable.size],["Nodos sin ruta a un final",g.nodes.size-g.exit.size]],
     [["Nodo","Alcanzable","Puede llegar a un final","Salidas"],...[...g.nodes].map(([id,n])=>[id,g.reachable.has(id)?"Sí":"No",g.exit.has(id)?"Sí":"No",n.opciones.length])],
     {files:[["actividad-silenos.html",offlineBranch(v.title,g.doc,v.start)],jsonFile("actividad.json",g.doc)],activity(host,ui){
       const screen=ui.el("div","","game-block"),status=ui.el("p","","note"),log=[];
       function show(id,feedback){
         const node=g.nodes.get(id);log.push(id);
         screen.replaceChildren(ui.el("h3",v.title),ui.el("p",node.texto,"game-display"),ui.el("p",feedback||"","note"));
         const choices=ui.el("div","","actions");
         for(const option of node.opciones)choices.append(ui.button(option.texto,()=>show(option.destino,option.feedback),true));
         choices.append(ui.button("Reiniciar actividad",()=>{log.length=0;show(v.start);}));
         status.textContent="Recorrido: "+log.slice(-20).join(" → ");screen.append(choices);
       }
       host.append(screen,status);show(v.start);
     }});
 }}
};

