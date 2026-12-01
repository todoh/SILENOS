"use strict";

const limit = (x,a,b) => Math.max(a,Math.min(b,x));
const snap = (p,step,w,h) => p.map((x,i)=>limit(Math.round(x/step)*step,0,i?h:w));
const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const undo = (key="items") => action("Deshacer último",({state})=>state[key].pop());
const clear = (key="items") => action("Limpiar",({state})=>{state[key]=[];state.draft=null;state.pick=null;});

function iconShape(item) {
  const {shape,a,b,ink,fill,width}=item;
  const stroke=`stroke="${ink}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`;
  const w=Math.abs(b[0]-a[0]),h=Math.abs(b[1]-a[1]),x=Math.min(a[0],b[0]),y=Math.min(a[1],b[1]);
  switch(shape){
    case "Línea":return path("M"+point(a)+"L"+point(b),"none",stroke);
    case "Elipse":return `<ellipse cx="${x+w/2}" cy="${y+h/2}" rx="${w/2}" ry="${h/2}" fill="${fill}" ${stroke}/>`;
    case "Triángulo":return path(`M${x+w/2} ${y}L${x+w} ${y+h}H${x}Z`,fill,stroke);
    default:return rect(x,y,w,h,fill,stroke);
  }
}
G["creador-iconos"]={
  help:"Arrastra sobre la cuadrícula para dibujar. También puedes introducir las coordenadas y pulsar Añadir figura.",
  state:{items:[]},
  fields:[choices("size","Rejilla",["16","24","32"],"24"),choices("shape","Figura",["Rectángulo","Elipse","Triángulo","Línea"]),color("ink","Trazo","#252535"),color("fill","Relleno"),f("empty","Sin relleno","checkbox",false),range("width","Grosor",1,0,4,.25),num("x1","X inicial",5,0,32),num("y1","Y inicial",5,0,32),num("x2","X final",19,0,32),num("y2","Y final",19,0,32),
    action("Añadir figura",({state,values:v})=>{if(state.items.length>=300)throw Error("El icono admite hasta 300 figuras.");state.items.push(iconItem([v.x1,v.y1],[v.x2,v.y2],v));}),undo(),clear()],
  change(id,{state}) {
    if(id==="size") state.draft=null;
  },
  draw(phase,p,{values:v,state}) {
    if(phase==="down" && state.items.length<300){const a=snap(p,1,+v.size,+v.size);state.draft=iconItem(a,a,v);}
    if(phase==="move"&&state.draft){state.draft.b=snap(p,1,+v.size,+v.size);return true;}
    if(phase==="up"&&state.draft){if(p)state.draft.b=snap(p,1,+v.size,+v.size);if(distance(state.draft.a,state.draft.b))state.items.push(state.draft);state.draft=null;}
  },
  render(v,{state}){
    if(!state.items.length&&!state.draft) {
      const demo=iconItem([5,5],[19,19],v);
      return {svg:svg("",v.size,v.size),preview:svg(grid(1,+v.size,+v.size)+iconShape(demo).replace("/>",' opacity=".35"/>'),v.size,v.size),message:"Dibuja tu primera figura. La silueta tenue es una guía."};
    }
    const content=state.items.map(iconShape).join("");
    return {svg:svg(content,v.size,v.size),preview:svg(grid(1,+v.size,+v.size)+content+(state.draft?iconShape(state.draft):""),v.size,v.size),message:`${state.items.length} figuras.`};
  }
};
function iconItem(a,b,v){return {shape:v.shape,a:a.map(x=>limit(x,0,+v.size)),b:b.map(x=>limit(x,0,+v.size)),ink:v.ink,fill:v.empty?"none":v.fill,width:v.width};}
function bezierD(items, closed) {
  if(!items.length)return "";
  function segment(prev,node) {
    if(node.linear) return "L"+point(node.p);
    const control1=prev.p.map((p,i)=>gn(p+prev.h[i]));
    const control2=node.p.map((p,i)=>gn(p-node.h[i]));
    return "C"+point(control1)+" "+point(control2)+" "+point(node.p);
  }
  return "M"+point(items[0].p)+items.slice(1).map((node,i)=>segment(items[i],node)).join("")+(closed&&items.length>1?segment(items.at(-1),items[0])+"Z":"");
}
G["curvas-bezier"]={
  help:"Toca un punto vacío para añadir un nodo. Arrastra un nodo para moverlo o su manejador rojo para cambiar la curva.",
  state:{items:[{p:[65,205],h:[45,-45],linear:false},{p:[205,82],h:[52,3],linear:false},{p:[340,202],h:[45,48],linear:false}]},
  fields:[choices("kind","Segmento nuevo",["Curvo","Recto"]),f("closed","Cerrar trazado","checkbox",false),color("ink","Trazo","#252535"),color("fill","Relleno","#f1999f"),num("index","Número de nodo para editar",1,1,100),num("x","X del nodo",65,0,400),num("y","Y del nodo",205,0,300),num("hx","Manejador X",45,-400,400),num("hy","Manejador Y",-45,-300,300),
    action("Actualizar nodo",({state,values:v})=>{const i=Math.floor(v.index)-1;if(!state.items[i])throw Error("El número de nodo no existe.");state.items[i]={p:[v.x,v.y],h:[v.hx,v.hy],linear:v.kind==="Recto"};}),
    action("Añadir nodo",({state,values:v})=>{if(state.items.length<100)state.items.push({p:[v.x,v.y],h:[v.hx,v.hy],linear:v.kind==="Recto"});}),undo(),clear()],
  draw(phase,p,ctx){
    const {state:s,values:v}=ctx;
    if(phase==="up"){s.pick=null;return;}
    if(phase==="down"){
      const node=s.items.findIndex(n=>distance(n.p,p)<10);
      const handle=s.items.findIndex(n=>distance(n.p.map((x,i)=>x+n.h[i]),p)<10);
      if(node>=0||handle>=0)s.pick={i:node>=0?node:handle,handle:node<0};
      else if(s.items.length<100){s.items.push({p:snap(p,1,400,300),h:[32,0],linear:v.kind==="Recto"});s.pick={i:s.items.length-1,handle:false};}
    } else if(s.pick) {
      const n=s.items[s.pick.i];
      if(s.pick.handle){n.h=p.map((x,i)=>Math.round(x-n.p[i]));n.linear=false;}
      else n.p=snap(p,1,400,300);
    }
    if(!s.pick)return false;
    const n=s.items[s.pick.i];
    ctx.set("index",s.pick.i+1);ctx.set("x",n.p[0]);ctx.set("y",n.p[1]);ctx.set("hx",n.h[0]);ctx.set("hy",n.h[1]);ctx.set("kind",n.linear?"Recto":"Curvo");
    return true;
  },
  render(v,{state}){
    const d=bezierD(state.items,v.closed);
    const art=path(d,v.closed?v.fill:"none",`stroke="${v.ink}" stroke-width="3" stroke-linecap="round"`);
    const handles=state.items.map(({p,h},i)=>{
      const q=p.map((x,k)=>x+h[k]), back=p.map((x,k)=>x-h[k]);
      return path("M"+point(back)+"L"+point(q),"none",'stroke="#d43744" stroke-width="1.3"')+circle(...back,3,"#d43744")+circle(...q,5,"#d43744")+circle(...p,6,"#2563eb")+label(p[0]+9,p[1]-8,i+1,'font-size="12"');
    }).join("");
    return {svg:svg(art),preview:svg(grid(25,400,300)+art+handles),d,message:`${state.items.length} nodos.`};
  },
  exports:[action("Descargar atributo d",(_,r)=>download("trazado.txt",r.d,"text/plain"))]
};

const projectFile=file("project","Abrir proyecto JSON",".json,application/json");
const projectExport=id=>action("Guardar proyecto",({state})=>download(id+".json",JSON.stringify({tool:id,version:1,items:state.items,edges:state.edges},null,2),"application/json"));
async function loadProject(field,ctx,id,validate){
  if(field!=="project"||!ctx.values.project[0])return;
  const upload=ctx.values.project[0];
  if(upload.size>1000000)throw Error("El proyecto supera el límite de 1 MB.");
  let project;
  try{project=JSON.parse(await upload.text());}catch{throw Error("El archivo debe contener JSON válido.");}
  if(ctx.values.project[0]!==upload)return;
  if(project?.tool!==id||project.version!==1||!validate(project))throw Error("El archivo no es un proyecto válido para esta herramienta.");
  ctx.state.items=project.items;
  ctx.state.edges=project.edges||[];
  ctx.state.pick=null;
  ctx.state.draft=null;
}
const posValid=(p,w,h)=>Array.isArray(p)&&p.length===2&&p.every((x,i)=>Number.isFinite(x)&&x>=0&&x<=(i?h:w));
const flowTypes=["Proceso","Decisión","Inicio o fin"];
const orgTypes=["Persona","Puesto"];
const treeTypes=["Pregunta","Resultado"];
function graphValid(project,types,mode){
  const {items,edges}=project;
  if(!Array.isArray(items)||items.length>64||!Array.isArray(edges)||edges.length>128||
    !items.every(n=>n&&posValid(n.p,960,720)&&typeof n.text==="string"&&n.text.length<=120&&types.includes(n.kind))||
    !edges.every(e=>e&&Number.isInteger(e.from)&&Number.isInteger(e.to)&&e.from>=0&&e.to>=0&&e.from<items.length&&e.to<items.length&&e.from!==e.to&&typeof e.text==="string"&&e.text.length<=120))return false;
  const seen=new Set();
  for(const edge of edges){
    const k=edge.from+"-"+edge.to;
    if(seen.has(k))return false;
    seen.add(k);
  }
  if(mode==="flow")return true;
  return edges.every(e=>edges.filter(a=>a.to===e.to).length===1&&
    !reaches(edges,e.to,e.from) && (mode!=="tree" || items[e.from].kind!=="Resultado"));
}
function reaches(edges,from,to){
  const seen=new Set(),stack=[from];
  while(stack.length){
    const current=stack.pop();
    if(current===to)return true;
    if(seen.has(current))continue;
    seen.add(current);
    for(const edge of edges)if(edge.from===current)stack.push(edge.to);
  }
  return false;
}
function layeredGraph(items,edges){
  const layers=[];
  for(let i=0;i<items.length;i++){
    let level=0,edge=edges.find(e=>e.to===i);
    while(edge){level++;edge=edges.find(e=>e.to===edge.from);}
    (layers[level] ||= []).push(i);
  }
  const width=Math.max(600,...layers.map(row=>row.length*170+40)),height=Math.max(320,layers.length*112+30);
  const points=[];
  layers.forEach((row,y)=>row.forEach((id,x)=>points[id]=[gn((x+1)*width/(row.length+1)),68+y*112]));
  return {width,height,points};
}
function graphNode(node,p,index){
  const [x,y]=p,outline='stroke="#263449" stroke-width="2"';
  const shape=node.kind==="Decisión"||node.kind==="Pregunta"
    ? path(`M${x} ${y-33}L${x+72} ${y} ${x} ${y+33} ${x-72} ${y}Z`,"#fce1e3",outline)
    : rect(x-69,y-24,138,48,node.kind==="Inicio o fin"?"#edf5ff":"#ffffff",outline+` rx="${node.kind==="Inicio o fin"?24:7}"`);
  const text=node.text.length>21?node.text.slice(0,20)+"…":node.text;
  return shape+`<title>${gx(node.text)}</title>`+label(x,y+4,text,'font-size="12" fill="#182337" text-anchor="middle"')+label(x-60,y-30,index+1,'font-size="10" fill="#425772"');
}
function graphTool(id,mode,types,seed){
  const flow=mode==="flow";
  const tree=mode==="tree";
  const kind=choices("kind","Tipo de bloque",types);
  const fields=[line("title","Texto del bloque"),kind,
    ...(flow?[num("x","Posición X",480,75,885),num("y","Posición Y",340,35,685)]:[]),
    action("Añadir bloque",({state:s,values:v})=>{
      if(s.items.length>=64)throw Error("El proyecto admite hasta 64 bloques.");
      if(!v.title.trim())throw Error("Escribe el texto del bloque.");
      s.items.push({text:v.title.trim().slice(0,120),kind:v.kind,p:[v.x??140,v.y??80]});
    }),
    num("selected","Número de bloque",1,1,64),
    action("Actualizar bloque",({state:s,values:v})=>{
      const i=Math.floor(v.selected)-1;
      if(!s.items[i])throw Error("El número de bloque no existe.");
      if(!v.title.trim())throw Error("Escribe el texto del bloque.");
      if(tree&&v.kind==="Resultado"&&s.edges.some(e=>e.from===i))throw Error("Quita las ramas de ese bloque antes de convertirlo en resultado.");
      s.items[i]={text:v.title.trim().slice(0,120),kind:v.kind,p:flow?[v.x,v.y]:s.items[i].p};
    }),
    action("Eliminar bloque",({state:s,values:v})=>{
      const i=Math.floor(v.selected)-1;
      if(!s.items[i])throw Error("El número de bloque no existe.");
      s.items.splice(i,1);
      s.edges=s.edges.filter(e=>e.from!==i&&e.to!==i).map(e=>({text:e.text,from:e.from-(e.from>i),to:e.to-(e.to>i)}));
    }),
    num("from",flow?"Bloque de origen":"Bloque superior",1,1,64),num("to",flow?"Bloque de destino":"Bloque subordinado",2,1,64),line("branch","Etiqueta de conexión"),
    action("Conectar bloques",({state:s,values:v})=>{
      const from=Math.floor(v.from)-1,to=Math.floor(v.to)-1;
      if(!s.items[from]||!s.items[to]||from===to)throw Error("Selecciona dos números de bloque distintos.");
      if(!flow&&(reaches(s.edges,to,from)||s.edges.some(e=>e.to===to&&e.from!==from)))throw Error("El bloque ya tiene un superior o la conexión formaría un ciclo.");
      if(tree&&s.items[from].kind==="Resultado")throw Error("Una rama debe salir de una pregunta.");
      const existing=s.edges.find(e=>e.from===from&&e.to===to);
      const text=v.branch.trim().slice(0,120);
      if(existing)existing.text=text;
      else if(s.edges.length<128)s.edges.push({from,to,text});
      else throw Error("El proyecto admite hasta 128 conexiones.");
    }),
    action("Quitar conexión",({state:s,values:v})=>{s.edges=s.edges.filter(e=>e.from!==Math.floor(v.from)-1||e.to!==Math.floor(v.to)-1);}),
    projectFile];
  const tool={
    help:flow?"Añade bloques y conéctalos por sus números. Arrastra los bloques para moverlos."
      :tree?"Añade preguntas y resultados. Conecta cada pregunta con sus ramas usando los números de los bloques."
      :"Añade personas o puestos y conéctalos por número. El organigrama distribuye los niveles automáticamente.",
    state:seed,fields,
    change(field,ctx){
      if(field==="selected"){
        const n=ctx.state.items[Math.floor(ctx.values.selected)-1];
        if(n){ctx.set("title",n.text);ctx.set("kind",n.kind);if(flow){ctx.set("x",n.p[0]);ctx.set("y",n.p[1]);}}
      }
      return loadProject(field,ctx,id,p=>graphValid(p,types,mode));
    },
    render(_, {state:s}){
      const layout=flow?{width:960,height:720,points:s.items.map(n=>n.p)}:layeredGraph(s.items,s.edges);
      const {width,height,points}=layout;
      const arrow='<defs><marker id="flecha" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#566680"/></marker></defs>';
      const links=s.edges.map(({from,to,text})=>{
        const a=points[from],b=points[to],angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
        const edge=(p, angle)=>{const m=Math.min(69/Math.abs(Math.cos(angle)),26/Math.abs(Math.sin(angle)));return polar(...p,m,angle);};
        const start=flow?edge(a,angle):[a[0],a[1]+30],end=flow?edge(b,angle+Math.PI):[b[0],b[1]-32], mid=gn((a[1]+b[1])/2);
        const d=flow?"M"+point(start)+"L"+point(end):`M${point(start)}V${mid}H${end[0]}V${end[1]}`;
        return path(d,"none",'stroke="#566680" stroke-width="1.5" marker-end="url(#flecha)"')+
          label((a[0]+b[0])/2,mid-4,text.slice(0,22),'text-anchor="middle" font-size="11" fill="#25354e" stroke="#fff" stroke-width="2" paint-order="stroke"');
      }).join("");
      const nodes=s.items.map((n,i)=>graphNode(n,points[i],i)).join("");
      const unfinished=tree?s.items.filter((n,i)=>n.kind==="Pregunta"&&s.edges.filter(e=>e.from===i).length<2).length:0;
      return {svg:svg(arrow+links+nodes,width,height),message:`${s.items.length} bloques y ${s.edges.length} conexiones.`+(unfinished?` ${unfinished} preguntas con menos de dos ramas.`:"")};
    },
    exports:[projectExport(id)]
  };
  if(flow)tool.draw=(phase,p,ctx)=>{
    const {state:s}=ctx;
    if(phase==="up"){s.pick=null;return;}
    if(phase==="down"){
      const index=s.items.findLastIndex(n=>Math.abs(n.p[0]-p[0])<74&&Math.abs(n.p[1]-p[1])<35);
      if(index<0)return;
      s.pick={index,offset:p.map((x,i)=>x-s.items[index].p[i])};
      const n=s.items[index];
      ctx.set("selected",index+1);ctx.set("title",n.text);ctx.set("kind",n.kind);ctx.set("x",n.p[0]);ctx.set("y",n.p[1]);
    }
    if(s.pick&&phase==="move"){
      const next=p.map((x,i)=>limit(Math.round(x-s.pick.offset[i]),i?35:75,i?685:885));
      s.items[s.pick.index].p=next;
      ctx.set("x",next[0]);ctx.set("y",next[1]);
      return true;
    }
  };
  return tool;
}
G["diagramas-flujo"]=graphTool("diagramas-flujo","flow",flowTypes,{items:[
  {text:"Inicio",kind:"Inicio o fin",p:[480,95]},{text:"Revisar solicitud",kind:"Proceso",p:[480,245]},{text:"¿Está completa?",kind:"Decisión",p:[480,395]}],
  edges:[{from:0,to:1,text:""},{from:1,to:2,text:""}]});
G.organigramas=graphTool("organigramas","org",orgTypes,{items:[
  {text:"Dirección",kind:"Puesto",p:[0,0]},{text:"Diseño",kind:"Puesto",p:[0,0]},{text:"Operaciones",kind:"Puesto",p:[0,0]}],
  edges:[{from:0,to:1,text:""},{from:0,to:2,text:""}]});
G["arboles-decision"]=graphTool("arboles-decision","tree",treeTypes,{items:[
  {text:"¿Hay material?",kind:"Pregunta",p:[0,0]},{text:"Empezar",kind:"Resultado",p:[0,0]},{text:"Preparar material",kind:"Resultado",p:[0,0]}],
  edges:[{from:0,to:1,text:"Sí"},{from:0,to:2,text:"No"}]});

const planKinds=["Habitación","Pared","Puerta","Ventana","Cota"];
function planShape({a,b,kind,name,scale}){
  const [x,y]=a,[xx,yy]=b,d="M"+point(a)+"L"+point(b),len=distance(a,b);
  if(kind==="Habitación"){
    const w=Math.abs(xx-x),h=Math.abs(yy-y);
    return rect(Math.min(x,xx),Math.min(y,yy),w,h,"#f9e6e8",'stroke="#252535" stroke-width="4"')+
      label((x+xx)/2,(y+yy)/2,name||"Habitación",'text-anchor="middle" font-size="13"')+
      label((x+xx)/2,(y+yy)/2+17,`${gn(w*scale/20)} × ${gn(h*scale/20)} m`,'text-anchor="middle" font-size="11"');
  }
  if(kind==="Cota"){
    return path(d,"none",'stroke="#49586e" stroke-width="1.4"')+circle(x,y,2.5,"#49586e")+circle(xx,yy,2.5,"#49586e")+
      label((x+xx)/2,(y+yy)/2-6,`${gn(len*scale/20)} m`,'text-anchor="middle" fill="#263449" font-size="11" stroke="#fff" stroke-width="3" paint-order="stroke"');
  }
  if(kind==="Puerta"){
    const delta=[xx-x,yy-y],swing=[x-delta[1],y+delta[0]];
    return path(d,"none",'stroke="#ffffff" stroke-width="7"')+
      path(`M${x} ${y}L${point(swing)}A${gn(len)} ${gn(len)} 0 0 0 ${xx} ${yy}`,"none",'stroke="#b3232d" stroke-width="2"');
  }
  return path(d,"none",kind==="Ventana"?'stroke="#278bd4" stroke-width="5"':'stroke="#252535" stroke-width="5" stroke-linecap="square"');
}
function planItem(a,b,v){return {a,b,kind:v.kind,name:v.name.slice(0,120),scale:v.scale};}
G.planos={
  help:"Arrastra en la cuadrícula para colocar un elemento. Cada cuadro equivale a la escala indicada. También puedes añadir elementos por coordenadas.",
  state:{items:[{a:[80,60],b:[360,260],kind:"Habitación",name:"Sala",scale:.5},{a:[160,260],b:[200,260],kind:"Puerta",name:"",scale:.5},{a:[200,60],b:[280,60],kind:"Ventana",name:"",scale:.5}]},
  fields:[choices("kind","Elemento",planKinds),line("name","Nombre de habitación","Sala"),num("scale","Metros por cuadro",.5,.05,10,.05),num("x1","X inicial",80,0,600,20),num("y1","Y inicial",60,0,420,20),num("x2","X final",360,0,600,20),num("y2","Y final",260,0,420,20),
    action("Añadir elemento",({state,values:v})=>{if(state.items.length>=250)throw Error("El plano admite hasta 250 elementos.");state.items.push(planItem(snap([v.x1,v.y1],20,600,420),snap([v.x2,v.y2],20,600,420),v));}),undo(),clear(),projectFile],
  change(id,ctx){
    if(id==="scale")for(const item of ctx.state.items)item.scale=ctx.values.scale;
    return loadProject(id,ctx,"planos",p=>Array.isArray(p.items)&&p.items.length<=250&&p.items.every(n=>n&&posValid(n.a,600,420)&&posValid(n.b,600,420)&&planKinds.includes(n.kind)&&typeof n.name==="string"&&n.name.length<=120&&Number.isFinite(n.scale)&&n.scale>=.05&&n.scale<=10))
      .then(()=>{if(id==="project"&&ctx.state.items.length)ctx.set("scale",ctx.state.items[0].scale);});
  },
  draw(phase,p,{state:s,values:v}){
    if(phase==="down"&&s.items.length<250){const a=snap(p,20,600,420);s.draft=planItem(a,a,v);}
    if(phase==="move"&&s.draft){s.draft.b=snap(p,20,600,420);return true;}
    if(phase==="up"&&s.draft){if(p)s.draft.b=snap(p,20,600,420);if(distance(s.draft.a,s.draft.b))s.items.push(s.draft);s.draft=null;}
  },
  render(_, {state:s}){
    const art=s.items.map(planShape).join("");
    return {svg:svg(art,600,420),preview:svg(grid(20,600,420)+art+(s.draft?planShape(s.draft):""),600,420),message:`${s.items.length} elementos en el plano.`};
  },
  exports:[projectExport("planos")]
};

const isoPoint=(x,y,z=0)=>[300+(x-y)*30,76+(x+y)*16-z*28];
function isoTile({x,y,h,kind,top,left,right}){
  const a=isoPoint(x,y),b=isoPoint(x+1,y),c=isoPoint(x+1,y+1),d=isoPoint(x,y+1);
  const A=isoPoint(x,y,kind==="Rampa"?0:h),B=isoPoint(x+1,y,h),C=isoPoint(x+1,y+1,h),D=isoPoint(x,y+1,kind==="Rampa"?0:h);
  const face=(p,color)=>path(curvedPolygon(p),color,'stroke="#263044" stroke-width="1" stroke-linejoin="round"');
  if(kind==="Plano")return face([a,b,c,d],top);
  return face([d,c,C,D],left)+face([b,c,C,B],right)+face([A,B,C,D],top);
}
G.isometricos={
  help:"Toca una celda vacía para añadir una figura o usa las coordenadas. Cada celda admite una pieza.",
  state:{items:[{x:2,y:3,h:2,kind:"Bloque",top:"#ee8f97",left:"#a92530",right:"#d23f4c"},{x:3,y:3,h:1,kind:"Rampa",top:"#ee8f97",left:"#a92530",right:"#d23f4c"}]},
  fields:[choices("kind","Pieza",["Bloque","Rampa","Plano"]),num("x","Columna (0–7)",3,0,7),num("y","Fila (0–7)",4,0,7),range("h","Altura",1,1,2),color("top","Cara superior","#ee8f97"),color("left","Cara izquierda","#a92530"),color("right","Cara derecha","#d23f4c"),
    action("Colocar pieza",({state,values:v})=>{putTile(state,v,Math.floor(v.x),Math.floor(v.y));}),
    action("Quitar pieza",({state,values:v})=>{state.items=state.items.filter(n=>n.x!==Math.floor(v.x)||n.y!==Math.floor(v.y));}),undo(),clear()],
  draw(phase,p,ctx){
    if(phase!=="down")return;
    const a=(p[0]-300)/30,b=(p[1]-76)/16,x=Math.floor((a+b)/2),y=Math.floor((b-a)/2);
    if(x<0||y<0||x>7||y>7)return;
    ctx.set("x",x);ctx.set("y",y);
    putTile(ctx.state,ctx.values,x,y);
  },
  render(_, {state}){
    let mesh="";
    for(let i=0;i<=8;i++){
      mesh+=path("M"+point(isoPoint(i,0))+"L"+point(isoPoint(i,8))+"M"+point(isoPoint(0,i))+"L"+point(isoPoint(8,i)),"none",'stroke="#9eaabd" stroke-width="1"');
    }
    const art=[...state.items].sort((a,b)=>a.x+a.y-b.x-b.y||a.x-b.x).map(isoTile).join("");
    return {svg:svg(art,600,350),preview:svg(mesh+art,600,350),message:`${state.items.length} piezas.`};
  }
};
function putTile(state,v,x,y){const {kind,h,top,left,right}=v;state.items=state.items.filter(n=>n.x!==x||n.y!==y);state.items.push({kind,h,top,left,right,x,y});}
