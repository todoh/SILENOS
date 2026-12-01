"use strict";

importScripts("datos.js?v=datos-1","tablas.js?v=datos-1","estructuras.js?v=datos-1");

self.onmessage=async({data})=>{
  try{
    const tool=DT[data.id];
    if(!tool)throw Error("Esta herramienta no se pudo cargar.");
    const result=await tool.run(data.values,(fraction,status)=>self.postMessage({fraction,status}));
    let size=0;
    for(const file of result.files||[]){
      size+=file.data instanceof Blob?file.data.size:file.data.length;
      if(size>80000000)throw Error("Las descargas superan el tamaño máximo. Procesa el archivo por partes.");
    }
    self.postMessage({result});
  }catch(e){self.postMessage({error:e.message||"No se pudieron procesar los datos."});}
};
