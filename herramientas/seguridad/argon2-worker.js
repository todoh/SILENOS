import {argon2id,argon2Verify} from "hash-wasm";

self.onmessage=async({data:{operation,params}})=>{
  try{
    const output=await (operation==="verify"?argon2Verify(params):argon2id(params));
    self.postMessage({output});
  }catch(error){self.postMessage({error:error.message});}
};

