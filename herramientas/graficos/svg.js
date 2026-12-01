"use strict";

const G = {};
const GS = "http://www.w3.org/2000/svg";
const gx = value => String(value).replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"})[char]);
const gn = value => Number(Number(value).toFixed(3));
const svg = (content, width = 400, height = 300, extra = "") =>
  `<svg xmlns="${GS}" viewBox="0 0 ${width} ${height}" ${extra}>${content}</svg>`;
const path = (d, fill, extra = "") => `<path d="${gx(d)}" fill="${gx(fill)}" ${extra}/>`;
const circle = (x,y,r,fill,extra="") => `<circle cx="${gn(x)}" cy="${gn(y)}" r="${gn(r)}" fill="${gx(fill)}" ${extra}/>`;
const rect = (x,y,w,h,fill,extra="") => `<rect x="${gn(x)}" y="${gn(y)}" width="${gn(w)}" height="${gn(h)}" fill="${gx(fill)}" ${extra}/>`;
const label = (x,y,value,extra="") => `<text x="${gn(x)}" y="${gn(y)}" font-family="system-ui,sans-serif" ${extra}>${gx(value)}</text>`;
const polar = (x, y, radius, angle) => [gn(x + radius * Math.cos(angle)), gn(y + radius * Math.sin(angle))];
const point = pair => pair.join(" ");
const serial = node => new XMLSerializer().serializeToString(node);
const bytes = value => new TextEncoder().encode(value).length;
const f = (id, name, type, value, ...args) => ({id,name,type,value,args});
const range = (id,name,value,min,max,step=1) => f(id,name,"range",value,min,max,step);
const num = (id,name,value,min=-10000,max=10000,step=1) => f(id,name,"number",value,min,max,step);
const choices = (id,name,options,value=options[0]) => f(id,name,"select",value,...options);
const color = (id,name,value="#b3232d") => f(id,name,"color",value);
const area = (id,name,value="") => f(id,name,"textarea",value);
const line = (id,name,value="") => f(id,name,"text",value);
const file = (id,name,accept,multiple=false) => f(id,name,"file",null,accept,multiple);
const action = (name,run) => ({name,run});
const sampleSVG = svg('<rect x="70" y="45" width="260" height="210" rx="36" fill="#24242b"/><path d="M110 201 C146 66 244 66 287 201 Q200 165 110 201 Z" fill="#e64047"/>');
const SVG_TAGS = new Set("svg g defs title desc symbol use path rect circle ellipse line polyline polygon text tspan textPath linearGradient radialGradient stop pattern clipPath mask marker filter feGaussianBlur feOffset feBlend feColorMatrix feComposite feFlood feMerge feMergeNode".split(" "));
const SVG_ATTR = new Set(("id class viewBox preserveAspectRatio width height x y x1 y1 x2 y2 cx cy r rx ry d points dx dy rotate transform fill fill-rule fill-opacity stroke stroke-width stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset stroke-opacity opacity color vector-effect clip-path clip-rule mask mask-type filter marker-start marker-mid marker-end font-family font-size font-weight font-style paint-order text-anchor dominant-baseline letter-spacing textLength lengthAdjust startOffset method spacing href gradientUnits gradientTransform spreadMethod fx fy fr offset stop-color stop-opacity patternUnits patternContentUnits patternTransform clipPathUnits maskUnits maskContentUnits markerUnits markerWidth markerHeight refX refY orient filterUnits primitiveUnits stdDeviation in in2 result mode type values operator k1 k2 k3 k4 flood-color flood-opacity").split(" "));
const SVG_PAINT = new Set("fill fill-rule fill-opacity stroke stroke-width stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset stroke-opacity opacity color vector-effect clip-path clip-rule mask mask-type filter marker-start marker-mid marker-end font-family font-size font-weight font-style paint-order text-anchor dominant-baseline letter-spacing stop-color stop-opacity".split(" "));
function safeSVG(source) {
  if (!source || source.length > 2500000) throw Error("Introduce un SVG de hasta 2,5 millones de caracteres.");
  if (/<!DOCTYPE|<!ENTITY/i.test(source)) throw Error("El SVG contiene una declaración XML no admitida.");
  const parsed = new DOMParser().parseFromString(source, "image/svg+xml");
  const root = parsed.documentElement;
  if (root.localName !== "svg" || parsed.querySelector("parsererror")) throw Error("El archivo debe contener un SVG válido.");
  const clean = node => {
    const el = document.createElementNS(GS, node.localName);
    function attribute(key,value) {
      if (key === "href" && !/^#[\w.:-]+$/.test(value)) return;
      if (/url\s*\(/i.test(value) && !/^url\(\s*#[\w.:-]+\s*\)$/i.test(value)) return;
      if (/[\\\u0000-\u001f]/.test(value) && !["d","points","viewBox"].includes(key)) return;
      el.setAttribute(key,value);
    }
    for (const attr of node.attributes) if(SVG_ATTR.has(attr.localName)) attribute(attr.localName,attr.value.trim());
    for (const declaration of (node.getAttribute("style") || "").split(";")) {
      const colon=declaration.indexOf(":");
      if(colon<0)continue;
      const key=declaration.slice(0,colon).trim().toLowerCase();
      if(SVG_PAINT.has(key))attribute(key,declaration.slice(colon+1).replace(/!important\s*$/i,"").trim());
    }
    for (const child of node.childNodes) {
      if (child.nodeType === 1 && SVG_TAGS.has(child.localName)) el.append(clean(child));
      if (child.nodeType === 3 && /^(text|tspan|textPath|title|desc)$/.test(node.localName)) el.append(document.createTextNode(child.data));
    }
    return el;
  };
  return clean(root);
}
function bounds(root) {
  const staging = root.cloneNode(true);
  staging.style.cssText = "position:fixed;left:-10000px;top:0;width:400px;height:300px;pointer-events:none";
  document.body.append(staging);
  try {
    const box = staging.getBBox();
    if (box.width || box.height) return [box.x,box.y,box.width,box.height];
  } finally { staging.remove(); }
  return viewBox(root);
}
function viewBox(root) {
  const box = (root.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
  if (box.length === 4 && box.every(Number.isFinite) && box[2] > 0 && box[3] > 0) return box;
  return [0,0,Number.parseFloat(root.getAttribute("width")) || 400,Number.parseFloat(root.getAttribute("height")) || 300];
}
function scopedIds(root, prefix) {
  const ids = new Map();
  if (root.id) { ids.set(root.id,prefix + "-0"); root.id = prefix + "-0"; }
  root.querySelectorAll("[id]").forEach((el,index) => {
    const id = prefix + "-" + (index + 1);
    if (!ids.has(el.id)) ids.set(el.id,id);
    el.id = id;
  });
  for (const el of [root,...root.querySelectorAll("*")]) {
    for (const attr of [...el.attributes]) {
      const value = attr.value;
      if (attr.name === "href" && value.startsWith("#")) el.setAttribute(attr.name,"#" + (ids.get(value.slice(1)) || prefix + "-missing"));
      else if (/^url\(/i.test(value)) el.setAttribute(attr.name,value.replace(/#([\w.:-]+)/, (_, id) => "#" + (ids.get(id) || prefix + "-missing")));
    }
  }
  return root;
}
function download(name,data,type="image/svg+xml") {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data],{type}));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),30000);
}
async function imageFrom(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally { URL.revokeObjectURL(url); }
}
function grid(size, width, height) {
  let d = "";
  for (let x = 0; x <= width; x += size) d += `M${x} 0V${height}`;
  for (let y = 0; y <= height; y += size) d += `M0 ${y}H${width}`;
  return path(d,"none",'stroke="#94a3b8" stroke-opacity=".55" stroke-width=".65"');
}
function curvedPolygon(points, rounding=0) {
  if (!rounding) return "M" + points.map(point).join("L") + "Z";
  const towards = (a,b) => a.map((v,i) => gn(v + (b[i]-v)*rounding));
  return "M" + points.map((p,i) => {
    const prev = points[(i+points.length-1)%points.length];
    const next = points[(i+1)%points.length];
    return point(towards(p,prev)) + "Q" + point(p) + " " + point(towards(p,next));
  }).join("L") + "Z";
}
