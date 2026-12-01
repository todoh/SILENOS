"use strict";

const dXMLAttrName=/^(?:[\p{L}_][\p{L}\p{M}\p{N}_.-]*)(?::[\p{L}_][\p{L}\p{M}\p{N}_.-]*)?$/u;
const dXMLNS="http://www.w3.org/2000/xmlns/";
const dXMLURI="http://www.w3.org/XML/1998/namespace";
function dXMLToJSON(source,preserve){
  if(/<!DOCTYPE|<!ENTITY/i.test(source))throw Error("Las declaraciones DOCTYPE y ENTITY no se admiten.");
  const doc=new DOMParser().parseFromString(source,"application/xml");
  const error=doc.getElementsByTagNameNS("http://www.mozilla.org/newlayout/xml/parsererror.xml","parsererror")[0];
  if(error)throw Error("XML no válido: "+error.textContent.trim().slice(0,1200));
  let count=0;
  function nodes(node,depth=0){
    if(++count>200000||depth>110)throw Error("El XML supera el límite de elementos o profundidad.");
    if(node.nodeType===1){
      const value={$name:node.nodeName};
      if(node.namespaceURI)value.$ns=node.namespaceURI;
      if(node.attributes.length)value.$attributes=[...node.attributes].map(a=>({name:a.name,value:a.value,...(a.namespaceURI?{ns:a.namespaceURI}:{})}));
      const c=[];
      for(const child of node.childNodes){
        if(child.nodeType===7||child.nodeType===8){if(!preserve)continue;}
        else if(![1,3,4].includes(child.nodeType))continue;
        if(child.nodeType===3&&!preserve&&!child.nodeValue.trim())continue;
        c.push(nodes(child,depth+1));
      }
      if(c.length)value.$children=c;
      return value;
    }
    if(node.nodeType===3)return {$text:node.nodeValue};
    if(node.nodeType===4)return {$cdata:node.nodeValue};
    if(node.nodeType===8)return {$comment:node.nodeValue};
    return {$pi:{target:node.target,data:node.data}};
  }
  return {root:nodes(doc.documentElement),count};
}
function dJSONToXML(data){
  const doc=document.implementation.createDocument(null,"",null);
  let count=0;
  function nameOf(name){if(typeof name!=="string"||!dXMLAttrName.test(name))throw Error("Nombre XML no válido: "+name);return name;}
  function add(node,parent,depth,env){
    if(++count>200000||depth>110)throw Error("La estructura supera el límite de elementos o profundidad.");
    if(!dPlainObject(node)){if(node!==null)parent.appendChild(doc.createTextNode(dString(node)));return;}
    if(dOwn(node,"$text")){parent.appendChild(doc.createTextNode(dString(node.$text)));return;}
    if(dOwn(node,"$cdata")){parent.appendChild(doc.createCDATASection(dString(node.$cdata)));return;}
    if(dOwn(node,"$comment")){
      const value=dString(node.$comment);
      if(value.includes("--")||value.endsWith("-"))throw Error("El comentario contiene una secuencia no válida en XML.");
      parent.appendChild(doc.createComment(value));return;
    }
    if(dOwn(node,"$pi")){
      if(!dPlainObject(node.$pi)||String(node.$pi.target).toLowerCase()==="xml")throw Error("Instrucción XML no válida.");
      parent.appendChild(doc.createProcessingInstruction(nameOf(node.$pi.target),dString(node.$pi.data)));return;
    }
    const name=nameOf(node.$name),attributes=node.$attributes??[],children=node.$children??[];
    if(!Array.isArray(attributes)||!Array.isArray(children))throw Error("$attributes y $children deben ser arrays.");
    const next=new Map(env);
    for(const a of attributes){
      if(!dPlainObject(a))throw Error("Cada atributo debe indicar name y value.");
      if(a.name==="xmlns"||a.name?.startsWith("xmlns:"))next.set(a.name.split(":")[1]||"",String(a.value));
    }
    const prefix=name.includes(":")?name.split(":")[0]:"",namespace=node.$ns??next.get(prefix)??null;
    if(prefix&&!namespace)throw Error("Falta la declaración del espacio de nombres para "+name+".");
    const element=doc.createElementNS(namespace||null,name);
    for(const a of attributes){
      const key=nameOf(a.name),p=key.includes(":")?key.split(":")[0]:"";
      const ns=key==="xmlns"||p==="xmlns"?dXMLNS:a.ns||(p?next.get(p):null);
      if(p&&!ns)throw Error("Falta el espacio de nombres del atributo "+key+".");
      element.setAttributeNS(ns||null,key,dString(a.value));
    }
    parent.appendChild(element);
    for(const item of children)add(item,element,depth+1,next);
  }
  function expand(name,value,depth=0){
    if(depth>110)throw Error("La estructura JSON es demasiado profunda.");
    const out={$name:name,$attributes:[],$children:[]};
    if(dPlainObject(value)){
      for(const [key,child] of Object.entries(value)){
        if(key.startsWith("@"))out.$attributes.push({name:key.slice(1),value:dString(child)});
        else if(key==="#text")out.$children.push({$text:dString(child)});
        else if(Array.isArray(child))for(const item of child)out.$children.push(expand(key,item,depth+1));
        else out.$children.push(expand(key,child,depth+1));
      }
    }else if(value!==null)out.$children.push({$text:dString(value)});
    return out;
  }
  let root=data;
  if(!dPlainObject(root))throw Error("El JSON necesita un objeto como raíz XML.");
  if(!dOwn(root,"$name")){
    const keys=Object.keys(root);
    if(keys.length!==1||Array.isArray(root[keys[0]]))throw Error('El JSON necesita una sola raíz, por ejemplo {"catalogo":{"producto":[...]}}.');
    root=expand(keys[0],root[keys[0]]);
  }
  add(root,doc,0,new Map([["xml",dXMLURI],["xmlns",dXMLNS]]));
  if(!doc.documentElement)throw Error("Se necesita un elemento XML como raíz.");
  const body=new XMLSerializer().serializeToString(doc);
  const verification=new DOMParser().parseFromString(body,"application/xml");
  if(verification.getElementsByTagNameNS("http://www.mozilla.org/newlayout/xml/parsererror.xml","parsererror").length)
    throw Error("Los datos contienen caracteres o declaraciones no válidos para XML.");
  return {text:'<?xml version="1.0" encoding="UTF-8"?>\n'+body,count};
}
DT["xml-json"]={
  main:true,
  fields:[dFile("source","Abrir XML o JSON",".xml,.json,.txt,text/xml,application/xml,application/json,text/plain"),dArea("source","Pega XML o JSON"),
    dSelect("direction","Dirección",["XML a JSON","JSON a XML"]),dCheck("preserve","Conservar espacios, comentarios e instrucciones internos",true),dNum("indent","Sangría JSON",2,0,8)],
  example:{source:'<catalogo xmlns="urn:catalogo"><producto id="001">Lápiz <marca>Vega</marca></producto><producto id="002">Papel</producto></catalogo>'},
  run(v){
    if(!v.source.trim())throw Error("Carga o pega un archivo XML o JSON.");
    if(v.source.length>3000000)throw Error("Los archivos XML o JSON de este conversor admiten hasta 3 millones de caracteres.");
    if(v.direction==="XML a JSON"){
      const {root,count}=dXMLToJSON(v.source,v.preserve);
      return {summary:dCount(count)+" nodos. El JSON conserva el orden del contenido y los atributos.",
        files:[dOutput("datos-xml.json",dJson(root,v.indent),"application/json")]};
    }
    const {text,count}=dJSONToXML(dParseJSON(v.source));
    return {summary:dCount(count)+" nodos XML generados.",files:[dOutput("datos.xml",text,"application/xml")]};
  }
};
