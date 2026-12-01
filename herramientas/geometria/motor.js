"use strict";
const GT={}, GPI=Math.PI, rad=x=>x*GPI/180, deg=x=>x*180/GPI, clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const fmt=x=>typeof x!=="number"?String(x):Number.isFinite(x)?new Intl.NumberFormat("es-ES",{maximumSignificantDigits:9}).format(x):"Indefinido";
function num(s,name="valor"){const t=String(s).trim().replace(",",".");if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(t)||!Number.isFinite(Number(t)))throw Error("Escribe un número válido para "+name+".");return Number(t);}
function pos(s,name){const n=num(s,name);if(n<=0)throw Error(name+" debe ser positivo.");return n;}
const txt=(key,label,value="")=>({key,label,value,type:"text"}),area=(key,label,value="")=>({...txt(key,label,value),type:"textarea"}),pick=(key,label,options,value=options[0])=>({...txt(key,label,value),type:"select",options}),file=(key,label,accept,multiple=false)=>({key,label,type:"file",accept,multiple}),check=(key,label,value=false)=>({...txt(key,label,value),type:"checkbox"});
const res=(title,steps=[],extra={})=>({title,steps,...extra});
const esc=s=>String(s).replace(/[<>&"']/g,c=>({"<":"&lt;",">":"&gt;","&":"&amp;",'"':"&quot;","'":"&apos;"})[c]);
const rows=s=>String(s).trim().split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
function pair(s){const p=s.trim().split(/\s*;\s*|\s+/);if(p.length!==2)throw Error("Introduce dos coordenadas separadas por espacio o punto y coma.");return p.map(x=>num(x));}
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const csv=rows=>rows.map(r=>r.map(v=>'"'+String(v??"").replaceAll('"','""')+'"').join(",")).join("\r\n");
const out=(name,data,type="text/plain")=>({name,data,type});
const line=(x,y,a,b,color="#a82739")=>`<line x1="${x}" y1="${y}" x2="${a}" y2="${b}" stroke="${color}" stroke-width="3"/>`;
const dot=(x,y,r=5,color="#a82739")=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
const label=(x,y,t)=>`<text x="${x}" y="${y}">${esc(t)}</text>`;
const poly=(points,closed=false,color="#a82739")=>`<${closed?"polygon":"polyline"} points="${points.map(p=>p.join(",")).join(" ")}" fill="${closed?color:"none"}" fill-opacity=".12" stroke="${color}" stroke-width="2.5"/>`;
const rect=(x,y,w,h,fill="#e3ecfa")=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
function plot(series,closed=false){
 const all=series.flatMap(s=>s.points).filter(p=>p.every(Number.isFinite));
 if(!all.length)return "";
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
 for(const [x,y] of all){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
 let dx=x1-x0||1,dy=y1-y0||1;
 if(!Number.isFinite(dx+dy))throw Error("Reduce el rango de los datos.");
 const sx=x=>48+(x-x0)*544/dx,sy=y=>275-(y-y0)*225/dy;
 let body=rect(0,0,640,320,"#f4f7fb");
 for(let k=0;k<5;k++){const x=48+k*136,y=275-k*56.25;body+=line(x,45,x,275,"#dde5ef")+line(48,y,592,y,"#dde5ef")+label(x-11,299,fmt(x0+k*dx/4))+label(4,y+4,fmt(y0+k*dy/4));}
 for(const s of series){
  const p=s.points.filter(a=>a.every(Number.isFinite)).map(([x,y])=>[sx(x),sy(y)]);
  body+=poly(p,closed,s.color);if(p.length<=40)body+=p.map(([x,y])=>dot(x,y,4,s.color)).join("");
 }
 return body;
}
const scaleUnits={m:1,cm:.01,mm:.001,km:1000,ft:.3048,in:.0254};
function readFile(f){if(f.size>8000000)throw Error("El archivo supera 8 MB.");return f.text();}

function polygonCalc(p){
 if(p.length<3||p.length>500)throw Error("Introduce entre 3 y 500 vértices.");
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]),on=(a,b,c)=>cross(a,b,c)===0&&c.every((x,i)=>x>=Math.min(a[i],b[i])&&x<=Math.max(a[i],b[i]));
 let A=0,L=0;
 for(let i=0;i<p.length;i++){
  const a=p[i],b=p[(i+1)%p.length];if(!dist(a,b))throw Error("Hay vértices consecutivos idénticos.");
  for(let j=i+2;j<p.length;j++){
   if(i===0&&j===p.length-1)continue;const c=p[j],d=p[(j+1)%p.length];
   if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b))throw Error("Se cruzan los lados "+(i+1)+" y "+(j+1)+".");
  }
  A+=cross(p[0],a,b);L+=dist(a,b);
 }
 return [Math.abs(A)/2,L];
}
