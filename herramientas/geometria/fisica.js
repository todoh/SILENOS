"use strict";
const UNITS={
 "Longitud":{m:1,km:1000,cm:.01,mm:.001,in:.0254,ft:.3048,mi:1609.344},
 "Velocidad":{"m/s":1,"km/h":1/3.6,mph:.44704,nudo:1852/3600},
 "Presión":{Pa:1,kPa:1000,bar:100000,atm:101325,psi:6894.757293168,torr:101325/760},
 "Energía":{J:1,kJ:1000,Wh:3600,kWh:3600000,kcal:4184},
 "Potencia":{W:1,kW:1000,MW:1000000,hp:745.699871582},
 "Masa":{kg:1,g:.001,t:1000,lb:.45359237,oz:.028349523125},
 "Volumen":{"m³":1,L:.001,mL:.000001,"cm³":.000001,"gal US":.003785411784},
 "Fuerza":{N:1,kN:1000,lbf:4.4482216152605},
 "Temperatura":{"°C":[1,273.15],"°F":[5/9,273.15-32*5/9],K:[1,0]}
};
GT["convertir-unidades"]={fields:[pick("group","Magnitud",Object.keys(UNITS),"Velocidad"),txt("from","Unidad de origen","km/h"),txt("to","Unidad de destino","m/s"),area("numbers","Una cantidad por línea","36\n90\n120")],run(v){
 const u=UNITS[v.group],from=v.from.trim(),to=v.to.trim(),names=Object.keys(u);
 if(!Object.hasOwn(u,from)||!Object.hasOwn(u,to)){
  const actions=names.map(name=>({name:"Usar "+name+" como origen",run:({set,calculate})=>{set("from",name);set("to",names.find(n=>n!==name)||name);calculate();}}));
  return res("Selecciona las unidades",["Unidades disponibles: "+names.join(", ")+"."],{actions});
 }
 const ft=Array.isArray(u[from])?u[from]:[u[from],0],tt=Array.isArray(u[to])?u[to]:[u[to],0],data=rows(v.numbers);
 if(!data.length||data.length>3000)throw Error("Introduce de 1 a 3000 cantidades.");
 const table=[[from,to],...data.map(s=>{const n=num(s),basic=ft[0]*n+ft[1];if(v.group==="Temperatura"&&basic< -1e-10)throw Error("La temperatura queda por debajo del cero absoluto.");return [n,(basic-tt[1])/tt[0]];})];
 return res(fmt(table[1][0])+" "+from+" = "+fmt(table[1][1])+" "+to,["Multiplica por "+fmt(ft[0])+", suma "+fmt(ft[1])+", resta "+fmt(tt[1])+" y divide por "+fmt(tt[0])+".","Unidades de esta magnitud: "+names.join(", ")+"."],{table,files:[out("conversion.csv",csv(table),"text/csv")]});
}};
function nonneg(x,name){const n=num(x,name);if(n<0)throw Error(name+" no puede ser negativo.");return n;}
GT["consumo-electrico"]={help:"Una línea por aparato: nombre; vatios; horas al día; días al mes. Introduce el precio por kWh de tu tarifa.",fields:[area("devices","Aparatos","Calefactor; 1000; 2; 20\nLámpara; 10; 5; 30"),txt("tariff","Precio por kWh","0,20"),txt("currency","Símbolo o moneda","€")],run(v){
 const t=nonneg(v.tariff,"Tarifa"),table=[["Aparato","kWh al día de uso","kWh al mes","Coste mensual"]],data=rows(v.devices);let sum=0,daily=0;
 if(!data.length||data.length>500)throw Error("Introduce entre 1 y 500 aparatos.");
 for(const row of data){
  const p=row.split(";").map(s=>s.trim());if(p.length!==4||!p[0])throw Error("Usa nombre; vatios; horas; días.");
  const [w,h,d]=p.slice(1).map(x=>nonneg(x,"Dato"));if(h>24||d>31)throw Error("Hasta 24 horas diarias y 31 días mensuales.");
  const k=w*h/1000;sum+=k*d;daily+=k;table.push([p[0],k,k*d,k*d*t]);
 }
 return res(fmt(sum)+" kWh al mes",["Consumo si todos se usan ese día: "+fmt(daily)+" kWh.","Coste estimado de energía: "+fmt(sum*t)+" "+v.currency+".","Potencia (W) × horas ÷ 1000. La estimación usa el precio indicado y excluye cargos fijos."],{table});
}};
GT["ley-de-ohm"]={fields:[pick("mode","Operación",["Voltaje y resistencia","Corriente y resistencia","Voltaje y corriente","Potencia y voltaje","Potencia y corriente","Potencia y resistencia","Resistencias en serie","Resistencias en paralelo"]),txt("a","Primer valor","12"),txt("b","Segundo valor","6"),area("network","Una resistencia (Ω) por línea para la red","6\n3\n2")],run(v){
 let V,I,R,W,nodes=[];const words=v.mode.split(" y ");
 if(v.mode.startsWith("Resistencias")){
  nodes=rows(v.network).map(x=>pos(x,"resistencia"));if(!nodes.length||nodes.length>100)throw Error("Introduce de 1 a 100 resistencias.");
  R=v.mode.endsWith("serie")?nodes.reduce((a,b)=>a+b,0):1/nodes.reduce((a,b)=>a+1/b,0);
  V=nonneg(v.a,"Voltaje de la fuente");I=V/R;W=V*I;
 }else{
  const a=pos(v.a,words[0]),b=pos(v.b,words[1]);
  const get={Voltaje:x=>V=x,Corriente:x=>I=x,Potencia:x=>W=x,resistencia:x=>R=x,corriente:x=>I=x,voltaje:x=>V=x};
  get[words[0]](a);get[words[1]](b);
  if(W!==undefined){
   if(V!==undefined){I=W/V;R=V/I;}else if(I!==undefined){V=W/I;R=V/I;}else{I=Math.sqrt(W/R);V=I*R;}
  }else{if(V===undefined)V=I*R;if(I===undefined)I=V/R;if(R===undefined)R=V/I;W=V*I;}
 }
 let svg=rect(0,0,640,320,"#f3f7fc");
 if(v.mode.endsWith("paralelo")){
  for(let i=0;i<Math.min(nodes.length,6);i++){const y=50+i*40;svg+=line(90,y,550,y,"#53667b")+rect(270,y-10,100,20,"#dab4bf")+label(282,y+5,fmt(nodes[i])+" Ω");}
  svg+=line(90,50,90,50+Math.min(nodes.length-1,5)*40)+line(550,50,550,50+Math.min(nodes.length-1,5)*40);
 }else{
  const values=nodes.length?nodes.slice(0,6):[R];svg+=line(65,140,575,140)+values.map((x,i)=>{const sx=75+i*490/values.length;return rect(sx,126,Math.min(115,450/values.length),28,"#dab4bf")+label(sx+4,146,fmt(x)+" Ω");}).join("");
 }
 return res(fmt(R)+" Ω · "+fmt(W)+" W",["V = I·R. P = V·I.",nodes.length?(v.mode.endsWith("serie")?"Serie: suma directa.":"Paralelo: inversa de la suma de inversas."):"Modelo de corriente continua con resistencia ideal.",...(nodes.length>6?["El esquema muestra las primeras seis resistencias."]:[])],{svg,table:[["Magnitud","Resultado"],["Voltaje (V)",V],["Corriente (A)",I],["Resistencia (Ω)",R],["Potencia (W)",W]]});
}};
const MASS={kg:1,g:.001,lb:.45359237},VOL={"m³":1,L:.001,mL:.000001,"cm³":.000001},DENS={"kg/m³":1,"g/cm³":1000,"kg/L":1000};
GT.densidad={fields:[pick("mode","Despejar",["Densidad","Masa","Volumen"]),txt("mass","Masa","1"),pick("mu","Unidad de masa",Object.keys(MASS)),txt("volume","Volumen","1"),pick("vu","Unidad de volumen",Object.keys(VOL),"L"),txt("density","Densidad","1000"),pick("du","Unidad de densidad",Object.keys(DENS))],run(v){
 const m=v.mode==="Masa"?null:pos(v.mass,"masa")*MASS[v.mu],vol=v.mode==="Volumen"?null:pos(v.volume,"volumen")*VOL[v.vu],d=v.mode==="Densidad"?null:pos(v.density,"densidad")*DENS[v.du];
 const M=m??d*vol,V=vol??m/d,D=d??m/vol;
 const names={Densidad:[D/DENS[v.du],v.du,"ρ = m/V"],Masa:[M/MASS[v.mu],v.mu,"m = ρ·V"],Volumen:[V/VOL[v.vu],v.vu,"V = m/ρ"]},[x,u,e]=names[v.mode];
 return res(fmt(x)+" "+u,["Masa en SI: "+fmt(M)+" kg · volumen: "+fmt(V)+" m³ · densidad: "+fmt(D)+" kg/m³.",e+"."]);
}};
GT.flotabilidad={fields:[txt("mass","Masa del objeto (kg)","0,8"),txt("volume","Volumen del objeto (L)","1"),txt("liquid","Densidad del fluido (kg/m³)","1000"),txt("gravity","Gravedad (m/s²)","9,80665"),pick("mode","Condición",["Objeto libre","Totalmente sumergido"])],run(v){
 const m=pos(v.mass,"masa"),vol=pos(v.volume,"volumen")/1000,d=pos(v.liquid,"densidad del fluido"),g=pos(v.gravity,"gravedad"),ratio=m/(vol*d),p=v.mode==="Objeto libre"?Math.min(1,ratio):1,F=d*g*vol*p,W=m*g;
 return res("Empuje: "+fmt(F)+" N",["Peso: "+fmt(W)+" N · peso aparente: "+fmt(W-F)+" N.",fmt(p*100)+" % sumergido. "+(ratio<1?"El objeto puede flotar si está libre.":ratio===1?"Flotabilidad neutra.":"El objeto se hunde si está libre."),"E = densidad del fluido × gravedad × volumen desplazado."],{svg:rect(0,0,640,320,"#f6f8fa")+rect(0,165,640,155,"#b1d9ef")+rect(260,165-110*(1-p),120,110,"#a82739")+line(0,165,640,165,"#397ea1")+label(400,150,"Superficie del fluido")});
}};
GT.pendulo={fields:[txt("length","Longitud (m)","1"),txt("gravity","Gravedad (m/s²)","9,80665"),txt("angle","Ángulo inicial (°)","30"),check("motion","Animar péndulo",true)],run(v){
 const L=pos(v.length,"longitud"),g=pos(v.gravity,"gravedad"),A=rad(num(v.angle)),small=2*GPI*Math.sqrt(L/g);
 if(Math.abs(A)>=rad(175)||small<.0001||small>1e8)throw Error("Usa un ángulo absoluto menor de 175° y una escala física manejable.");
 const q=Math.sqrt(g/L),h=small/700,f=x=>-q*q*Math.sin(x),data=[A];let a=A,w=0,period=A===0?small:null,first=null;
 for(let i=1;i<=7000;i++){
  const next=a+w*h+f(a)*h*h/2,vel=w+(f(a)+f(next))*h/2;
  if(A&&Math.sign(a)===Math.sign(A)&&Math.sign(next)!==Math.sign(A)){
   const crossing=(i-1+a/(a-next))*h;if(first===null)first=crossing;else{period=crossing-first;break;}
  }
  data.push(next);a=next;w=vel;
 }
 if(period===null)throw Error("No se completó una oscilación en la simulación.");
 const draw=t=>{const p=A===0?0:data[Math.min(data.length-1,Math.floor((t%period)/h))],x=320+170*Math.sin(p),y=74+170*Math.cos(p);return rect(0,0,640,320,"#f3f7fc")+line(270,74,370,74,"#41526a")+line(320,74,x,y)+dot(x,y,18)+dot(320,74,5,"#41526a")+label(30,296,"Ángulo: "+fmt(deg(p))+"°");};
 return res("Período simulado: "+fmt(period)+" s",["Ángulo pequeño: "+fmt(small)+" s · diferencia: "+fmt(100*(period/small-1))+" %.","Péndulo ideal sin fricción. Para ángulo cero se muestra el límite teórico."],{kind:A?"Simulación numérica":"Límite teórico",svg:draw(0),animate:v.motion?draw:null});
}};
GT.colisiones={fields:[txt("m1","Masa 1 (kg)","1"),txt("m2","Masa 2 (kg)","1"),txt("u1","Velocidad inicial 1 (m/s)","3"),txt("u2","Velocidad inicial 2 (m/s)","0"),txt("e","Restitución de 0 a 1","1"),check("motion","Animar choque",true)],run(v){
 const a=pos(v.m1,"masa 1"),b=pos(v.m2,"masa 2"),u=num(v.u1),w=num(v.u2),e=num(v.e);
 if(e<0||e>1)throw Error("La restitución debe estar entre 0 y 1.");
 if(u<=w)throw Error("El cuerpo 1 está a la izquierda. Para que se alcance al cuerpo 2, su velocidad debe ser mayor.");
 const M=a*u+b*w,r=(M-b*e*(u-w))/(a+b),s=(M+a*e*(u-w))/(a+b),K=(x,y)=>(a*x*x+b*y*y)/2,max=Math.max(1,Math.abs(u),Math.abs(w),Math.abs(r),Math.abs(s));
 const draw=t=>{const x=t%4-2,k=75/max,i=295+k*(x<0?u:r)*x,j=345+k*(x<0?w:s)*x;return rect(0,0,640,320,"#f3f7fc")+line(40,195,600,195,"#8a9ab1")+dot(i,170,25)+dot(j,170,25,"#236692")+label(30,260,x<0?"Antes del contacto":"Después del contacto");};
 return res("v₁ = "+fmt(r)+" m/s · v₂ = "+fmt(s)+" m/s",["Momento conservado: "+fmt(M)+" kg·m/s.","Energía inicial: "+fmt(K(u,w))+" J · final: "+fmt(K(r,s))+" J.","Para restitución 1 el choque es elástico."],{svg:draw(0),animate:v.motion?draw:null,table:[["Estado","Velocidad 1","Velocidad 2","Energía"],["Antes",u,w,K(u,w)],["Después",r,s,K(r,s)]]});
}};
GT.refraccion={fields:[txt("n1","Índice del primer medio","1"),txt("n2","Índice del segundo medio","1,333"),txt("angle","Ángulo de incidencia desde la normal (°)","30")],run(v){
 const n=pos(v.n1,"n₁"),m=pos(v.n2,"n₂"),a=num(v.angle);
 if(a<0||a>90)throw Error("La incidencia debe estar entre 0° y 90°.");
 const sin=n*Math.sin(rad(a))/m,total=sin>1+1e-12,b=deg(Math.asin(clamp(sin,-1,1))),critical=n>m?deg(Math.asin(m/n)):null;
 const sx=x=>160*Math.sin(rad(x)),sy=x=>125*Math.cos(rad(x));
 let svg=rect(0,0,640,160,"#f2f5fa")+rect(0,160,640,160,"#d9eff9")+line(35,160,605,160,"#487794")+line(320,20,320,300,"#879ab0")+line(320-sx(a),160-sy(a),320,160)+line(320,160,320+sx(a),160-sy(a),"#a55d14");
 if(!total)svg+=line(320,160,320+sx(b),160+sy(b),"#246d9a");
 svg+=label(35,35,"Medio 1: n = "+fmt(n))+label(35,295,"Medio 2: n = "+fmt(m));
 return res(total?"Reflexión interna total":"Refracción: "+fmt(b)+"°",["Ley de Snell: n₁ sen θ₁ = n₂ sen θ₂.",critical===null?"No hay ángulo crítico para este sentido de incidencia.":"Ángulo crítico: "+fmt(critical)+"°.","Los ángulos se miden desde la normal."],{svg});
}};
