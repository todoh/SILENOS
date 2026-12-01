"use strict";

const pct=(p)=>p.map(n=>n*100);
const unitBox=(a,b)=>rectangle(a,b).map(n=>Math.round(n*1000)/1000);
function fromPercent(src,r){return [Math.round(r[0]*src.width/100),Math.round(r[1]*src.height/100),Math.round(r[2]*src.width/100),Math.round(r[3]*src.height/100)];}
function annotationBox(v){return [v.x,v.y,Math.max(0,Math.min(v.w,100-v.x)),Math.max(0,Math.min(v.h,100-v.y))];}
const regionFields=()=>[slider("x","Izquierda (%)",25,0,99,.5),slider("y","Arriba (%)",25,0,99,.5),slider("w","Ancho (%)",35,1,100,.5),slider("h","Alto (%)",30,1,100,.5)];
function editRegionsLoaded({state}){state.items=[];state.temp=null;state.start=null;}
function addEdit(state,item){
  if(state.items.length>=150)throw Error("Hay un máximo de 150 elementos.");
  state.items.push(item);
}
function drawBox(phase,p,{state,values,set},build){
  if(phase==="cancel"){state.temp=null;state.start=null;return;}
  if(phase==="down"){state.start=pct(p);return;}
  if(!state.start)return;
  const box=unitBox(state.start,pct(p));
  if(phase==="move"){state.temp=build(box,values,state);return;}
  const item=build(box,values,state);
  state.start=null;state.temp=null;
  if(box[2]<.12||box[3]<.12||state.items.length>=150)return;
  addEdit(state,item);
  ["x","y","w","h"].forEach((k,i)=>set(k,box[i]));
}
function censorRegion(canvas,region){
  const [x,y,w,h]=fromPercent(canvas,region.box);
  if(w<1||h<1)return;
  const ctx=paint(canvas);
  if(region.kind==="Cubrir"){
    ctx.clearRect(x,y,w,h);ctx.fillStyle=region.color;ctx.fillRect(x,y,w,h);return;
  }
  const cut=cropImage(canvas,x,y,w,h);
  if(region.kind==="Pixelar"){
    const size=Math.max(2,region.level),mini=resized(cut,Math.max(1,Math.floor(w/size)),Math.max(1,Math.floor(h/size)));
    ctx.save();ctx.imageSmoothingEnabled=false;ctx.clearRect(x,y,w,h);ctx.drawImage(mini,x,y,w,h);ctx.restore();return;
  }
  const padding=region.level*2,layer=canvasOf(w+padding*2,h+padding*2),lc=paint(layer);
  lc.drawImage(cut,0,0,1,h,0,padding,padding,h);
  lc.drawImage(cut,w-1,0,1,h,w+padding,padding,padding,h);
  lc.drawImage(cut,0,0,w,1,padding,0,w,padding);
  lc.drawImage(cut,0,h-1,w,1,padding,h+padding,w,padding);
  lc.drawImage(cut,0,0,1,1,0,0,padding,padding);
  lc.drawImage(cut,w-1,0,1,1,w+padding,0,padding,padding);
  lc.drawImage(cut,0,h-1,1,1,0,h+padding,padding,padding);
  lc.drawImage(cut,w-1,h-1,1,1,w+padding,h+padding,padding,padding);
  lc.drawImage(cut,padding,padding);
  const blur=canvasOf(w,h),bc=paint(blur);
  bc.filter=`blur(${region.level}px)`;bc.drawImage(layer,-padding,-padding);
  ctx.clearRect(x,y,w,h);ctx.drawImage(blur,x,y);
}
const censorItem=(box,v)=>({box,kind:v.kind,color:v.color,level:v.level});
IM["ocultar-zonas"]={
  help:"Arrastra sobre la imagen para añadir una región. Para tapar datos sensibles, elige Cubrir. Cada región conserva los ajustes con los que se creó.",
  fields:[select("kind","Efecto",["Cubrir","Difuminar","Pixelar"]),tint("color","Color de cobertura","#191820"),slider("level","Intensidad (px)",18,2,65),...regionFields(),
    buttonField("Añadir región",({state,values:v})=>addEdit(state,censorItem(annotationBox(v),v))),
    buttonField("Deshacer última región",({state})=>state.items?.pop()),buttonField("Quitar todas las regiones",({state})=>{state.items=[];}),formatField()],
  loaded:editRegionsLoaded,
  draw(phase,p,ctx){drawBox(phase,p,ctx,censorItem);},
  render([{canvas:c}],v,{state}){
    const canvas=copyCanvas(c);
    for(const item of state.items)censorRegion(canvas,item);
    const preview=state.temp?drawGuide(canvas,ctx=>guideRect(ctx,...fromPercent(c,state.temp.box),Math.max(1,c.width/700))):null;
    return {canvas,preview,message:`${state.items.length} regiones · ${dims(c)}.`};
  }
};
function annotationItem(box,v,state,start){
  return {box,kind:v.kind,color:v.color,level:v.level,text:v.text,num:String(state.items.filter(i=>i.kind==="Número").length+1),reverseX:start?.[0]>box[0],reverseY:start?.[1]>box[1]};
}
function renderAnnotation(c,n){
  const ctx=paint(c),[x,y,w,h]=fromPercent(c,n.box),line=Math.max(1,Math.min(c.width,c.height)*n.level/550);
  ctx.lineWidth=line;ctx.strokeStyle=n.color;ctx.fillStyle=n.color;ctx.lineCap="round";ctx.lineJoin="round";
  if(n.kind==="Rectángulo"){ctx.strokeRect(x,y,w,h);return;}
  if(n.kind==="Flecha"){
    const a=[n.reverseX?x+w:x,n.reverseY?y+h:y],b=[n.reverseX?x:x+w,n.reverseY?y:y+h];
    const angle=Math.atan2(b[1]-a[1],b[0]-a[0]),head=Math.min(Math.hypot(w,h)/2,line*4+3);
    ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);
    for(const rotation of [-.53,.53]){ctx.moveTo(...b);ctx.lineTo(b[0]-head*Math.cos(angle+rotation),b[1]-head*Math.sin(angle+rotation));}
    ctx.stroke();return;
  }
  const font=Math.max(8,line*5);
  ctx.font=`700 ${font}px system-ui`;
  if(n.kind==="Texto"){ctx.textBaseline="top";ctx.fillText(n.text,x,y,Math.max(1,w));return;}
  ctx.beginPath();ctx.arc(x+font*.75,y+font*.75,font*.75,0,2*Math.PI);ctx.fill();
  ctx.fillStyle="#fff";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(n.num,x+font*.75,y+font*.8);ctx.textAlign="start";
}
IM["anotar-capturas"]={
  help:"Arrastra para colocar una anotación. Usa su número para cargarla en los controles, cambiar su posición o eliminarla.",
  fields:[select("kind","Anotación",["Flecha","Rectángulo","Texto","Número"]),textField("text","Contenido","Nota"),tint("color","Color","#c32638"),slider("level","Grosor o tamaño",5,1,25),...regionFields(),
    buttonField("Añadir anotación",({state,values:v})=>addEdit(state,annotationItem(annotationBox(v),v,state))),
    quantity("selected","Número de anotación para editar",1,1,150),
    buttonField("Cargar esta anotación",({state,values:v,set})=>{
      const n=state.items[Math.round(v.selected)-1];if(!n)throw Error("Esa anotación aún no existe.");
      ["x","y","w","h"].forEach((k,i)=>set(k,n.box[i]));["kind","text","color","level"].forEach(k=>set(k,n[k]));
    }),
    buttonField("Actualizar posición y estilo",({state,values:v})=>{
      const n=state.items[Math.round(v.selected)-1];if(!n)throw Error("Esa anotación aún no existe.");
      Object.assign(n,{box:annotationBox(v),kind:v.kind,text:v.text,color:v.color,level:v.level});
    }),
    buttonField("Eliminar anotación",({state,values:v})=>state.items?.splice(Math.round(v.selected)-1,1)),
    buttonField("Deshacer última anotación",({state})=>state.items?.pop())],
  loaded:editRegionsLoaded,
  draw(phase,p,ctx){drawBox(phase,p,ctx,(box,v,s)=>annotationItem(box,v,s,s.start));},
  render([{canvas:c}],v,{state}){
    const canvas=copyCanvas(c);
    for(const item of state.items)renderAnnotation(canvas,item);
    const preview=state.temp?drawGuide(canvas,ctx=>guideRect(ctx,...fromPercent(c,state.temp.box),Math.max(1,c.width/700))):null;
    const details=Object.fromEntries(state.items.map((item,i)=>[String(i+1),item.kind+(item.kind==="Texto"?" · "+item.text:"")]));
    return {canvas,preview,details,message:`${state.items.length} anotaciones · ${dims(c)}.`};
  }
};
function sampleColor(p,ctx){
  const c=ctx.state.photos[0].canvas;
  const x=Math.min(c.width-1,Math.floor(p[0]*c.width)),y=Math.min(c.height-1,Math.floor(p[1]*c.height));
  const data=paint(c).getImageData(x,y,1,1).data;
  ctx.set("source",rgbHex(data));
}
const sourceColor=tint("source","Color de origen","#ffffff");
const tolerance=slider("tolerance","Tolerancia",35,0,255);
const sampleToggle=check("pick","Tomar color al pulsar la vista previa",true);
const colorDistance=(d,i,rgb)=>Math.max(Math.abs(d[i]-rgb[0]),Math.abs(d[i+1]-rgb[1]),Math.abs(d[i+2]-rgb[2]));
function colorPicker(phase,p,ctx){if(phase==="down"&&ctx.values.pick)sampleColor(p,ctx);return false;}
function floodColor(d,w,h,predicate){
  const marked=new Uint8Array(w*h),queue=new Uint32Array(w*h);
  let end=0,start=0;
  const visit=i=>{if(!marked[i]&&predicate(i*4)){marked[i]=1;queue[end++]=i;}};
  for(let x=0;x<w;x++){visit(x);visit((h-1)*w+x);}
  for(let y=0;y<h;y++){visit(y*w);visit(y*w+w-1);}
  while(start<end){
    const p=queue[start++],x=p%w;
    if(x)visit(p-1);if(x<w-1)visit(p+1);if(p>=w)visit(p-w);if(p<w*(h-1))visit(p+w);
  }
  return marked;
}
IM["eliminar-fondo"]={
  help:"Toca un punto del fondo para tomar su color. Limita el borrado a los bordes si el mismo tono aparece dentro del objeto.",
  fields:[sourceColor,sampleToggle,tolerance,slider("feather","Suavizado",12,0,100),check("edge","Solo zonas conectadas al borde",true)],
  compare:true,
  draw:colorPicker,
  render([{canvas:c}],v){
    const rgb=hexRGB(v.source),hard=v.tolerance,soft=v.feather;
    return pixelEdit(c,(d,w,h)=>{
      const candidate=i=>!d[i+3]||colorDistance(d,i,rgb)<=hard+soft;
      const marked=v.edge?floodColor(d,w,h,candidate):null;
      for(let i=0,p=0;i<d.length;i+=4,p++){
        if(marked&&!marked[p])continue;
        const dist=colorDistance(d,i,rgb);
        if(dist<=hard)d[i+3]=0;
        else if(soft)d[i+3]*=bound((dist-hard)/soft,0,1);
      }
    });
  }
};
IM["sustituir-color"]={
  help:"Toca la imagen para elegir el color de origen. Activa la vista de zonas para identificar los píxeles que coinciden.",
  fields:[sourceColor,sampleToggle,tint("target","Color de destino","#b3232d"),tolerance,select("mode","Reemplazo",["Conservar sombreado","Color plano"]),check("show","Resaltar zonas afectadas"),formatField()],
  compare:true,
  draw:colorPicker,
  render([{canvas:c}],v){
    const src=hexRGB(v.source),dst=hexRGB(v.target),sourceLuma=luma(...src);
    const canvas=pixelEdit(c,d=>{
      for(let i=0;i<d.length;i+=4)if(d[i+3]&&colorDistance(d,i,src)<=v.tolerance){
        const shift=v.mode==="Conservar sombreado"?luma(d[i],d[i+1],d[i+2])-sourceLuma:0;
        for(let k=0;k<3;k++)d[i+k]=dst[k]+shift;
      }
    });
    const preview=v.show?previewOf(pixelEdit(c,d=>{
      for(let i=0;i<d.length;i+=4)if(d[i+3]){const hit=colorDistance(d,i,src)<=v.tolerance;d[i]=hit?255:d[i]*.35;d[i+1]*=.35;d[i+2]=hit?155:d[i+2]*.35;}
    })):null;
    return {canvas,preview};
  }
};
function maskBase(src,imported){
  const mask=canvasOf(src.width,src.height),ctx=paint(mask);
  if(!imported){ctx.fillStyle="#fff";ctx.fillRect(0,0,src.width,src.height);return mask;}
  ctx.drawImage(imported,0,0,src.width,src.height);
  const pixels=ctx.getImageData(0,0,src.width,src.height),d=pixels.data;
  for(let i=0;i<d.length;i+=4){d[i+3]*=luma(d[i],d[i+1],d[i+2])/255;d[i]=d[i+1]=d[i+2]=255;}
  ctx.putImageData(pixels,0,0);return mask;
}
function brushStamp(state,p,v,prev){
  const mask=state.mask,ctx=paint(mask),x=p[0]*mask.width,y=p[1]*mask.height;
  const [sx,sy]=prev?[prev[0]*mask.width,prev[1]*mask.height]:[x,y];
  const r=Math.max(.5,v.brush*Math.min(mask.width,mask.height)/200);
  const steps=Math.max(1,Math.ceil(Math.hypot(x-sx,y-sy)/Math.max(1,r*.35)));
  ctx.save();ctx.globalCompositeOperation=v.brushMode==="Ocultar"?"destination-out":"source-over";
  for(let i=1;i<=steps;i++){
    const cx=sx+(x-sx)*i/steps,cy=sy+(y-sy)*i/steps;
    if(v.hardness<100){
      const gradient=ctx.createRadialGradient(cx,cy,0,cx,cy,r);
      gradient.addColorStop(v.hardness/100,"#fff");gradient.addColorStop(1,"#fff0");ctx.fillStyle=gradient;
    }else ctx.fillStyle="#fff";
    ctx.beginPath();ctx.arc(cx,cy,r,0,2*Math.PI);ctx.fill();
  }
  ctx.restore();
}
IM["mascara-transparencia"]={
  help:"Pinta sobre la imagen con Ocultar o Revelar. En una máscara importada, el blanco revela y el negro oculta.",
  fields:[upload("maskImage","Importar máscara desde imagen"),select("brushMode","Pincel",["Ocultar","Revelar"]),slider("brush","Tamaño del pincel (%)",14,1,80),slider("hardness","Dureza del pincel (%)",75,0,100),check("invert","Invertir máscara"),check("show","Ver máscara en escala de grises"),
    slider("x","Posición horizontal (%)",50,0,100),slider("y","Posición vertical (%)",50,0,100),
    buttonField("Aplicar pincel en esa posición",({state,values:v})=>{if(state.mask)brushStamp(state,[v.x/100,v.y/100],v);}),
    buttonField("Restablecer máscara",({state})=>{if(state.photos?.length)state.mask=maskBase(state.photos[0].canvas,state.maskImage?.canvas);})],
  loaded({state}){state.mask=maskBase(state.photos[0].canvas,state.maskImage?.canvas);state.previous=null;},
  change(key,{state}){if(key==="maskImage"&&state.photos?.length)state.mask=maskBase(state.photos[0].canvas,state.maskImage?.canvas);},
  draw(phase,p,{state,values:v}){
    if(phase==="cancel"||phase==="up"){state.previous=null;return;}
    brushStamp(state,p,v,state.previous);state.previous=p;
  },
  render([{canvas:c}],v,{state}){
    const mask=v.invert?pixelEdit(state.mask,d=>{for(let i=0;i<d.length;i+=4){d[i]=d[i+1]=d[i+2]=255;d[i+3]=255-d[i+3];}}):state.mask;
    const out=copyCanvas(c),ctx=paint(out);ctx.globalCompositeOperation="destination-in";ctx.drawImage(mask,0,0);
    const gray=()=>{
      const img=canvasOf(c.width,c.height),mc=paint(img);mc.fillStyle="#000";mc.fillRect(0,0,c.width,c.height);mc.drawImage(mask,0,0);return img;
    };
    return {canvas:out,preview:v.show?previewOf(gray()):null,gray};
  },
  exports:[buttonField("Descargar máscara gris",async r=>saveFile("mascara.png",await encodePhoto(r.gray())))]
};
const corners=[[.06,.06],[.94,.06],[.94,.94],[.06,.94]];
const cornerLabels=["Superior izquierda","Superior derecha","Inferior derecha","Inferior izquierda"];
function cornerIndex(v){return cornerLabels.indexOf(v.corner);}
function solveLinear(a){
  const n=a.length;
  for(let k=0;k<n;k++){
    let p=k;
    for(let i=k+1;i<n;i++)if(Math.abs(a[i][k])>Math.abs(a[p][k]))p=i;
    [a[k],a[p]]=[a[p],a[k]];
    if(Math.abs(a[k][k])<1e-10)throw Error("Ajusta las esquinas para formar un cuadrilátero válido.");
    const pivot=a[k][k];for(let j=k;j<=n;j++)a[k][j]/=pivot;
    for(let i=0;i<n;i++)if(i!==k){const f=a[i][k];for(let j=k;j<=n;j++)a[i][j]-=a[k][j]*f;}
  }
  return a.map(row=>row[n]);
}
function homography(points){
  const square=[[0,0],[1,0],[1,1],[0,1]];
  const turns=points.map(([x,y],i)=>{
    const b=points[(i+1)%4],c=points[(i+2)%4];
    return (b[0]-x)*(c[1]-b[1])-(b[1]-y)*(c[0]-b[0]);
  });
  if(turns.some(v=>v<=1e-5))throw Error("Las esquinas deben seguir el contorno en sentido horario y formar un cuadrilátero convexo.");
  return solveLinear(square.flatMap(([u,v],i)=>{
    const [x,y]=points[i];
    return [[u,v,1,0,0,0,-x*u,-x*v,x],[0,0,0,u,v,1,-y*u,-y*v,y]];
  }));
}
function rectify(c,points,w,h){
  const [a,b,k,d,e,f,g,j]=homography(points),out=canvasOf(w,h),ctx=paint(out);
  const src=paint(c).getImageData(0,0,c.width,c.height).data,image=ctx.createImageData(w,h),dst=image.data;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x/Math.max(1,w-1),v=y/Math.max(1,h-1),z=g*u+j*v+1;
    const sx=bound((a*u+b*v+k)/z*(c.width-1),0,c.width-1),sy=bound((d*u+e*v+f)/z*(c.height-1),0,c.height-1);
    const ix=Math.floor(sx),iy=Math.floor(sy),tx=sx-ix,ty=sy-iy,ex=Math.min(c.width-1,ix+1),ey=Math.min(c.height-1,iy+1);
    const p=(iy*c.width+ix)*4,q=(iy*c.width+ex)*4,r=(ey*c.width+ix)*4,s=(ey*c.width+ex)*4,t=(y*w+x)*4;
    const wp=(1-tx)*(1-ty)*src[p+3],wq=tx*(1-ty)*src[q+3],wr=(1-tx)*ty*src[r+3],ws=tx*ty*src[s+3],alpha=wp+wq+wr+ws;
    if(alpha){for(let m=0;m<3;m++)dst[t+m]=(src[p+m]*wp+src[q+m]*wq+src[r+m]*wr+src[s+m]*ws)/alpha;dst[t+3]=alpha;}
  }
  ctx.putImageData(image,0,0);return out;
}
IM.perspectiva={
  help:"Arrastra las cuatro esquinas sobre la imagen o introduce su posición. Alterna entre la selección y el resultado frontal.",
  fields:[select("view","Vista",["Selección","Resultado frontal"]),select("corner","Esquina",cornerLabels),slider("x","Posición X (%)",6,0,100,.1),slider("y","Posición Y (%)",6,0,100,.1),
    buttonField("Restablecer esquinas",ctx=>IM.perspectiva.loaded(ctx)),quantity("w","Ancho de salida (px)",640,1,3200),quantity("h","Alto de salida (px)",480,1,3200),formatField()],
  loaded({state,set}){
    state.corners=corners.map(p=>[...p]);state.drag=null;set("view","Selección");set("corner",cornerLabels[0]);set("x",6);set("y",6);
    if(state.photos?.length){const c=state.photos[0].canvas,s=Math.min(1,1800/Math.max(c.width,c.height));set("w",Math.max(1,Math.round(c.width*s)));set("h",Math.max(1,Math.round(c.height*s)));}
  },
  change(key,{state,values:v,set}){
    if(!state.corners)return;
    const i=cornerIndex(v);
    if(key==="corner"){set("x",state.corners[i][0]*100);set("y",state.corners[i][1]*100);}
    if(key==="x"||key==="y")state.corners[i]=[v.x/100,v.y/100];
  },
  draw(phase,p,{state,values:v,set}){
    if(v.view!=="Selección")return false;
    if(phase==="cancel"||phase==="up"){state.drag=null;return;}
    if(phase==="down")state.drag=state.corners.reduce((best,q,i)=>Math.hypot(q[0]-p[0],q[1]-p[1])<Math.hypot(state.corners[best][0]-p[0],state.corners[best][1]-p[1])?i:best,0);
    if(state.drag===null)return false;
    state.corners[state.drag]=p;set("corner",cornerLabels[state.drag]);set("x",Math.round(p[0]*1000)/10);set("y",Math.round(p[1]*1000)/10);
  },
  render([{canvas:c}],v,{state}){
    const points=state.corners.map(p=>[...p]);
    const overlay=drawGuide(c,ctx=>{
      const px=points.map(p=>[p[0]*c.width,p[1]*c.height]),s=Math.max(.5,Math.max(c.width,c.height)/540);
      ctx.strokeStyle="#245fda";ctx.lineWidth=3*s;ctx.beginPath();px.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.stroke();
      px.forEach(([x,y],i)=>{ctx.beginPath();ctx.arc(x,y,10*s,0,2*Math.PI);ctx.fillStyle=i===cornerIndex(v)?"#b3232d":"#245fda";ctx.fill();ctx.strokeStyle="#fff";ctx.lineWidth=2*s;ctx.stroke();ctx.fillStyle="#fff";ctx.font=`${12*s}px system-ui`;ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(i+1,x,y);});
    });
    let invalid="";
    try{homography(points);}catch(e){invalid=e.message;}
    if(invalid)return {canvas:c,preview:overlay,canExport:false,message:invalid};
    const w=Math.round(v.w),h=Math.round(v.h);
    return {canvas:c,preview:v.view==="Selección"?overlay:rectify(previewOf(c,1400),points,Math.max(1,Math.round(w*Math.min(1,1100/Math.max(w,h)))),Math.max(1,Math.round(h*Math.min(1,1100/Math.max(w,h))))),points,w,h,message:`Salida frontal: ${w} × ${h} px.`};
  },
  async save(r,v,{state}){
    const photo=state.photos[0],out=rectify(photo.canvas,r.points,r.w,r.h);
    saveFile(photo.name+"-perspectiva."+extension(v.format),await encodePhoto(out,v.format));
  }
};
