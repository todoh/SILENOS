export async function minifySource(lang,source) {
  if(lang==="JavaScript"){
    const {minify}=await import("terser");
    return [(await minify(source,{compress:true,mangle:true,format:{comments:"some"}})).code,"js"];
  }
  if(lang==="HTML"){
    const {minify}=await import("./node_modules/html-minifier-terser/dist/htmlminifier.esm.bundle.js");
    return [await minify(source,{collapseWhitespace:true,conservativeCollapse:true,removeComments:true,keepClosingSlash:true}),"html"];
  }
  const {minify}=await import("csso");
  return [minify(source,{restructure:false}).css,"css"];
}

