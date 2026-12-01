"use strict";

IM.compresor={
  help:"Indica el tamaño máximo y el formato. Activa la reducción de resolución para intentar alcanzar objetivos más pequeños.",
  fields:[quantity("target","Tamaño objetivo (KB)",250,1,30000),select("format","Formato",["JPEG","WebP"]),check("resize","Reducir resolución si es necesario",true)],
  compare:true,
  async render([photo],v){
    const target=v.target*1024,src=photo.canvas;
    let canvas=src,best;
    for(let resize=0;resize<(v.resize?9:1);resize++){
      const high=await encodePhoto(canvas,v.format,.98);
      if(high.size<=target){best=high;break;}
      const low=await encodePhoto(canvas,v.format,.08);
      if(low.size<=target){
        best=low;
        let a=.08,b=.98;
        for(let i=0;i<8;i++){
          const quality=(a+b)/2,blob=await encodePhoto(canvas,v.format,quality);
          if(blob.size<=target){a=quality;best=blob;}else b=quality;
        }
        break;
      }
      best=low;
      if(!v.resize||resize===8||Math.max(canvas.width,canvas.height)<=16)break;
      const ratio=bound(Math.sqrt(target/low.size)*.9,.32,.8);
      canvas=resized(src,Math.max(1,Math.floor(canvas.width*ratio)),Math.max(1,Math.floor(canvas.height*ratio)));
    }
    const decoded=await decodePhoto(new File([best],"resultado."+extension(v.format),{type:best.type}));
    return {canvas:decoded.canvas,blob:best,format:v.format,message:`${sizeText(photo.file.size)} → ${sizeText(best.size)} · ${dims(canvas)}. ${best.size<=target?"Objetivo alcanzado.":"El resultado supera el objetivo con estos ajustes."}`};
  }
};
function ratioBox(src,v){
  const ratios={"1:1":1,"4:5":.8,"16:9":16/9,"9:16":9/16,"4:3":4/3};
  const x=bound(Math.round(v.x),0,src.width-1), y=bound(Math.round(v.y),0,src.height-1);
  let w=bound(Math.round(v.w),1,src.width-x),h=bound(Math.round(v.h),1,src.height-y);
  const r=ratios[v.ratio];
  if(r){w=Math.max(1,Math.min(w,Math.round(h*r)));h=Math.max(1,Math.min(h,Math.round(w/r)));}
  return [x,y,w,h];
}
IM.recortador={
  help:"Elige una acción y arrastra sobre la vista previa. El modo Cambiar tamaño mantiene fija la esquina superior izquierda.",
  fields:[select("gesture","Acción al arrastrar",["Nueva selección","Mover selección","Cambiar tamaño"]),select("ratio","Proporción",["Libre","1:1","4:5","16:9","9:16","4:3"]),quantity("x","Izquierda (px)",0,0,16383),quantity("y","Arriba (px)",0,0,16383),quantity("w","Ancho (px)",1,1,16384),quantity("h","Alto (px)",1,1,16384),formatField()],
  loaded({state,set}){const c=state.photos[0].canvas;set("x",0);set("y",0);set("w",c.width);set("h",c.height);state.start=null;},
  draw(phase,p,{state,values,set}){
    const c=state.photos[0].canvas,at=[p[0]*c.width,p[1]*c.height];
    if(phase==="cancel"){state.start=null;return;}
    if(phase==="down"){state.start={at,box:ratioBox(c,values),gesture:values.gesture};return;}
    if(!state.start)return;
    const {at:origin,box:[x,y,w,h],gesture}=state.start;
    const box=gesture==="Mover selección"
      ? [bound(x+at[0]-origin[0],0,c.width-w),bound(y+at[1]-origin[1],0,c.height-h),w,h]
      :gesture==="Cambiar tamaño"?[x,y,w+at[0]-origin[0],h+at[1]-origin[1]]:rectangle(origin,at);
    if(box[2]>=1&&box[3]>=1){
      const r=ratioBox(c,{...values,x:box[0],y:box[1],w:box[2],h:box[3]});
      ["x","y","w","h"].forEach((k,i)=>set(k,r[i]));
    }
    if(phase==="up")state.start=null;
  },
  render([{canvas:c}],v){
    const box=ratioBox(c,v),scale=Math.max(1,Math.max(c.width,c.height)/700);
    return {canvas:cropImage(c,...box),preview:drawGuide(c,ctx=>{
      const [x,y,w,h]=box;ctx.fillStyle="#13213688";
      ctx.fillRect(0,0,c.width,y);ctx.fillRect(0,y,x,h);ctx.fillRect(x+w,y,c.width-x-w,h);ctx.fillRect(0,y+h,c.width,c.height-y-h);
      guideRect(ctx,...box,scale);
    }),message:`Recorte de ${box[2]} × ${box[3]} px · X ${box[0]}, Y ${box[1]}.`};
  }
};
IM.rotacion={
  help:"Gira la imagen con el control de ángulo o en pasos de 90°. Elige si quieres ampliar el lienzo para conservar las esquinas.",
  fields:[slider("angle","Ángulo (°)",0,-180,180),buttonField("Girar 90° a la izquierda",({values,set})=>set("angle",((values.angle+450)%360)-180)),buttonField("Girar 90° a la derecha",({values,set})=>set("angle",((values.angle+630)%360)-180)),check("flipX","Voltear horizontalmente"),check("flipY","Voltear verticalmente"),check("expand","Ampliar lienzo",true),check("fill","Rellenar fondo"),tint("bg","Color de fondo"),formatField()],
  compare:true,
  render([{canvas:c}],v){
    const a=v.angle*Math.PI/180,s=Math.abs(Math.sin(a)),k=Math.abs(Math.cos(a));
    const w=v.expand?Math.ceil(c.width*k+c.height*s-1e-8):c.width,h=v.expand?Math.ceil(c.height*k+c.width*s-1e-8):c.height;
    const out=canvasOf(w,h),ctx=paint(out);
    if(v.fill){ctx.fillStyle=v.bg;ctx.fillRect(0,0,w,h);}
    ctx.translate(w/2,h/2);ctx.rotate(a);ctx.scale(v.flipX?-1:1,v.flipY?-1:1);ctx.drawImage(c,-c.width/2,-c.height/2);
    return out;
  }
};
IM.exposicion={
  help:"Ajusta el brillo general con Exposición. Usa Sombras y Luces para cambiar por separado las zonas oscuras y claras.",
  fields:[slider("ev","Exposición (EV)",0,-3,3,.1),slider("contrast","Contraste",0,-100,100),slider("shadows","Sombras",0,-100,100),slider("lights","Luces",0,-100,100),buttonField("Restablecer ajustes",({set})=>["ev","contrast","shadows","lights"].forEach(k=>set(k,0))),formatField()],
  compare:true,
  render([{canvas:c}],v){
    const exposure=2**v.ev,contrast=1+v.contrast/100,lookup=Uint8ClampedArray.from({length:256},(_,x)=>{
      const y=x/255,shift=4*y*(1-y)*(v.shadows/100*(1-y)**3+v.lights/100*y**3);
      return (((y+shift)*exposure-.5)*contrast+.5)*255;
    });
    return pixelEdit(c,d=>{for(let i=0;i<d.length;i+=4)for(let k=0;k<3;k++)d[i+k]=lookup[d[i+k]];});
  }
};
IM["pixel-art"]={
  help:"Elige un factor entero. Cada píxel se convierte en un bloque de igual color.",
  fields:[slider("scale","Factor",4,2,16)],
  compare:true,
  render([{canvas:c}],v){return resized(c,c.width*v.scale,c.height*v.scale,false);}
};
function trimBounds(src,v){
  const w=src.width,h=src.height,d=paint(src).getImageData(0,0,w,h).data;
  const ref=v.mode==="Transparencia"?[0,0,0,0]:v.mode==="Color de esquina"?[...d.slice(0,4)]:[...hexRGB(v.color),255];
  const same=i=>v.mode==="Transparencia"?d[i+3]<=v.tolerance:Math.max(Math.abs(d[i]-ref[0]),Math.abs(d[i+1]-ref[1]),Math.abs(d[i+2]-ref[2]),Math.abs(d[i+3]-ref[3]))<=v.tolerance;
  let l=w,t=h,r=-1,b=-1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(!same((y*w+x)*4)){l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y);}
  if(r<0)return null;
  return [Math.max(0,l-v.margin),Math.max(0,t-v.margin),Math.min(w-1,r+v.margin),Math.min(h-1,b+v.margin)];
}
IM["recortar-margenes"]={
  help:"Elige qué cuenta como borde. La tolerancia permite incluir pequeñas variaciones de color o transparencia.",
  compare:true,
  fields:[select("mode","Tipo de margen",["Color de esquina","Transparencia","Color elegido"]),tint("color","Color del margen"),slider("tolerance","Tolerancia",10,0,100),quantity("margin","Margen que se conserva (px)",0,0,2000),formatField()],
  render([{canvas:c}],v){
    const box=trimBounds(c,v);
    if(!box)return {canvas:c,message:"Toda la imagen coincide con el margen elegido. Ajusta el modo o la tolerancia."};
    const [x,y,r,b]=box,w=r-x+1,h=b-y+1;
    return {canvas:cropImage(c,x,y,w,h),message:`${w} × ${h} px · Recorte: arriba ${y}, derecha ${c.width-r-1}, abajo ${c.height-b-1}, izquierda ${x} px.`};
  }
};
IM.umbral={
  help:"Ajusta el umbral para definir qué píxeles quedan claros u oscuros. El histograma muestra la distribución de luminosidad.",
  fields:[slider("threshold","Umbral",128,0,255),check("invert","Invertir claros y oscuros")],
  compare:true,
  loaded({state}){state.hist=null;},
  render([{canvas:c}],v,{state}){
    state.hist ||= histogram(c);
    const result=pixelEdit(c,d=>{for(let i=0;i<d.length;i+=4){const light=luma(d[i],d[i+1],d[i+2])>=v.threshold;d[i]=d[i+1]=d[i+2]=light!==v.invert?255:0;}});
    return {canvas:result,graph:{canvas:graphInfo(state.hist,{threshold:v.threshold})}};
  }
};
const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
IM.tramado={
  help:"El tramado ordenado crea una cuadrícula regular. La difusión de error reparte el error de cada píxel entre sus vecinos.",
  fields:[select("method","Método",["Ordenado","Difusión de error"]),select("palette","Paleta",["Dos colores","Cuatro colores"]),tint("a","Color 1","#191823"),tint("b","Color 2","#ffffff"),tint("c","Color 3","#ba3144"),tint("d","Color 4","#e7a978"),slider("strength","Intensidad",75,0,100)],
  compare:true,
  render([{canvas:c}],v){
    const palette=[v.a,v.b,...(v.palette==="Cuatro colores"?[v.c,v.d]:[])].map(hexRGB);
    return pixelEdit(c,(d,w,h)=>{
      let row=new Float32Array((w+2)*3),next=new Float32Array((w+2)*3);
      for(let y=0;y<h;y++){
        for(let x=0;x<w;x++){
          const i=(y*w+x)*4,e=(x+1)*3;
          if(!d[i+3])continue;
          const shift=v.method==="Ordenado"?(bayer[(y%4)*4+x%4]-7.5)*v.strength/10:0;
          const sample=[0,1,2].map(k=>bound(d[i+k]+row[e+k]+shift,0,255));
          let best=palette[0],cost=Infinity;
          for(const candidate of palette){
            const dist=(candidate[0]-sample[0])**2+(candidate[1]-sample[1])**2+(candidate[2]-sample[2])**2;
            if(dist<cost){cost=dist;best=candidate;}
          }
          for(let k=0;k<3;k++){
            d[i+k]=best[k];
            if(v.method==="Difusión de error"){
              const error=(sample[k]-best[k])*v.strength/1600;
              row[e+3+k]+=7*error;next[e-3+k]+=3*error;next[e+k]+=5*error;next[e+3+k]+=error;
            }
          }
        }
        [row,next]=[next,row];next.fill(0);
      }
    });
  }
};
const curveChannels=["General","Rojo","Verde","Azul"];
const straightCurve=()=>[[0,0],[128,128],[255,255]];
function curvePoints(state,name){return (state.curves ||= {})[name] ||= straightCurve();}
function curveLookup(points){
  const out=new Uint8ClampedArray(256);
  let i=0;
  for(let x=0;x<256;x++){
    while(i<points.length-2&&x>points[i+1][0])i++;
    const [a,ya]=points[i],[b,yb]=points[i+1];
    out[x]=ya+(yb-ya)*(x-a)/(b-a);
  }
  return out;
}
async function readCurves(file){
  if(file.size>20000)throw Error("El archivo de curvas supera el límite de 20 KB.");
  let data;
  try{data=JSON.parse(await file.text());}catch{throw Error("Selecciona un JSON de curvas válido.");}
  const valid=points=>Array.isArray(points)&&points.length>=2&&points.length<=16&&points[0]?.[0]===0&&points.at(-1)?.[0]===255&&
    points.every((p,i)=>Array.isArray(p)&&p.length===2&&p.every(x=>Number.isInteger(x)&&x>=0&&x<=255)&&(!i||p[0]>points[i-1][0]));
  if(!data||!curveChannels.every(channel=>valid(data[channel])))throw Error("El archivo debe contener curvas válidas para los cuatro canales.");
  return Object.fromEntries(curveChannels.map(channel=>[channel,data[channel]]));
}
IM.curvas={
  help:"Pulsa o arrastra en el gráfico para ajustar un punto. Usa los campos si necesitas indicar valores precisos.",
  fields:[select("channel","Canal",curveChannels),quantity("x","Entrada (0–255)",128,0,255),quantity("y","Salida (0–255)",128,0,255),
    buttonField("Añadir o actualizar punto",ctx=>putCurvePoint(ctx,Math.round(ctx.values.x),Math.round(ctx.values.y))),
    buttonField("Borrar punto de entrada",({state,values})=>{const p=curvePoints(state,values.channel),i=p.findIndex(([x])=>x===Math.round(values.x));if(i>0&&i<p.length-1)p.splice(i,1);}),
    buttonField("Restablecer canal",({state,values})=>{(state.curves ||= {})[values.channel]=straightCurve();}),
    {...upload("curveFile","Abrir ajustes JSON",false,".json,application/json"),read:readCurves},formatField()],
  compare:true,
  loaded({state}){state.hist=null;},
  change(key,{state}){if(key==="curveFile"&&state.curveFile)state.curves=state.curveFile;},
  render([{canvas:c}],v,ctx){
    const {state}=ctx;state.hist ||= histogram(c);
    const [all,...rgb]=curveChannels.map(name=>curveLookup(curvePoints(state,name)));
    const current=curvePoints(state,v.channel);
    const result=pixelEdit(c,d=>{for(let i=0;i<d.length;i+=4)for(let k=0;k<3;k++)d[i+k]=rgb[k][all[d[i+k]]];});
    return {canvas:result,graph:{label:"Histograma y curva del canal seleccionado",canvas:graphInfo(state.hist,{curve:curveLookup(current),points:current}),bind:(el,ctx)=>bindCurve(el,ctx,current)}};
  },
  exports:[buttonField("Descargar ajustes JSON",(_,v,{state})=>saveFile("curvas.json",jsonFile(state.curves)))]
};
function putCurvePoint({state,values},x,y){
  const points=curvePoints(state,values.channel),i=points.findIndex(p=>p[0]===x);
  if(i>=0)points[i][1]=y;
  else if(points.length<16){points.push([x,y]);points.sort((a,b)=>a[0]-b[0]);}
}
function bindCurve(el,ctx,points){
  el.style.touchAction="none";el.style.cursor="crosshair";
  let selected=null;
  function move(e){
    const b=el.getBoundingClientRect(),px=(e.clientX-b.x)*320/b.width,py=(e.clientY-b.y)*145/b.height;
    const x=bound(Math.round((px-15)*255/290),0,255),y=bound(Math.round((130-py)*255/115),0,255);
    if(selected===null)selected=points.find(([a,z])=>Math.hypot((a-x)*290/255,(z-y)*115/255)<10)?.[0]??x;
    const i=points.findIndex(p=>p[0]===selected);
    let next=x;
    if(i===0||i===points.length-1)next=selected;
    else if(i>=0){next=bound(x,points[i-1][0]+1,points[i+1][0]-1);points.splice(i,1);}
    putCurvePoint(ctx,next,y);selected=next;ctx.set("x",next);ctx.set("y",y);
    const graph=graphInfo(ctx.state.hist,{curve:curveLookup(points),points});
    paint(el).drawImage(graph,0,0);
  }
  el.onpointerdown=e=>{if(e.button!==0)return;el.setPointerCapture(e.pointerId);move(e);};
  el.onpointermove=e=>{if(el.hasPointerCapture(e.pointerId))move(e);};
  el.onpointerup=e=>{if(selected===null)return;move(e);selected=null;ctx.render();};
  el.onpointercancel=()=>{selected=null;ctx.render();};
}
