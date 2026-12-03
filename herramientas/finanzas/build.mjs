import {build} from "esbuild";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
import {readdir,readFile,writeFile} from "node:fs/promises";
const root=fileURLToPath(new URL(".",import.meta.url));
const groups={precios:"prices",comercio:"commerce",contabilidad:"accounting",tesoreria:"treasury",financiacion:"financing"};
const packages=new Set();
for(const [group,exported] of Object.entries(groups)){
  const built=await build({
    absWorkingDir:root,
    stdin:{contents:`import {mount} from "./interfaz.js"; import {${exported}} from "./${group}.js"; mount(${exported});`,resolveDir:root},
    bundle:true,format:"iife",minify:true,legalComments:"linked",platform:"browser",target:"es2022",
    outfile:resolve(root,"dist",group+".js"),metafile:true
  });
  for(const path of Object.keys(built.metafile.inputs)){
    const match=path.match(/(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)/);
    if(match)packages.add(match[1]);
  }
}
const notices=[];
for(const name of [...packages].sort()){
  const folder=resolve(root,"node_modules",name);
  const license=(await readdir(folder)).find(file=>/^(license|licence|copying)(\.[a-z]+)?$/i.test(file));
  if(license)notices.push(name+"\n"+await readFile(resolve(folder,license),"utf8"));
}
await writeFile(resolve(root,"dist","LICENCIAS.txt"),notices.join("\n\n"+ "—".repeat(36)+"\n\n"));

