"use strict";
const P=(v,k)=>pos(v[k],k),N=(v,k)=>num(v[k],k);
function figure(name,a,b,c,d){
 if(name==="Rectángulo")return [a*b,2*(a+b),"A = base × altura",[[0,0],[a,0],[a,b],[0,b]]];
 if(name==="Círculo")return [GPI*a*a,2*GPI*a,"A = πr²",Array.from({length:90},(_,i)=>[a*Math.cos(i*2*GPI/90),a*Math.sin(i*2*GPI/90)])];
 if(name==="Trapecio isósceles"){const h=Math.abs(a-b)/2;return [(a+b)*c/2,a+b+2*Math.hypot(h,c),"A = (B + b)h/2",[[0,0],[a,0],[a-h*Math.sign(a-b),c],[h*Math.sign(a-b),c]]];}
 if(name==="Triángulo rectángulo")return [a*b/2,a+b+Math.hypot(a,b),"A = base × altura/2",[[0,0],[a,0],[0,b]]];
 if(!Number.isInteger(b)||b<3||b>150)throw Error("El polígono necesita de 3 a 150 lados.");
 const r=a/(2*Math.sin(GPI/b));
 return [b*a*a/(4*Math.tan(GPI/b)),b*a,"A = n·lado²/(4·tan(π/n))",Array.from({length:b},(_,i)=>[r*Math.cos(i*2*GPI/b),r*Math.sin(i*2*GPI/b)])];
}
GT["areas-perimetros"]={fields:[pick("shape","Figura",["Rectángulo","Círculo","Trapecio isósceles","Triángulo rectángulo","Polígono regular"]),txt("a","A: base, radio o lado","4"),txt("b","B: altura, base menor o número de lados","3"),txt("c","C: altura del trapecio","2"),pick("unit","Unidad",["m","cm","mm","km","ft","in"])],run(v){
 const [area,per,formula,p]=figure(v.shape,P(v,"a"),v.shape==="Círculo"?1:P(v,"b"),v.shape==="Trapecio isósceles"?P(v,"c"):1);
 return res(fmt(area)+" "+v.unit+"²",["Perímetro: "+fmt(per)+" "+v.unit+".",formula+"."],{svg:plot([{points:p}],true)});
}};
GT["metros-cuadrados"]={help:"Usa una zona por línea con la forma + rectángulo 4 3, − triángulo 2 1 o + círculo 0,5. El signo indica si se añade o resta.",fields:[area("zones","Zonas","+ rectángulo 4 3\n- rectángulo 1 1"),pick("unit","Unidad de las medidas",["m","cm","mm","ft","in"])],run(v){
 const table=[["Zona","Área (m²)"]],s=scaleUnits[v.unit];let sum=0;
 const zones=rows(v.zones);if(!zones.length||zones.length>500)throw Error("Introduce entre 1 y 500 zonas.");
 for(const text of zones){
  const [op,shape,...a]=text.replaceAll("−","-").toLowerCase().normalize("NFD").replace(/\p{M}/gu,"").split(/\s+/),names={rectangulo:"Rectángulo",triangulo:"Triángulo rectángulo",circulo:"Círculo"};
  if(!["+","-"].includes(op)||!Object.hasOwn(names,shape)||a.length!==(shape==="circulo"?1:2))throw Error("Revisa la zona: "+text);
  const result=(op==="-"?-1:1)*figure(names[shape],pos(a[0],"medida"),shape==="circulo"?1:pos(a[1],"altura"))[0]*s*s;
  sum+=result;table.push([text,result]);
 }
 if(sum<0)throw Error("Los huecos suman más área que las zonas.");
 return res(fmt(sum)+" m²",["Las medidas se convierten a metros antes de sumar y restar."],{table,files:[out("superficies.csv",csv(table),"text/csv")]});
}};
GT["volumenes-litros"]={fields:[pick("shape","Depósito",["Rectangular","Cilindro vertical","Cilindro horizontal"]),txt("a","Largo del depósito o del cilindro horizontal","2"),txt("b","Ancho (rectangular) o radio (cilindro)","1"),txt("h","Altura (rectangular o vertical)","1"),txt("fill","Profundidad de llenado","0,5"),pick("unit","Unidad",["m","cm","mm","ft","in"])],run(v){
 const u=scaleUnits[v.unit],b=P(v,"b")*u,a=v.shape==="Cilindro vertical"?0:P(v,"a")*u,h=v.shape==="Cilindro horizontal"?2*b:P(v,"h")*u,d=N(v,"fill")*u;
 if(d<0||d>h)throw Error("El nivel debe estar entre cero y la altura del depósito.");
 const rectangular=v.shape==="Rectangular",horizontal=v.shape==="Cilindro horizontal",capacity=rectangular?a*b*h:GPI*b*b*(horizontal?a:h);
 const filled=horizontal?a*(b*b*Math.acos(clamp((b-d)/b,-1,1))-(b-d)*Math.sqrt(Math.max(0,2*b*d-d*d))):capacity*d/h;
 const svg=rect(0,0,640,320,"#f5f7fa")+(horizontal?`<defs><clipPath id="deposito"><circle cx="320" cy="150" r="100"/></clipPath></defs><circle cx="320" cy="150" r="100" fill="none" stroke="#222"/><g clip-path="url(#deposito)">${rect(220,250-200*d/h,200,200*d/h,"#68b7e2")}</g>`:rect(150,55,340,195,"#e3eafa")+rect(150,250-195*d/h,340,195*d/h,"#68b7e2"))+label(155,280,"Nivel: "+fmt(d)+" m");
 return res(fmt(filled*1000)+" L de "+fmt(capacity*1000)+" L",["Capacidad: "+fmt(capacity)+" m³.","Llenado: "+fmt(100*filled/capacity)+" %. "+(horizontal?"Se usa el área del segmento circular.":"El volumen es proporcional a la altura de llenado.")],{svg});
}};
const angle=(x,y,z)=>deg(Math.acos(clamp((y*y+z*z-x*x)/(2*y*z),-1,1)));
function sides(a,b,c){if(a+b<=c||a+c<=b||b+c<=a)throw Error("Los lados no forman un triángulo.");return [a,b,c,angle(a,b,c),angle(b,a,c),angle(c,a,b)];}
GT.triangulos={fields:[pick("mode","Datos conocidos",["Tres lados (LLL)","Dos lados y ángulo incluido (LAL)","Dos ángulos y lado opuesto al primero","Dos lados y ángulo opuesto al primero (LLA)"]),txt("a","Primer lado o primer ángulo","3"),txt("b","Segundo lado o segundo ángulo","4"),txt("c","Tercer lado, ángulo o lado de referencia","5")],run(v){
 const a=P(v,"a"),b=P(v,"b"),c=P(v,"c");let solutions;
 if(v.mode.startsWith("Tres"))solutions=[sides(a,b,c)];
 else if(v.mode.includes("incluido")){
  if(c>=180)throw Error("El ángulo debe ser menor que 180°.");
  solutions=[sides(a,b,Math.hypot(a-b,2*Math.sqrt(a*b)*Math.sin(rad(c)/2)))];
 }else if(v.mode.startsWith("Dos ángulos")){
  if(a+b>=180)throw Error("La suma de los ángulos debe ser menor que 180°.");
  solutions=[sides(c,c*Math.sin(rad(b))/Math.sin(rad(a)),c*Math.sin(rad(180-a-b))/Math.sin(rad(a)))];
 }else{
  if(c>=180)throw Error("El ángulo debe ser menor que 180°.");
  const ratio=b*Math.sin(rad(c))/a;if(ratio>1+1e-13)throw Error("Las medidas son incompatibles.");
  const B=deg(Math.asin(clamp(ratio,-1,1)));
  solutions=[...new Set([B,180-B])].filter(t=>c+t<180-1e-10).map(t=>sides(a,b,a*Math.sin(rad(180-c-t))/Math.sin(rad(c))));
  if(!solutions.length)throw Error("Las medidas son incompatibles.");
 }
 const [x,y,z,A,,C]=solutions[0],p=[[0,0],[x,0],[y*Math.cos(rad(C)),y*Math.sin(rad(C))]];
 return res(solutions.length+" "+(solutions.length===1?"solución":"soluciones"),["Cada ángulo corresponde al lado opuesto con la misma letra.","Se aplican las leyes de los cosenos y los senos."],{svg:plot([{points:p}],true),table:[["a","b","c","A (°)","B (°)","C (°)"],...solutions]});
}};
GT.pendientes={fields:[pick("mode","Entrada",["Desnivel y distancia horizontal","Ángulo y distancia horizontal","Porcentaje y distancia horizontal"]),txt("value","Desnivel (m), grados o porcentaje","1"),txt("run","Distancia horizontal (m)","10")],run(v){
 const x=N(v,"value"),h=P(v,"run"),mode=v.mode;
 if(mode.startsWith("Ángulo")&&Math.abs(x)>=90)throw Error("El ángulo debe estar entre −90° y 90°.");
 const ratio=mode.startsWith("Ángulo")?Math.tan(rad(x)):mode.startsWith("Porcentaje")?x/100:x/h,y=ratio*h,vert=y>=0?55:255;
 return res(fmt(ratio*100)+" % de pendiente",["Ángulo: "+fmt(deg(Math.atan(ratio)))+"°.","Desnivel: "+fmt(y)+" m · longitud inclinada: "+fmt(Math.hypot(y,h))+" m.","Relación subida : avance = "+(ratio?"1 : "+fmt(1/Math.abs(ratio)):"0 : 1")+"."],{svg:rect(0,0,640,320,"#f4f7fb")+poly([[75,155],[540,155],[540,vert]],true)+label(100,180,fmt(h)+" m horizontales")+label(420,vert-10,fmt(y)+" m de desnivel")});
}};
const units=Object.keys(scaleUnits);
GT["escalas-planos"]={fields:[pick("mode","Operación",["Plano → realidad","Realidad → plano","Obtener escala"]),txt("a","Medida de entrada","5"),pick("au","Unidad de entrada",units,"cm"),txt("n","Denominador de escala 1:n","100"),txt("b","Medida real para obtener escala","5"),pick("bu","Unidad real o de salida",units),file("image","Plano opcional para calibrar","image/png,image/jpeg,image/webp")],async run(v,s){
 const a=P(v,"a")*scaleUnits[v.au],n=v.mode==="Obtener escala"?P(v,"b")*scaleUnits[v.bu]/a:P(v,"n"),real=v.mode==="Plano → realidad"?a*n:a/n;
 const title=v.mode==="Obtener escala"?"Escala 1:"+fmt(n):fmt(real/scaleUnits[v.bu])+" "+v.bu;
 return res(title,["Escala 1:"+fmt(n)+". La razón se calcula llevando ambas medidas a la misma unidad."],v.image?.length?await imageMeasure(v,s,true):{});
}};
async function imageMeasure(v,s,onPlan=false){
 const f=v.image?.[0];
 if(f&&s.image!==f){
  if(f.size>15000000||!/^image\/(png|jpeg|webp)$/.test(f.type))throw Error("Selecciona PNG, JPEG o WebP de hasta 15 MB.");
  const img=await createImageBitmap(f),c=document.createElement("canvas");
  const scale=Math.min(1,1400/Math.max(img.width,img.height));c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));
  c.getContext("2d").drawImage(img,0,0,c.width,c.height);img.close();s.src=c.toDataURL();s.ratio=c.width/c.height;s.image=f;s.points=[];
 }
 if(!f&&s.image){s.image=null;s.src=null;s.points=[];}
 const encoded=s.src||"",ratio=s.ratio||2,w=Math.min(620,290*ratio),h=w/ratio,x=(640-w)/2,y=(320-h)/2;
 const p=s.points||[[130,105],[280,105],[170,220],[350,220],[490,150]];
 let svg=rect(0,0,640,320,"#edf3f9")+(encoded?`<image href="${encoded}" x="${x}" y="${y}" width="${w}" height="${h}"/>`:line(50,260,590,260,"#acb9cc")+label(34,35,"Imagen de ejemplo"));
 if(p.length>=2)svg+=line(...p[0],...p[1],"#245f9d");
 if(p.length>=4)svg+=poly(p.slice(2));
 svg+=p.map(([a,b],i)=>dot(a,b)+label(a+8,b-5,i+1)).join("");
 const actions=[{name:"Deshacer punto",run:({state,calculate})=>{state.points=(state.points||p).slice(0,-1);calculate();}},{name:"Limpiar puntos",run:({state,calculate})=>{state.points=[];calculate();}}];
 const point=(a,b,{state,calculate})=>{if(a<x||a>x+w||b<y||b>y+h)return;state.points=[...(state.points||[]),[a,b]].slice(0,60);calculate();};
 const length=onPlan?P(v,"b"):P(v,"known"),unit=onPlan?v.bu:v.unit,steps=["Los puntos 1 y 2 fijan la referencia. Desde el 3 se miden tramos. Tres puntos de medida forman un ángulo.","Las fotos con perspectiva pueden introducir error."];
 let title="Marca la referencia",table;
 if(p.length>=2&&dist(p[0],p[1])>0){
  const factor=length/dist(p[0],p[1]),segments=p.slice(3).map((q,i)=>dist(p[i+2],q)*factor);
  title=segments.length?fmt(segments.reduce((a,b)=>a+b,0))+" "+unit+" medidos":"Referencia calibrada";
  if(segments.length)table=[["Tramo","Medida ("+unit+")"],...segments.map((m,i)=>[i+1,m])];
  if(p.length>=5){const [a,b,c]=p.slice(2,5),u=dist(a,b),v=dist(b,c);if(u&&v)steps.push("Ángulo 3–4–5: "+fmt(angle(dist(a,c),u,v))+"°.");}
 }
 return {title,steps,svg,point,actions,table,kind:"Estimación sobre imagen"};
}
GT["medir-imagen"]={fields:[file("image","Cargar foto o plano","image/png,image/jpeg,image/webp"),txt("known","Longitud de referencia","2"),pick("unit","Unidad",units)],reset(s){s.points=null;},async run(v,s){return imageMeasure(v,s);}};
GT["area-poligono"]={fields:[area("points","Vértices x y, uno por línea","0 0\n4 0\n4 3\n0 3")],run(v){
 const p=rows(v.points).map(pair),[a,l]=polygonCalc(p),xs=p.map(q=>q[0]),ys=p.map(q=>q[1]),x=Math.min(...xs),y=Math.min(...ys),dx=Math.max(...xs)-x||1,dy=Math.max(...ys)-y||1;
 return res(fmt(a)+" unidades²",["Perímetro: "+fmt(l)+" unidades.","Fórmula del cordón. Pulsa en la cuadrícula para añadir un vértice."],{svg:plot([{points:p}],true),point:(sx,sy,{set,calculate})=>{set("points",v.points.trim()+"\n"+(x+(sx-48)*dx/544).toFixed(4)+" "+(y+(275-sy)*dy/225).toFixed(4));calculate();},actions:[{name:"Quitar último vértice",run:({set,calculate})=>{set("points",rows(v.points).slice(0,-1).join("\n"));calculate();}}]});
}};
GT["coordenadas-cartesianas"]={fields:[txt("a","Punto A (x y)","0 0"),txt("b","Punto B (x y)","4 2"),txt("c","Punto C opcional","2 5")],run(v){
 const a=pair(v.a),b=pair(v.b),dx=b[0]-a[0],dy=b[1]-a[1],m=dy/dx,c=v.c.trim()?pair(v.c):null;
 const formula=dx?"y = "+fmt(m)+"·x "+(a[1]-m*a[0]<0?"− ":"+ ")+fmt(Math.abs(a[1]-m*a[0])):dy?"x = "+fmt(a[0]):"Puntos coincidentes";
 return res("Distancia = "+fmt(dist(a,b)),["Punto medio: ("+fmt((a[0]+b[0])/2)+", "+fmt((a[1]+b[1])/2)+").","Pendiente: "+fmt(m)+". "+formula+".",...(c?["Área del triángulo: "+fmt(Math.abs(dx*(c[1]-a[1])-dy*(c[0]-a[0]))/2)+"."]:[])],{svg:plot([{points:c?[a,b,c]:[a,b]}],!!c)});
}};
