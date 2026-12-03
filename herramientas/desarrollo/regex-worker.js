self.onmessage=({data:v})=>{
  try {
    const regex=new RegExp(v.pattern,v.flags);
    const matches=[];
    const replaced=v.source.replace(regex,(...args)=>{
      const groups=typeof args.at(-1)==="object"?args.pop():undefined;
      const offset=args.at(-2);
      if(matches.length<2000) matches.push({text:args[0],offset,captures:args.slice(1,-2),groups});
      return args[0];
    });
    self.postMessage({matches,replaced:matches.length?v.source.replace(regex,v.replacement):replaced,limited:matches.length===2000});
  }catch(error){self.postMessage({error:error.message});}
};

