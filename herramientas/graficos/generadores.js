"use strict";

G["poligonos-estrellas"] = {
  help:"Elige el número de lados o puntas y ajusta el redondeo.",
  fields:[choices("shape","Figura",["Polígono","Estrella"]),range("count","Lados o puntas",5,3,24),range("outer","Radio exterior",118,20,140),range("inner","Radio interior",56,5,140),range("angle","Rotación",0,0,360),range("round","Redondeo",0,0,45),color("fill","Relleno")],
  render(v) {
    const star = v.shape === "Estrella";
    const n = v.count * (star ? 2 : 1);
    const points = Array.from({length:n}, (_,i) => polar(150,150,star && i%2 ? v.inner : v.outer,(v.angle-90)*Math.PI/180+i*2*Math.PI/n));
    return svg(path(curvedPolygon(points,v.round/100),v.fill),300,300);
  },
  exports:[action("Descargar vértices",({values:v}) => {
    const star = v.shape === "Estrella", n = v.count*(star ? 2 : 1);
    const points = Array.from({length:n},(_,i)=>polar(150,150,star&&i%2?v.inner:v.outer,(v.angle-90)*Math.PI/180+i*2*Math.PI/n));
    download("vertices.csv","x,y\n"+points.join("\n"),"text/csv");
  })]
};
G.ondas = {
  help:"Ajusta las capas y la forma de la onda. El SVG se puede escalar a cualquier ancho.",
  fields:[range("amp","Amplitud",35,0,65),range("freq","Ondas",2,1,12),range("phase","Fase",0,0,360),range("layers","Capas",3,1,8),choices("mode","Estilo",["Relleno","Línea"]),color("fill","Color")],
  render(v) {
    return svg(Array.from({length:v.layers},(_,i) => {
      const d = Array.from({length:241},(_,j) => [j*2,gn(77+i*17+v.amp*Math.sin(j/240*v.freq*2*Math.PI+v.phase*Math.PI/180+i*.48))]);
      const filling = v.mode === "Relleno";
      return path("M"+d.map(point).join("L")+(filling?"V280H0Z":""),filling?v.fill:"none",`opacity="${gn(.35+.65*(i+1)/v.layers)}" stroke="${v.fill}" stroke-width="2"`);
    }).join(""),480,280);
  }
};
G["formas-organicas"] = {
  help:"Cambia la semilla para obtener otra silueta. Los mismos ajustes producen la misma forma.",
  fields:[num("seed","Semilla",120,1,2147483646),range("count","Puntos",8,3,35),range("variation","Irregularidad",34,0,80),range("smooth","Suavidad",80,0,100),color("fill","Relleno")],
  render(v) {
    let seed = Math.floor(v.seed);
    const p = Array.from({length:v.count},(_,i) => {
      seed = seed*16807%2147483647;
      return polar(150,150,100+v.variation*(seed/2147483647-.5),i*2*Math.PI/v.count);
    });
    const midpoint = (a,b) => a.map((x,i)=>gn((x+b[i])/2));
    const d = "M"+point(midpoint(p.at(-1),p[0]))+p.map((a,i) => {
      const next = p[(i+1)%p.length];
      const mid = midpoint(a,next);
      const strength = v.smooth/100;
      const control = a.map((x,k)=>gn(x+(a[k]-mid[k])*(1-strength)));
      return strength ? "Q"+point(control)+" "+point(mid) : "L"+point(a)+"L"+point(mid);
    }).join("")+"Z";
    return svg(path(d,v.fill),300,300);
  }
};
G.mandalas = {
  help:"Elige un motivo y repítelo alrededor del centro en uno o varios anillos.",
  fields:[choices("kind","Motivo",["Pétalo","Círculo","Rombo"]),range("rings","Anillos",4,1,8),range("count","Motivos por anillo",12,3,48),range("gap","Separación de anillos",15,4,17),range("size","Tamaño del motivo",24,3,40),range("angle","Giro entre anillos",12,0,90),color("stroke","Trazo")],
  render(v) {
    let content = circle(160,160,6,v.stroke);
    for (let ring=1;ring<=v.rings;ring++) for (let i=0;i<v.count;i++) {
      const a = i*360/v.count+ring*v.angle, x = 160 + v.gap*ring, s = v.size/2;
      const extra = `stroke="${v.stroke}" stroke-width="1.4" transform="rotate(${gn(a)} 160 160)"`;
      if (v.kind === "Círculo") content += circle(x,160,s,"none",extra);
      else if (v.kind === "Rombo") content += path(`M${x-s} 160L${x} ${160-s} ${x+s} 160 ${x} ${160+s}Z`,"none",extra);
      else content += path(`M${x-s} 160Q${x} ${160-2*s} ${x+s} 160Q${x} ${160+2*s} ${x-s} 160Z`,"none",extra);
    }
    return svg(content,320,320);
  }
};
function tile(v) {
  const s = v.size, h = v.grid === "Cuadrada" ? s : gn(s*Math.sqrt(3)), d = s/2;
  function motif(x,y) {
    if (v.motif === "Puntos") return circle(x,y,s*.19,v.ink);
    if (v.motif === "Cruces") return path(`M${x-d*.55} ${y}h${d*1.1}M${x} ${y-d*.55}v${d*1.1}`,"none",`stroke="${v.ink}" stroke-width="${s*.1}"`);
    return path(`M${x} ${y-d*.72}l${d*.72} ${d*.72}l-${d*.72} ${d*.72}l-${d*.72} -${d*.72}Z`,v.ink,`transform="rotate(${v.grid==="Triangular"?30:0} ${x} ${y})"`);
  }
  const points = v.grid === "Cuadrada" ? [[d,d]] : v.grid === "Triangular" ? [[0,0],[s,0],[d,h/2],[0,h],[s,h]] : [[d,h/6],[0,h*2/3],[s,h*2/3]];
  return {s,h,body:rect(0,0,s,h,v.bg)+points.map(p=>motif(...p)).join("")};
}
G["patrones-teselados"] = {
  help:"Prueba el motivo repetido y descarga la superficie o una única tesela.",
  fields:[choices("grid","Rejilla",["Cuadrada","Triangular","Hexagonal"]),choices("motif","Motivo",["Puntos","Cruces","Rombos"]),range("size","Tamaño de tesela",60,16,120),color("ink","Motivo","#b3232d"),color("bg","Fondo","#f5e9eb")],
  render(v) {
    const {s,h,body} = tile(v);
    return svg(`<defs><pattern id="tesela" patternUnits="userSpaceOnUse" width="${s}" height="${h}">${body}</pattern></defs>`+rect(0,0,400,300,"url(#tesela)"));
  },
  exports:[action("Descargar tesela",({values})=>{const {s,h,body}=tile(values); download("tesela.svg",svg(body,s,h));})]
};
function gradientDefs(v) {
  const stops = v.stops.split(/\r?\n/).filter(x=>x.trim()).map(row=>{
    const m = row.trim().match(/^(\d+(?:\.\d+)?)\s+((?:#[0-9a-f]{6})|(?:#[0-9a-f]{3}))(?:\s+(\d+(?:\.\d+)?))?$/i);
    if (!m || Number(m[1])>100 || Number(m[3]??100)>100) throw Error("Usa una parada por línea: posición 0–100, color HEX y opacidad opcional 0–100.");
    return [Number(m[1]), m[2], Number(m[3]??100)];
  }).sort((a,b)=>a[0]-b[0]);
  if(stops.length<2 || stops.length>32) throw Error("Introduce entre 2 y 32 paradas.");
  const body=stops.map(([pos,ink,opacity])=>`<stop offset="${pos}%" stop-color="${ink}" stop-opacity="${opacity/100}"/>`).join("");
  return v.kind==="Lineal"
    ? `<defs><linearGradient id="degradado" x1="${v.x1}%" y1="${v.y1}%" x2="${v.x2}%" y2="${v.y2}%">${body}</linearGradient></defs>`
    : `<defs><radialGradient id="degradado" cx="${v.x1}%" cy="${v.y1}%" fx="${v.x2}%" fy="${v.y2}%" r="${v.r}%">${body}</radialGradient></defs>`;
}
G["degradados-svg"] = {
  help:"Escribe una parada por línea. Por ejemplo, 50 #f25a62 80 para una parada al 50 % con opacidad del 80 %.",
  fields:[choices("kind","Tipo",["Lineal","Radial"]),area("stops","Paradas","0 #201e2a\n50 #b3232d\n100 #ffc6a8"),range("x1","Origen o centro X (%)",30,0,100),range("y1","Origen o centro Y (%)",30,0,100),range("x2","Destino o foco X (%)",70,0,100),range("y2","Destino o foco Y (%)",70,0,100),range("r","Radio radial (%)",65,1,100)],
  draw(phase,p,ctx) {
    if(phase==="up") {ctx.state.handle=null;return;}
    const [x,y]=p;
    const v=ctx.values;
    if(phase==="down") ctx.state.handle=distance(p,[v.x1*4,v.y1*3])<=distance(p,[v.x2*4,v.y2*3])?1:2;
    const position=ctx.state.handle;
    ctx.set("x"+position,Math.round(limit(x/4,0,100)));
    ctx.set("y"+position,Math.round(limit(y/3,0,100)));
    return true;
  },
  render(v) {
    const defs=gradientDefs(v),content=defs+rect(0,0,400,300,"url(#degradado)");
    const markers=path(`M${v.x1*4} ${v.y1*3}L${v.x2*4} ${v.y2*3}`,"none",'stroke="#fff" stroke-dasharray="4 3"')+
      circle(v.x1*4,v.y1*3,7,"#fff",'stroke="#20242c" stroke-width="2"')+
      circle(v.x2*4,v.y2*3,7,"#20242c",'stroke="#fff" stroke-width="2"');
    return {svg:svg(content),preview:svg(content+markers),defs};
  },
  exports:[action("Copiar defs",async (ctx,result)=>{await navigator.clipboard.writeText(result.defs);ctx.say("Degradado copiado.");})]
};
G.mascaras = {
  help:"Elige una máscara y mueve su centro para controlar qué partes conserva el resultado.",
  fields:[choices("source","Figura",["Rectángulo","Círculo","Estrella"]),choices("kind","Máscara",["Círculo","Rectángulo","Degradado"]),choices("mode","Modo",["Alfa","Luminancia"]),range("x","Centro X",200,0,400),range("y","Centro Y",150,0,300),range("size","Tamaño",125,5,250),color("fill","Color de la figura")],
  render(v) {
    const mode=v.mode==="Alfa"?"alpha":"luminance";
    const fade=mode==="alpha"?'stop-color="white" stop-opacity="0"':'stop-color="black"';
    const gradient=`<radialGradient id="transicion"><stop offset="0" stop-color="white"/><stop offset="1" ${fade}/></radialGradient>`;
    const shape = v.kind==="Rectángulo" ? rect(v.x-v.size,v.y-v.size,v.size*2,v.size*2,"white") : circle(v.x,v.y,v.size,v.kind==="Degradado"?"url(#transicion)":"white");
    const art = v.source==="Círculo" ? circle(200,150,134,v.fill) : v.source==="Estrella" ? path(curvedPolygon(Array.from({length:10},(_,i)=>polar(200,150,i%2?65:135,i*Math.PI/5-Math.PI/2))),v.fill) : rect(24,24,352,252,v.fill,'rx="24"');
    const defs=`<defs>${gradient}<mask id="recorte" maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="300" mask-type="${mode}">${shape}</mask></defs>`;
    return {svg:svg(defs+`<g mask="url(#recorte)">${art}</g>`),defs};
  },
  exports:[action("Copiar máscara",async (ctx,result)=>{await navigator.clipboard.writeText(result.defs);ctx.say("Máscara copiada.");})]
};
function textOnPath(d,text,size,offset,spacing,ink,anchor="middle") {
  return `<defs>${path(d,"none",'id="guia-texto"')}</defs><text fill="${ink}" text-anchor="${anchor}" font-family="system-ui,sans-serif" font-size="${size}" letter-spacing="${spacing}"><textPath href="#guia-texto" startOffset="${offset}%">${gx(text)}</textPath></text>`;
}
G["texto-trazado"] = {
  help:"Elige una guía o pega un SVG con trazado. Ajusta el texto y su posición en el recorrido.",
  fields:[line("text","Texto","Gráficos y SVG · SILENOS"),choices("kind","Guía",["Arco","Círculo","Trazado importado"]),file("upload","Cargar SVG",".svg,image/svg+xml"),area("source","O pega tu SVG"),range("size","Tamaño del texto",24,8,64),range("offset","Desplazamiento (%)",50,0,100),range("spacing","Espaciado",1,-3,12,.5),choices("direction","Dirección",["Normal","Inversa"]),color("ink","Color")],
  async change(id,ctx){ if(id==="upload"&&ctx.values.upload[0]) ctx.set("source",await readSVGFile(ctx.values.upload[0])); },
  render(v) {
    const inv=v.direction==="Inversa";
    let d=inv?"M350 200 Q200 -38 50 200":"M50 200 Q200 -38 350 200",box=[0,0,400,300];
    if(v.kind==="Círculo") d=`M200 40a110 110 0 1 ${inv?0:1} 0 220a110 110 0 1 ${inv?0:1} 0 -220`;
    if(v.kind==="Trazado importado") {
      const root=safeSVG(v.source), p=root.querySelector("path");
      d=p?.getAttribute("d");
      if(!d) throw Error("El SVG debe incluir un elemento path.");
      box=viewBox(root);
      if(inv) d=reverseSampledPath(d);
    }
    const body=textOnPath(d,v.text,v.size,v.offset,v.spacing,v.ink);
    const wrapper=content=>`<svg xmlns="${GS}" viewBox="${box.join(" ")}">${content}</svg>`;
    return {svg:wrapper(body),preview:wrapper(path(d,"none",'stroke="#8892a3" stroke-dasharray="4 5"')+body)};
  }
};
function reverseSampledPath(d) {
  const el=document.createElementNS(GS,"path"); el.setAttribute("d",d);
  const length=el.getTotalLength();
  const step=Math.min(512,Math.max(2,Math.ceil(length/2)));
  return "M"+Array.from({length:step+1},(_,i)=>{const p=el.getPointAtLength(length*(1-i/step));return `${gn(p.x)} ${gn(p.y)}`;}).join("L");
}
G["sellos-emblemas"] = {
  help:"Personaliza el texto, el borde y el símbolo central del sello.",
  fields:[line("text","Texto curvo","GRÁFICOS · SILENOS"),line("center","Texto central","DISEÑO"),choices("border","Borde",["Circular","Hexagonal","Doble círculo"]),choices("symbol","Símbolo",["Estrella","Rombo","Círculo","Sin símbolo"]),range("weight","Grosor",4,1,14),range("size","Tamaño del texto curvo",20,8,36),color("ink","Tinta")],
  render(v) {
    const edge=`stroke="${v.ink}" stroke-width="${v.weight}"`;
    const poly=(n,r)=>curvedPolygon(Array.from({length:n},(_,i)=>polar(160,160,r,i*2*Math.PI/n-Math.PI/2)));
    let content=v.border==="Hexagonal"?path(poly(6,145),"none",edge):circle(160,160,145,"none",edge);
    if(v.border==="Doble círculo") content+=circle(160,160,135,"none",edge);
    content+=textOnPath("M53 164A107 107 0 1 1 267 164",v.text,v.size,50,2,v.ink);
    if(v.symbol==="Círculo") content+=circle(160,150,26,v.ink);
    if(v.symbol==="Rombo") content+=path("M160 116L194 150L160 184L126 150Z",v.ink);
    if(v.symbol==="Estrella") content+=path(curvedPolygon(Array.from({length:10},(_,i)=>polar(160,150,i%2?16:34,i*Math.PI/5-Math.PI/2))),v.ink);
    return svg(content+label(160,222,v.center,`text-anchor="middle" fill="${v.ink}" font-size="19" font-weight="700"`),320,320);
  },
  exports:[action("Descargar PNG",ctx=>ctx.png())]
};
G["diagramas-venn"] = {
  help:"Escribe una etiqueta para cada conjunto o intersección. Usa una línea por región, en el orden indicado.",
  fields:[choices("count","Conjuntos",["2","3"],"3"),area("labels","Regiones: A, B, A∩B, C, A∩C, B∩C, A∩B∩C","A\nB\nA y B\nC\nA y C\nB y C\nA, B y C"),color("a","Color A","#fda4af"),color("b","Color B","#93c5fd"),color("c","Color C","#fde68a")],
  render(v) {
    const three=v.count==="3", y=three?113:148;
    const regions=three?[[94,95],[306,95],[200,66],[200,258],[143,190],[257,190],[200,150]]:[[96,148],[304,148],[200,148]];
    const names=v.labels.split(/\r?\n/);
    let body=circle(145,y,98,v.a,'fill-opacity=".63" stroke="#172133"')+circle(255,y,98,v.b,'fill-opacity=".63" stroke="#172133"');
    if(three) body+=circle(200,194,98,v.c,'fill-opacity=".63" stroke="#172133"');
    return svg(body+regions.map(([x,y],i)=>label(x,y,names[i]||"",'text-anchor="middle" fill="#171a23" font-size="13"')).join(""));
  }
};
