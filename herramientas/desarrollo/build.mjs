import {build} from "esbuild";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
import {readdir,readFile,writeFile,unlink} from "node:fs/promises";
const root=fileURLToPath(new URL(".",import.meta.url));
const output=resolve(root,"dist");
const previous=await readdir(output).catch(error=>{if(error.code==="ENOENT")return [];throw error;});
const bundled=await build({
  absWorkingDir:root,
  entryPoints:["inicio.js"],
  bundle:true,
  splitting:true,
  format:"esm",
  minify:true,
  legalComments:"linked",
  platform:"browser",
  target:"es2022",
  outdir:output,
  metafile:true,
  chunkNames:"[name]-[hash]"
});
const files=new Set(Object.keys(bundled.metafile.outputs).map(file=>file.split(/[\\/]/).at(-1)));
const dependencies=new Set(Object.keys(bundled.metafile.inputs).flatMap(file=>{
  const found=file.match(/(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)/);
  return found?[found[1]]:[];
}));
const notices=[];
for(const name of [...dependencies].sort()){
  const folder=resolve(root,"node_modules",name);
  const license=(await readdir(folder)).find(file=>/^(license|licence|copying)(\.[a-z]+)?$/i.test(file));
  if(license)notices.push(name+"\n"+await readFile(resolve(folder,license),"utf8"));
}
await writeFile(resolve(output,"LICENCIAS.txt"),notices.join("\n\n"+ "—".repeat(36)+"\n\n"));
files.add("LICENCIAS.txt");
for(const file of previous)if(!files.has(file)&&/^[\w-]+\.js(?:\.LEGAL\.txt)?$/.test(file))await unlink(resolve(output,file));

