"use strict";
const EARTH=6371008.8,wrap=x=>((x+180)%360+360)%360-180;
function coord(p){if(!Number.isFinite(p[0])||!Number.isFinite(p[1])||Math.abs(p[0])>90||Math.abs(p[1])>180)throw Error("Latitud y longitud deben estar entre ±90° y ±180°.");return p;}
function geoDist(a,b){
 const [la,lb]=[rad(a[0]),rad(b[0])],h=Math.sin((lb-la)/2)**2+Math.cos(la)*Math.cos(lb)*Math.sin(rad(wrap(b[1]-a[1]))/2)**2;
 return 2*EARTH*Math.asin(Math.sqrt(clamp(h,0,1)));
}
function geoBearing(a,b){
 const [p,q,d]=[rad(a[0]),rad(b[0]),rad(wrap(b[1]-a[1]))];
 return (deg(Math.atan2(Math.sin(d)*Math.cos(q),Math.cos(p)*Math.sin(q)-Math.sin(p)*Math.cos(q)*Math.cos(d)))+360)%360;
}
function geoDest(a,angle,d){
 const p=rad(a[0]),t=rad(angle),w=d/EARTH;
 const b=Math.asin(clamp(Math.sin(p)*Math.cos(w)+Math.cos(p)*Math.sin(w)*Math.cos(t),-1,1));
 const l=rad(a[1])+Math.atan2(Math.sin(t)*Math.sin(w)*Math.cos(p),Math.cos(w)-Math.sin(p)*Math.sin(b));
 return [deg(b),wrap(deg(l))];
}
GT["distancia-rumbo-gps"]={fields:[pick("mode","Operación",["Distancia y rumbo","Calcular destino"]),txt("a","Origen: latitud longitud","0 0"),txt("b","Destino: latitud longitud","0 1"),txt("angle","Rumbo inicial (°)","90"),txt("km","Distancia (km)","111,195")],run(v){
 const a=coord(pair(v.a)),direct=v.mode==="Calcular destino",km=direct?num(v.km):0;
 if(km<0)throw Error("La distancia no puede ser negativa.");
 const b=direct?geoDest(a,num(v.angle),km*1000):coord(pair(v.b)),d=geoDist(a,b);
 return res(direct?b.map(fmt).join(" ; "):fmt(d/1000)+" km",["Rumbo inicial: "+(d>1e-6&&Math.abs(d-EARTH*GPI)>1e-5?fmt(geoBearing(a,b))+"°":"indefinido")+".","Modelo esférico de radio medio terrestre. Resultado aproximado."],{svg:plot([{points:[a,b].map(p=>[p[1],p[0]])}])});
}};
const MAP_EX="40.41692 -3.70364\n40.41722 -3.70220\n40.41625 -3.70252",mp=256;
function project([a,b],z){const w=mp*2**z,y=Math.log(Math.tan(GPI/4+rad(clamp(a,-85.05112878,85.05112878))/2));return [(b+180)/360*w,(1-y/GPI)/2*w];}
function unproject(x,y,z){const w=mp*2**z;return [deg(Math.atan(Math.sinh(GPI*(1-2*y/w)))),wrap(x*360/w-180)];}
function sphericalArea(p){let n=0;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];n+=rad(wrap(b[1]-a[1]))*(Math.sin(rad(a[0]))+Math.sin(rad(b[0])));}const full=4*GPI*EARTH**2,a=Math.abs(n)*EARTH**2/2%full;return Math.min(a,full-a);}
function geoFeature(geometry,properties={}){return {type:"Feature",geometry,properties};}
function mapApp(polygon){
 return {help:"Marca puntos sobre la cuadrícula o pega coordenadas. Activa el mapa base para orientarte. Puedes editar las coordenadas de cualquier punto.",fields:[area("points","Latitud y longitud, un punto por línea",MAP_EX),txt("center","Centro del mapa (latitud longitud)","40.4168 -3.7032"),txt("z","Zoom de 1 a 19","15"),check("tiles","Mostrar mapa base de OpenStreetMap")],run(v){
  const p=rows(v.points).map(s=>coord(pair(s))),center=coord(pair(v.center)),z=num(v.z),world=mp*2**z;
  if(!Number.isInteger(z)||z<1||z>19||p.length>500)throw Error("Usa zoom entero de 1 a 19 y hasta 500 puntos.");
  const [cx,cy]=project(center,z),origin=[cx-320,cy-160];let svg=rect(0,0,640,320,"#edf3f9");
  if(v.tiles){
   const max=2**z;
   for(let x=Math.floor(origin[0]/mp);x<=Math.floor((origin[0]+639)/mp);x++)for(let y=Math.max(0,Math.floor(origin[1]/mp));y<=Math.min(max-1,Math.floor((origin[1]+319)/mp));y++){
    const tile=((x%max)+max)%max;
    svg+=`<image href="https://tile.openstreetmap.org/${z}/${tile}/${y}.png" x="${x*mp-origin[0]}" y="${y*mp-origin[1]}" width="256" height="256"/>`;
   }
  }
  for(let i=40;i<640;i+=80)svg+=line(i,0,i,320,"#c7d5e355");
  for(let i=40;i<320;i+=80)svg+=line(0,i,640,i,"#c7d5e355");
  const drawn=p.map(a=>{const [x,y]=project(a,z);return [((x-cx+world/2)%world+world)%world-world/2+320,y-origin[1]];});
  if(p.length)svg+=poly(drawn,polygon&&p.length>2)+drawn.map(([x,y],i)=>dot(x,y,5)+label(x+7,y-7,i+1)).join("");
  const edges=p.slice(1).map((x,i)=>geoDist(p[i],x));if(polygon&&p.length>2)edges.push(geoDist(p.at(-1),p[0]));
  let invalid="";
  if(polygon&&p.length>2){
   try{const [area]=polygonCalc(p.map(([lat,lon])=>[wrap(lon-p[0][1]),lat]));if(!area)invalid="El contorno no encierra una superficie.";}
   catch(e){invalid=e.message;}
  }
  const total=edges.reduce((a,b)=>a+b,0),a=polygon&&p.length>2&&!invalid?sphericalArea(p):0,table=[["Tramo","Distancia (m)"],...edges.map((d,i)=>[i+1,d])];
  const setPoint=(list,{set,calculate})=>{set("points",list.map(a=>a.map(n=>n.toFixed(7)).join(" ")).join("\n"));calculate();};
  const point=(x,y,ctx)=>setPoint([...p,unproject(origin[0]+x,origin[1]+y,z)],ctx);
  const actions=[{name:"Quitar último punto",run:ctx=>setPoint(p.slice(0,-1),ctx)},{name:"Limpiar puntos",run:ctx=>setPoint([],ctx)}];
  if(p.length)actions.push({name:"Centrar en los puntos",run:({set,calculate})=>{
   const lat=p.reduce((s,q)=>s+q[0],0)/p.length,lon=wrap(p[0][1]+p.reduce((s,q)=>s+wrap(q[1]-p[0][1]),0)/p.length);
   set("center",lat+" "+lon);calculate();
  }});
  for(const [name,dx,dy] of [["←",-.3,0],["→",.3,0],["↑",0,-.4],["↓",0,.4]]){
   actions.push({name:"Mover "+name,run:({set,calculate})=>{set("center",unproject(cx+dx*640,cy+dy*320,z).join(" "));calculate();}});
  }
  for(const dz of [1,-1])actions.push({name:dz>0?"Acercar":"Alejar",run:({set,calculate})=>{set("z",String(clamp(z+dz,1,19)));calculate();}});
  const valid=p.length>=(polygon?3:2)&&!invalid,coords=p.map(([a,b])=>[b,a]);if(polygon&&valid)coords.push(coords[0]);
  return res(invalid?"Contorno no válido":polygon?fmt(a)+" m²":fmt(total/1000)+" km",[...(polygon&&!invalid?["Perímetro: "+fmt(total)+" m · "+fmt(a/10000)+" hectáreas · "+fmt(a/1e6)+" km²."]:!polygon?["Distancia total: "+fmt(total)+" m."]:[]),invalid||(valid?"Estimación esférica sobre los puntos trazados.":"Añade más puntos para calcular."),...(polygon?["Traza un contorno simple, sin cruzar los lados."]:[])],{svg,point,actions,table,attribution:v.tiles,kind:"Estimación geográfica",files:!valid?[]:[out("medicion.geojson",JSON.stringify(geoFeature({type:polygon?"Polygon":"LineString",coordinates:polygon?[coords]:coords},{metros:total,...(polygon?{area_m2:a}:{})}),null,2),"application/geo+json")]});
 }};
}
GT["distancia-mapa"]=mapApp(false);GT["superficie-mapa"]=mapApp(true);
const A0=6378137,E2=.0066943799901413165,E4=E2**2,E6=E2**3,EPR=E2/(1-E2),K0=.9996;
function utm([lat,lon]){
 if(lat< -80||lat>84)return null;
 let zone=Math.min(60,Math.floor((lon+180)/6)+1);
 if(lat>=56&&lat<64&&lon>=3&&lon<12)zone=32;
 if(lat>=72&&lat<84&&lon>=0&&lon<42)zone=lon<9?31:lon<21?33:lon<33?35:37;
 const p=rad(lat),l=rad(wrap(lon-(zone*6-183))),s=Math.sin(p),c=Math.cos(p),n=A0/Math.sqrt(1-E2*s*s),t=Math.tan(p)**2,g=EPR*c*c,a=c*l;
 const m=A0*((1-E2/4-3*E4/64-5*E6/256)*p-(3*E2/8+3*E4/32+45*E6/1024)*Math.sin(2*p)+(15*E4/256+45*E6/1024)*Math.sin(4*p)-(35*E6/3072)*Math.sin(6*p));
 return [zone,lat<0?"S":"N",500000+K0*n*(a+(1-t+g)*a**3/6+(5-18*t+t*t+72*g-58*EPR)*a**5/120),(lat<0?10000000:0)+K0*(m+n*Math.tan(p)*(a*a/2+(5-t+9*g+4*g*g)*a**4/24+(61-58*t+t*t+600*g-330*EPR)*a**6/720))];
}
function fromUTM(zone,hem,e,n){
 if(!Number.isInteger(zone)||zone<1||zone>60||!["N","S"].includes(hem)||e<100000||e>1000000||n<0||n>10000000)throw Error("UTM requiere zona 1–60, N/S, este y norte válidos.");
 const mu=(n-(hem==="S"?1e7:0))/(K0*A0*(1-E2/4-3*E4/64-5*E6/256)),q=(1-Math.sqrt(1-E2))/(1+Math.sqrt(1-E2));
 const f=mu+(3*q/2-27*q**3/32)*Math.sin(2*mu)+(21*q*q/16-55*q**4/32)*Math.sin(4*mu)+151*q**3/96*Math.sin(6*mu)+1097*q**4/512*Math.sin(8*mu);
 const s=Math.sin(f),c=Math.cos(f),t=Math.tan(f)**2,g=EPR*c*c,N=A0/Math.sqrt(1-E2*s*s),r=A0*(1-E2)/(1-E2*s*s)**1.5,d=(e-5e5)/(N*K0);
 const lat=deg(f-(N*Math.tan(f)/r)*(d*d/2-(5+3*t+10*g-4*g*g-9*EPR)*d**4/24+(61+90*t+298*g+45*t*t-252*EPR-3*g*g)*d**6/720));
 if(lat< -80.001||lat>84.001)throw Error("La latitud calculada queda fuera del rango UTM.");
 return coord([lat,wrap(zone*6-183+deg((d-(1+2*t+g)*d**3/6+(5-2*g+28*t-3*g*g+8*EPR+24*t*t)*d**5/120)/c))]);
}
function angleCoord(s,axis,mode){
 if(mode==="Decimal")return num(s);
 const h=s.trim().match(/[NSEWO]$/i),hem=h?.[0].toUpperCase();
 const parts=s.replace(/[NSEWO]$/i,"").trim().split(/[\s°º'′"″]+/).filter(Boolean).map(x=>num(x));
 const count=mode==="Grados y minutos"?2:3;
 if(parts.length!==count||parts.slice(1).some(x=>x<0||x>=60)||hem&&!(axis===0?"NS":"EWO").includes(hem))throw Error("Revisa grados, minutos, segundos y hemisferio.");
 return (parts[0]<0||hem&&"SWO".includes(hem)?-1:1)*(Math.abs(parts[0])+parts[1]/60+(parts[2]||0)/3600);
}
function formatAngle(x,axis,dms){
 const hem=axis===0?(x<0?"S":"N"):(x<0?"O":"E"),precision=dms?10000:1000000,factor=dms?3600:60,q=Math.round(Math.abs(x)*factor*precision)/precision,g=Math.floor(q/factor),r=q-g*factor;
 return dms?g+"° "+Math.floor(r/60)+"′ "+fmt(r%60)+"″ "+hem:g+"° "+fmt(r)+"′ "+hem;
}
GT["convertir-coordenadas"]={help:"Usa una posición por línea. En decimal puedes separar latitud y longitud con un espacio. Para DMS o grados y minutos separa ambas partes con punto y coma. Para UTM escribe zona N/S este norte.",fields:[pick("mode","Formato de entrada",["Decimal","Grados y minutos","Grados, minutos y segundos","UTM WGS84"]),area("points","Coordenadas","40.4168 -3.7038")],run(v){
 const input=rows(v.points);if(!input.length||input.length>3000)throw Error("Introduce de 1 a 3000 coordenadas.");
 const table=[["Latitud","Longitud","Grados y minutos","DMS","UTM WGS84"]];
 for(const text of input){
  let p;if(v.mode==="UTM WGS84"){
   const [z,h,e,n,...rest]=text.split(/[;\s]+/);if(rest.length)throw Error("UTM: zona N/S este norte.");
   p=fromUTM(num(z),String(h).toUpperCase(),num(e),num(n));
  }else if(v.mode==="Decimal")p=coord(pair(text));
  else{const x=text.split(";");if(x.length!==2)throw Error("Separa latitud y longitud con punto y coma.");p=coord(x.map((s,i)=>angleCoord(s,i,v.mode)));}
  const result=utm(p);
  table.push([...p,p.map((n,i)=>formatAngle(n,i,false)).join(" / "),p.map((n,i)=>formatAngle(n,i,true)).join(" / "),result?result.slice(0,2).concat(result.slice(2).map(x=>x.toFixed(2))).join(" "):"Fuera del rango UTM"]);
 }
 return res((table.length-1)+" posiciones convertidas",["UTM usa el datum WGS84. Los valores UTM se dan en metros."],{table,files:[out("coordenadas.csv",csv(table),"text/csv")]});
}};
const GPX='<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="SILENOS"><wpt lat="40.4168" lon="-3.7038"><name>Inicio</name></wpt><trk><name>Paseo de ejemplo</name><trkseg><trkpt lat="40.4168" lon="-3.7038"><ele>650</ele><time>2026-01-01T10:00:00Z</time></trkpt><trkpt lat="40.418" lon="-3.703"><ele>670</ele><time>2026-01-01T10:02:00Z</time></trkpt><trkpt lat="40.420" lon="-3.704"><ele>655</ele><time>2026-01-01T10:06:00Z</time></trkpt><trkpt lat="40.421" lon="-3.705"><ele>685</ele><time>2026-01-01T10:09:00Z</time></trkpt></trkseg></trk></gpx>';
const gpxFields=(multiple=false)=>[file("file",multiple?"Cargar archivos GPX":"Cargar archivo GPX",".gpx,application/gpx+xml,text/xml",multiple),area("source","O pega el contenido GPX",GPX)];
const children=(n,name)=>Array.from(n.children).filter(x=>x.localName===name);
const val=(n,name)=>children(n,name)[0]?.textContent.trim()||"";
function docXML(s){if(/<!DOCTYPE|<!ENTITY/i.test(s))throw Error("El documento tiene declaraciones no admitidas.");const x=new DOMParser().parseFromString(s,"application/xml");if(x.querySelector("parsererror"))throw Error("El XML no es válido.");return x.documentElement;}
function gpxRead(s){
 const root=docXML(s);if(root.localName!=="gpx")throw Error("El documento no es GPX.");
 const point=n=>{const p=coord([num(n.getAttribute("lat"),"latitud"),num(n.getAttribute("lon"),"longitud")]);return {p,ele:val(n,"ele")?num(val(n,"ele")):null,time:val(n,"time"),name:val(n,"name")};};
 const tracks=children(root,"trk").map(t=>({name:val(t,"name")||"Pista",segments:children(t,"trkseg").map(s=>children(s,"trkpt").map(point)).filter(x=>x.length)}));
 for(const t of children(root,"rte"))tracks.push({name:val(t,"name")||"Ruta",segments:[children(t,"rtept").map(point)]});
 return {tracks:tracks.filter(t=>t.segments.flat().length),waypoints:children(root,"wpt").map(point)};
}
async function gpxInputs(v){
 if(v.file?.length>20||v.file?.reduce((n,f)=>n+f.size,0)>25000000)throw Error("Carga hasta 20 archivos y 25 MB en total.");
 const data=v.file?.length?await Promise.all(v.file.map(readFile)): [v.source],all={tracks:[],waypoints:[]};
 for(const s of data){const d=gpxRead(s);for(const t of d.tracks)all.tracks.push(t);for(const w of d.waypoints)all.waypoints.push(w);}
 const n=all.tracks.reduce((n,t)=>n+t.segments.reduce((a,s)=>a+s.length,0),all.waypoints.length);
 if(n>150000)throw Error("El conjunto supera los 150 000 puntos.");return all;
}
function gpxStats(segments){
 let meters=0,seconds=0,timed=0;const profile=[];
 for(const s of segments){
  for(let i=0;i<s.length;i++){
   const x=s[i],p=s[i-1];if(p){
    meters+=geoDist(p.p,x.p);const d=(Date.parse(x.time)-Date.parse(p.time))/1000;if(Number.isFinite(d)&&d>=0){timed++;seconds+=d;}
   }
   profile.push({x:meters,ele:x.ele,newSegment:i===0});
  }
 }
 return {meters,seconds,timed,profile};
}
function trackSvg(segments,points=[]){
 const sampled=segments.map(p=>{const jump=Math.max(1,Math.ceil(p.length/2200));return {points:p.filter((_,i)=>i%jump===0||i===p.length-1).map(x=>[x.p[1],x.p[0]])};});
 if(points.length)sampled.push({points:points.slice(0,100).map(x=>[x.p[1],x.p[0]]),color:"#235a91"});
 return plot(sampled);
}
const GPX_PICK=txt("track","Número de pista","1");
function gpxTrack(data,k){const i=num(k);if(!Number.isInteger(i)||!data.tracks[i-1])throw Error("Elige una pista entre 1 y "+data.tracks.length+".");return data.tracks[i-1];}
function gpxWrite(data){
 const write=(tag,x)=>`<${tag} lat="${x.p[0]}" lon="${x.p[1]}">${x.ele!=null?"<ele>"+x.ele+"</ele>":""}${x.time?"<time>"+esc(x.time)+"</time>":""}${x.name?"<name>"+esc(x.name)+"</name>":""}</${tag}>`;
 return '<?xml version="1.0" encoding="UTF-8"?><gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="SILENOS">'+data.waypoints.map(x=>write("wpt",x)).join("")+data.tracks.map(t=>"<trk><name>"+esc(t.name)+"</name>"+t.segments.map(s=>"<trkseg>"+s.map(x=>write("trkpt",x)).join("")+"</trkseg>").join("")+"</trk>").join("")+"</gpx>";
}
GT["visor-gpx"]={fields:[...gpxFields(),GPX_PICK],async run(v){
 const g=await gpxInputs(v),t=g.tracks.length?gpxTrack(g,v.track):{name:"Puntos de ruta",segments:[]},s=gpxStats(t.segments);
 const table=[["Pista","Puntos","Distancia (km)"],...g.tracks.map((x,i)=>[(i+1)+". "+x.name,x.segments.reduce((a,b)=>a+b.length,0),gpxStats(x.segments).meters/1000]),...g.waypoints.map(x=>["Punto: "+(x.name||x.p.join(", ")),1,"—"])];
 return res(t.name+" · "+fmt(s.meters/1000)+" km",["Duración con marcas válidas: "+(s.timed?fmt(s.seconds/60)+" min":"sin datos")+".",g.waypoints.length+" puntos de ruta · "+t.segments.length+" segmentos."],{svg:trackSvg(t.segments,g.waypoints),table});
}};
GT["editor-gpx"]={fields:[...gpxFields(true),pick("mode","Pistas",["Editar una pista","Unir todas las pistas"]),GPX_PICK,txt("start","Primer punto (desde 1)","1"),txt("end","Último punto (vacío = final)"),check("dup","Quitar duplicados consecutivos",true),check("reverse","Invertir el recorrido")],async run(v){
 const g=await gpxInputs(v),selected=v.mode==="Unir todas las pistas"?g.tracks:[gpxTrack(g,v.track)],segments=selected.flatMap(t=>t.segments);
 const n=segments.reduce((a,b)=>a+b.length,0),a=num(v.start),b=v.end.trim()?num(v.end):n;
 if(!Number.isInteger(a)||!Number.isInteger(b)||a<1||b>n||b<a)throw Error("Selecciona un intervalo válido entre 1 y "+n+".");
 let i=0;let output=segments.map(s=>s.filter(()=>++i>=a&&i<=b)).filter(x=>x.length);
 if(v.dup)output=output.map(s=>s.filter((x,j)=>!j||geoDist(x.p,s[j-1].p)>1e-5));
 if(v.reverse)output=output.reverse().map(s=>s.reverse());
 const name=v.mode==="Unir todas las pistas"?"Pistas unidas":selected[0].name,s=gpxStats(output);
 return res(output.reduce((a,b)=>a+b.length,0)+" puntos en "+output.length+" segmentos",[fmt(s.meters/1000)+" km.",v.reverse?"Se invierte el orden, conservando las marcas de tiempo originales.":"Se conservan las altitudes y marcas de tiempo disponibles.", "Los puntos independientes se conservan."],{svg:trackSvg(output,g.waypoints),files:[out("ruta-editada.gpx",gpxWrite({tracks:[{name,segments:output}],waypoints:g.waypoints}),"application/gpx+xml")]});
}};
GT["perfil-elevacion-gpx"]={fields:[...gpxFields(),GPX_PICK,txt("window","Ventana impar de suavizado","3")],async run(v){
 const g=await gpxInputs(v),t=gpxTrack(g,v.track),s=gpxStats(t.segments),n=num(v.window);
 if(!Number.isInteger(n)||n<1||n>101||n%2===0)throw Error("Usa una ventana impar entre 1 y 101.");
 let offset=0,up=0,down=0,us=0,ds=0,missing=0;const raw=[],smooth=[];
 for(const segment of t.segments){
  let block=[];
  const finish=()=>{if(!block.length)return;let prev=null,prevSmooth=null;const r=[],q=[];
   for(let i=0;i<block.length;i++){
    const w=block.slice(Math.max(0,i-(n>>1)),i+(n>>1)+1),mean=w.reduce((a,b)=>a+b.ele,0)/w.length,x=block[i];
    if(prev!==null){up+=Math.max(0,x.ele-prev);down+=Math.max(0,prev-x.ele);us+=Math.max(0,mean-prevSmooth);ds+=Math.max(0,prevSmooth-mean);}
    prev=x.ele;prevSmooth=mean;r.push([x.x/1000,x.ele]);q.push([x.x/1000,mean]);
   }raw.push(r);smooth.push(q);block=[];
  };
  for(let i=0;i<segment.length;i++){const x=s.profile[offset++];if(x.ele===null){missing++;finish();}else block.push(x);}finish();
 }
 if(!raw.length)throw Error("La pista no contiene altitudes.");
 const reduced=p=>p.filter((_,i)=>i%Math.max(1,Math.ceil(p.length/2500))===0||i===p.length-1);
 return res("Ascenso: "+fmt(up)+" m · Descenso: "+fmt(down)+" m",["Con media móvil: +" +fmt(us)+" m / −"+fmt(ds)+" m.",missing+" puntos sin altitud. No se calcula desnivel al atravesar huecos o cambiar de segmento.","Eje horizontal: distancia (km). Eje vertical: altitud (m)."],{svg:plot([...raw.map(p=>({points:reduced(p)})),...smooth.map(p=>({points:reduced(p),color:"#25659b"}))]),files:[out("perfil.csv",csv([["Metros","Altitud","Inicio de segmento"],...s.profile.map(x=>[x.x,x.ele,x.newSegment])]),"text/csv")]});
}};
function arrayCoord(c){
 if(!Array.isArray(c)||c.length<2)return null;
 return {p:coord([num(c[1]),num(c[0])]),ele:c.length>2&&c[2]!=null?num(c[2]):null,time:"",name:""};
}
function convertInput(src){
 if(src.trim().startsWith("{")){
  const root=JSON.parse(src),items=root.type==="FeatureCollection"?root.features:[root],g={tracks:[],waypoints:[]};
  function add(x,name,times){
   if(!x)return;
   if(x.type==="GeometryCollection"){x.geometries.forEach(y=>add(y,name));return;}
   if(x.type==="Point"||x.type==="MultiPoint"){for(const c of x.type==="Point"?[x.coordinates]:x.coordinates)g.waypoints.push({...arrayCoord(c),name});return;}
   if(!["LineString","MultiLineString"].includes(x.type))throw Error("Solo se admiten puntos y líneas, sin polígonos.");
   const lines=x.type==="LineString"?[x.coordinates]:x.coordinates;
   g.tracks.push({name,segments:lines.map((s,i)=>s.map((c,j)=>({...arrayCoord(c),time:String((x.type==="LineString"?times?.[j]:times?.[i]?.[j])||"")})))});
  }
  for(const x of items)add(x.geometry||x,String(x.properties?.name||"Ruta"),x.properties?.times);return g;
 }
 const root=docXML(src);if(root.localName==="gpx")return gpxRead(src);
 if(root.localName!=="kml")throw Error("El archivo debe ser GPX, KML o GeoJSON.");
 const g={tracks:[],waypoints:[]},coordinates=s=>s.trim().split(/\s+/).filter(Boolean).map(t=>arrayCoord(t.split(",").map(Number)));
 for(const place of Array.from(root.getElementsByTagNameNS("*","Placemark"))){
  const name=val(place,"name")||"Ruta";
  for(const tag of Array.from(place.getElementsByTagNameNS("*","Point")))for(const pt of coordinates(val(tag,"coordinates")))g.waypoints.push({...pt,name});
  const segments=Array.from(place.getElementsByTagNameNS("*","LineString")).map(t=>coordinates(val(t,"coordinates"))).filter(s=>s.length);
  if(segments.length)g.tracks.push({name,segments});
  if(place.getElementsByTagNameNS("*","Polygon").length||place.getElementsByTagNameNS("*","Track").length)throw Error("Esta herramienta admite Point y LineString de KML. Convierte primero los polígonos o gx:Track a líneas.");
 }
 return g;
}
const geoArray=x=>[x.p[1],x.p[0],...(x.ele===null?[]:[x.ele])];
GT["convertir-gpx-kml-geojson"]={fields:[file("file","Cargar GPX, KML o GeoJSON",".gpx,.kml,.geojson,.json"),area("source","O pega el contenido",GPX),pick("format","Salida",["GeoJSON","KML","GPX"])],async run(v){
 const g=convertInput(v.file?.length?await readFile(v.file[0]):v.source),total=g.waypoints.length+g.tracks.reduce((a,t)=>a+t.segments.reduce((b,s)=>b+s.length,0),0);
 if(!total||total>150000)throw Error("Introduce un archivo con entre 1 y 150 000 puntos.");
 let data,name,type;
 if(v.format==="GPX"){data=gpxWrite(g);name="ruta.gpx";type="application/gpx+xml";}
 else if(v.format==="GeoJSON"){
  const features=g.waypoints.map(x=>geoFeature({type:"Point",coordinates:geoArray(x)},{name:x.name}));
  for(const t of g.tracks){const single=t.segments.length===1,c=t.segments.map(s=>s.map(geoArray)),time=t.segments.map(s=>s.map(x=>x.time||null));features.push(geoFeature({type:single?"LineString":"MultiLineString",coordinates:single?c[0]:c},{name:t.name,times:single?time[0]:time}));}
  data=JSON.stringify({type:"FeatureCollection",features},null,2);name="ruta.geojson";type="application/geo+json";
 }else{
  const point=x=>geoArray(x).join(",");
  const wrap=(name,body)=>"<Placemark><name>"+esc(name)+"</name>"+body+"</Placemark>";
  const content=g.waypoints.map(x=>wrap(x.name,"<Point><coordinates>"+point(x)+"</coordinates></Point>"));
  for(const t of g.tracks)for(const s of t.segments)content.push(wrap(t.name,"<LineString><coordinates>"+s.map(point).join(" ")+"</coordinates></LineString>"));
  data='<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>'+content.join("")+"</Document></kml>";name="ruta.kml";type="application/vnd.google-earth.kml+xml";
 }
 return res(total+" puntos → "+v.format,["Se conservan coordenadas, altitud disponible y nombres.",v.format==="KML"?"Esta salida usa líneas KML. Se omiten los tiempos individuales.":"Se conservan los tiempos de las pistas si el formato de entrada los proporciona.","Los estilos, extensiones y propiedades ajenas a las rutas se omiten."],{svg:trackSvg(g.tracks.flatMap(t=>t.segments),g.waypoints),files:[out(name,data,type)]});
}};
