"use strict";
importScripts("motor.js?v=archivos-1","paquetes.js?v=archivos-1","operaciones.js?v=archivos-1");
self.onmessage=async({data})=>{
 try{
  const tool=AR[data.id];
  if(!tool)throw Error("No se encontró la herramienta.");
  const values=data.example?{...data.values,...await tool.example()}:data.values;
  const result=await tool.run(values,(fraction,status)=>self.postMessage({fraction,status}));
  self.postMessage({result,example:data.example?values:null});
 }catch(e){self.postMessage({error:e.message||"No se pudo completar la operación."});}
};
