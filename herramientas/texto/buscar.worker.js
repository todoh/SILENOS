"use strict";

function txSearchMatches(v){
  try{
    const escape=value=>value.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
    let pattern=v.mode==="Expresión regular"?v.query:escape(v.query);
    if(v.word)pattern="(?<![\\p{L}\\p{M}\\p{N}_])(?:"+pattern+")(?![\\p{L}\\p{M}\\p{N}_])";
    const re=new RegExp(pattern,"gu"+(v.case?"":"i")+(v.multi?"m":""));
    const matches=[];
    let truncated=false,groupsSize=0;
    for(const m of v.source.matchAll(re)){
      if(matches.length>=10000){truncated=true;break;}
      const groups=m.slice(1),named=m.groups;
      groupsSize+=groups.reduce((n,g)=>n+(g?.length||0)+8,0);
      if(groupsSize>4000000)throw Error("Los grupos capturados son demasiado grandes. Acota la expresión.");
      matches.push({start:m.index,end:m.index+m[0].length,text:m[0],groups,named});
    }
    return {result:{matches,truncated}};
  }catch(e){return {error:e.message};}
}
if(typeof document==="undefined")self.onmessage=event=>self.postMessage(txSearchMatches(event.data));
