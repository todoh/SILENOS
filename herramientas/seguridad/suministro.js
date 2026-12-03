import {importSPKI} from "jose";
import {pki,certificates,checkConstraints} from "./certificados.js";
import {derToRaw,inclusion,leaf} from "./integridad.js";
import {area,text,file,choose,result,json,enc,dec,b64,from64,hex,fromHex,equal,digest,concat,label,input,read,nonempty} from "./motor.js";
async function fixtureKey(){
   const pair=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
   const pub=b64(await crypto.subtle.exportKey("spki",pair.publicKey));
   return {pair,pem:"-----BEGIN PUBLIC KEY-----\n"+pub+"\n-----END PUBLIC KEY-----"};
}
function toDER(raw){
   const parts=[raw.slice(0,32),raw.slice(32)];
   const encoded=parts.map(part=>{
     let i=0;
     while(i<31&&part[i]===0)i++;
     const tail=part.slice(i),value=tail[0]&128?concat(Uint8Array.of(0),tail):tail;
     return concat(Uint8Array.of(2,value.length),value);
   });
   return concat(Uint8Array.of(48,encoded[0].length+encoded[1].length),...encoded);
}
async function signFixture(key,data){return b64(toDER(new Uint8Array(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,data))));}
const algorithms={"ECDSA P-256":["ES256",{name:"ECDSA",hash:"SHA-256"}],"RSA SHA-256":["RS256","RSASSA-PKCS1-v1_5"],Ed25519:["EdDSA","Ed25519"]};
async function publicKey(pem,algorithm){return importSPKI(pem.trim(),algorithms[algorithm][0],{extractable:true});}
async function signature(key,alg,sig,bytes){
   const signature=from64(sig);
   return crypto.subtle.verify(algorithms[alg][1],key,alg==="ECDSA P-256"?derToRaw(signature,32):signature,bytes);
}
const pae=(type,payload)=>concat(enc("DSSEv1 "+enc(type).length+" "+type+" "+payload.length+" "),payload);
async function bundleFixture(){
   const source="Artefacto público de prueba SILENOS",a=await fixtureKey(),log=await fixtureKey();
   const bytes=enc(source),hash=await digest("SHA-256",bytes);
   const sig=await signFixture(a.pair.privateKey,bytes);
   const logID=await digest("SHA-256",await crypto.subtle.exportKey("spki",log.pair.publicKey));
   const body=enc(JSON.stringify({apiVersion:"0.0.1",kind:"hashedrekord",spec:{data:{hash:{algorithm:"sha256",value:hex(hash)}},signature:{content:sig,publicKey:{content:b64(enc(a.pem))}}}}));
   const integratedTime=Math.floor(Date.now()/1000),logIndex=0;
   const signaturePayload=enc(JSON.stringify({body:b64(body),integratedTime,logID:hex(logID),logIndex}));
   const root=await leaf(body);
   const checkpoint="Evidencia de prueba SILENOS\n1\n"+b64(root)+"\n";
   const checkpointSig=from64(await signFixture(log.pair.privateKey,enc(checkpoint)));
   const entry={logIndex,integratedTime,logId:{keyId:b64(logID)},canonicalizedBody:b64(body),inclusionPromise:{signedEntryTimestamp:await signFixture(log.pair.privateKey,signaturePayload)},inclusionProof:{logIndex,treeSize:1,rootHash:b64(root),hashes:[],checkpoint:{envelope:checkpoint+"\n— SILENOS "+b64(concat(logID.slice(0,4),checkpointSig))+"\n"}}};
   const bundle={mediaType:"application/vnd.dev.sigstore.bundle.v0.3+json",verificationMaterial:{publicKey:{hint:"silenos-demo"},tlogEntries:[entry]},messageSignature:{messageDigest:{algorithm:"SHA2_256",digest:b64(hash)},signature:sig}};
   return {source,key:a.pem,log:log.pem,bundle:JSON.stringify(bundle,null,2)};
}
function certDER(bundle){
   const material=bundle.verificationMaterial;
   return material?.certificate?.rawBytes?[material.certificate.rawBytes]:(material?.x509CertificateChain?.certificates||[]).map(x=>x.rawBytes);
}
function getMessageEnvelope(bundle){
   if(bundle.messageSignature&&bundle.dsseEnvelope)throw Error("El bundle debe declarar un único tipo de firma.");
   return bundle.dsseEnvelope;
}
async function verifyLog(entry,artifactHash,sig,key,trust,checks){
   const logKey=await publicKey(trust,"ECDSA P-256");
   const proof=entry.inclusionProof||null;
   const body=from64(entry.canonicalizedBody);
   const logId=hex(await digest("SHA-256",await crypto.subtle.exportKey("spki",logKey)));
   const suppliedId=hex(from64(entry.logId?.keyId||""));
   if(suppliedId!==logId){checks.push(label(false,"ID de la clave Rekor"));return null;}
   const doc=JSON.parse(dec(body));
   const record=doc.spec;
   let keyBound=false;
   if(record?.signature?.publicKey?.content){
     const keyText=dec(from64(record.signature.publicKey.content));
     const cert=certificates(keyText)[0];
     const raw=cert?cert.publicKey.rawData:await crypto.subtle.exportKey("spki",await publicKey(keyText,key.algorithm.name==="ECDSA"?"ECDSA P-256":key.algorithm.name==="Ed25519"?"Ed25519":"RSA SHA-256"));
     keyBound=equal(new Uint8Array(raw),new Uint8Array(await crypto.subtle.exportKey("spki",key)));
   }
   const recordHash=record?.data?.hash;
   const bound=doc.kind==="hashedrekord"&&recordHash?.algorithm==="sha256"&&recordHash.value.toLowerCase()===artifactHash&&equal(from64(record?.signature?.content||""),from64(sig))&&keyBound;
   checks.push(label(bound,"Vinculación de Rekor con digest, firma y clave"));
   if(!bound)return null;
   let promise=false;
   if(entry.inclusionPromise?.signedEntryTimestamp){
     const time=Number(entry.integratedTime),index=Number(entry.logIndex);
     if(!Number.isSafeInteger(time)||time<=0||!Number.isSafeInteger(index)||index<0)throw Error("Tiempo o índice de Rekor no válido.");
     const canonical=JSON.stringify({body:b64(body),integratedTime:time,logID:logId,logIndex:index});
     promise=await signature(logKey,"ECDSA P-256",entry.inclusionPromise.signedEntryTimestamp,enc(canonical));
     checks.push(label(promise,"Promesa firmada de inclusión Rekor"));
   }else checks.push(label(null,"Promesa firmada de inclusión Rekor"));
   if(proof){
     const computed=await inclusion(await leaf(body),Number(proof.logIndex),Number(proof.treeSize),proof.hashes.map(from64));
     const matches=Number(proof.logIndex)===Number(entry.logIndex)&&!!computed&&equal(computed,from64(proof.rootHash));
     checks.push(label(matches,"Prueba Merkle frente a la raíz del bundle"));
     if(proof.checkpoint?.envelope){
       const [checkpoint,signatures]=proof.checkpoint.envelope.split("\n\n");
       const parsed=checkpoint.split("\n");
       const expected=parsed.length>=3&&parsed[1]===String(proof.treeSize)&&equal(from64(parsed[2]),from64(proof.rootHash));
       let verified=false;
       if(expected&&signatures)for(const match of signatures.matchAll(/^—\s+\S+\s+([A-Za-z0-9+/=]+)$/gm)){
         const signed=from64(match[1]);
         if(signed.length<=4)continue;
         try{if(await signature(logKey,"ECDSA P-256",b64(signed.slice(4)),enc(checkpoint+"\n")))verified=true;}catch{continue;}
       }
       checks.push(label(!!verified,"Raíz autenticada por checkpoint firmado"));
     }else checks.push(label(null,"Raíz autenticada por checkpoint firmado"));
   }else checks.push(label(null,"Prueba de inclusión Merkle"));
   return promise?Number(entry.integratedTime):null;
}
function exactIdentity(cert,want){
   if(!want)return null;
   const san=cert.getExtension(pki.SubjectAlternativeNameExtension)?.names.items||[];
   return san.some(x=>["email","url"].includes(x.type)&&x.value===want);
}
function oidcIssuer(cert){
   const legacy=cert.getExtension("1.3.6.1.4.1.57264.1.1");
   const modern=cert.getExtension("1.3.6.1.4.1.57264.1.8");
   if(modern){
     const bytes=new Uint8Array(modern.value);
     if(bytes[0]!==12||bytes[1]!==bytes.length-2)return null;
     return dec(bytes.slice(2));
   }
   return legacy?dec(legacy.value):null;
}
async function provenanceFixture(){
   const source="Build firmado de prueba SILENOS",keys=await fixtureKey(),hash=hex(await digest("SHA-256",enc(source)));
   const provenance={_type:"https://in-toto.io/Statement/v1",subject:[{name:"demo.bin",digest:{sha256:hash}}],predicateType:"https://slsa.dev/provenance/v1",predicate:{buildDefinition:{buildType:"https://example.invalid/build",externalParameters:{repository:"https://example.invalid/silenos",ref:"refs/tags/v1"}},runDetails:{builder:{id:"https://example.invalid/ci"}}}};
   const type="application/vnd.in-toto+json",payload=enc(JSON.stringify(provenance));
   return {source,key:keys.pem,envelope:JSON.stringify({payloadType:type,payload:b64(payload),signatures:[{sig:await signFixture(keys.pair.privateKey,pae(type,payload))}]},null,2),repo:"https://example.invalid/silenos",ref:"refs/tags/v1",builder:"https://example.invalid/ci"};
}
function sbom(value){
   const doc=JSON.parse(value);
   const components=[];
   function walk(c,depth){
     if(depth>32||components.length>75000)throw Error("El inventario supera el límite de componentes o de profundidad.");
     for(const item of c||[]){
       const purl=item.purl||item.externalRefs?.find(x=>x.referenceType?.toLowerCase()==="purl")?.referenceLocator;
       const identity=purl?purl.split(/[?#]/,1)[0].replace(/@[^/]+$/,""):((item.group?item.group+"/":"")+(item.name||""));
       components.push({id:identity,nombre:item.name,version:item.version||item.versionInfo||null,purl:purl||null,ref:item["bom-ref"]||item.SPDXID||null,relacion:depth===0?"Sin determinar":"Anidado"});
       if(item.components)walk(item.components,depth+1);
     }
   }
   if(doc.bomFormat==="CycloneDX"){
     walk(doc.components,0);
     const root=doc.metadata?.component?.["bom-ref"];
     const direct=new Set(doc.dependencies?.find(x=>x.ref===root)?.dependsOn||[]);
     const graph=new Map((doc.dependencies||[]).map(x=>[x.ref,x.dependsOn||[]]));
     const explored=new Set(),pending=[...direct];
     for(let i=0;i<pending.length;i++){const ref=pending[i];if(explored.has(ref))continue;explored.add(ref);pending.push(...(graph.get(ref)||[]));}
     for(const component of components)if(direct.has(component.ref))component.relacion="Directo";else if(explored.has(component.ref))component.relacion="Transitivo";
   }else if(doc.spdxVersion?.startsWith("SPDX-2.")){
     walk(doc.packages,0);
     const root=new Set(doc.documentDescribes||[]);
     for(const entry of doc.relationships||[])if(entry.relationshipType==="DESCRIBES"&&entry.spdxElementId===doc.SPDXID)root.add(entry.relatedSpdxElement);
     const graph=new Map();
     for(const entry of doc.relationships||[]){
       let a,b;
       if(entry.relationshipType==="DEPENDS_ON"){a=entry.spdxElementId;b=entry.relatedSpdxElement;}
       if(entry.relationshipType==="DEPENDENCY_OF"){a=entry.relatedSpdxElement;b=entry.spdxElementId;}
       if(a){if(!graph.has(a))graph.set(a,[]);graph.get(a).push(b);}
     }
     const direct=new Set([...root].flatMap(x=>graph.get(x)||[])),all=new Set(),pending=[...direct];
     for(let i=0;i<pending.length;i++){const ref=pending[i];if(all.has(ref))continue;all.add(ref);pending.push(...(graph.get(ref)||[]));}
     for(const c of components)if(direct.has(c.ref))c.relacion="Directo";else if(all.has(c.ref))c.relacion="Transitivo";
   }else throw Error("El formato debe ser CycloneDX JSON o SPDX 2.x JSON.");
   return components;
}
const sriAlgs={"sha256":"SHA-256","sha384":"SHA-384","sha512":"SHA-512"};
const escape=value=>value.replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[x]));
function csp(value){
   const found=new Map(),ignored=[];
   for(const chunk of value.split(";")){
     const [key,...values]=chunk.trim().split(/\s+/);
     if(key){if(found.has(key.toLowerCase()))ignored.push(key);else found.set(key.toLowerCase(),values);}
   }
   return {found,ignored};
}
const cookieAttributes=new Set(["secure","httponly","samesite","domain","path","max-age","expires","partitioned"]);
function cookieAnalysis(line){
   const [first,...params]=line.split(";");
   const name=first.split("=")[0].trim();
   const map=new Map(params.map(x=>{const [key,...value]=x.trim().split("=");return [key.toLowerCase(),value.join("=")];}));
   const issues=[];
   if(!map.has("secure"))issues.push("Falta Secure");
   if(!map.has("httponly"))issues.push("Revisa si la aplicación necesita acceso desde JavaScript");
   if(!map.has("samesite"))issues.push("SameSite implícito");
   if(map.get("samesite")?.toLowerCase()==="none"&&!map.has("secure"))issues.push("SameSite=None requiere Secure");
   if(map.has("partitioned")&&!map.has("secure"))issues.push("Partitioned requiere Secure");
   if(name.startsWith("__Host-")&&(!map.has("secure")||map.has("domain")||map.get("path")!=="/"))issues.push("El prefijo __Host- requiere Secure, Path=/ y ausencia de Domain");
   if(name.startsWith("__Secure-")&&!map.has("secure"))issues.push("El prefijo __Secure- requiere Secure");
   return {nombre:name,atributos:[...map].filter(([key])=>cookieAttributes.has(key)).map(([key,v])=>v?key+"="+v:key),observaciones:issues};
}
function matchCSP(token,resource,page){
   if(token==="'self'")return resource.origin===page.origin||page.protocol==="http:"&&resource.protocol==="https:"&&resource.hostname===page.hostname&&!resource.port&&!page.port;
   if(token==="*")return ["http:","https:"].includes(resource.protocol);
   if(/^[a-z][a-z0-9+.-]*:$/i.test(token))return resource.protocol===token.toLowerCase()||token.toLowerCase()==="http:"&&resource.protocol==="https:";
   if(token.startsWith("'"))return false;
   const match=token.match(/^(?:(https?):\/\/)?(\*\.)?([a-z0-9.-]+|\*)(?::(\*|\d+))?(\/.*)?$/i);
   if(!match)return null;
   const [,scheme,subdomain,host,port,path]=match,expected=scheme?scheme+":":page.protocol;
   if(resource.protocol!==expected&&!(expected==="http:"&&resource.protocol==="https:"))return false;
   if(host!=="*"&&(subdomain?!resource.hostname.endsWith("."+host.toLowerCase()):resource.hostname!==host.toLowerCase()))return false;
   const actualPort=resource.port||(resource.protocol==="https:"?"443":"80");
   if(port!=="*"&&(port?actualPort!==port:!!resource.port))return false;
   if(!path)return true;
   const pathname=decodeURIComponent(resource.pathname);
   const allowed=decodeURIComponent(path);
   return allowed.endsWith("/")?pathname.startsWith(allowed):pathname===allowed;
}
export const supplyTools={
 "verificar-sigstore":{fields:{source:area("Texto para verificar"),archive:file("Artefacto binario"),bundle:area("Bundle Sigstore JSON"),bundleFile:file("Archivo bundle"),key:area("Clave pública de firma PEM para bundles con clave"),roots:area("Raíces Fulcio explícitas PEM"),log:area("Clave pública Rekor ECDSA PEM (opcional)"),identity:text("Identidad URI o correo esperados"),issuer:text("Emisor OIDC esperado"),algorithm:choose("Algoritmo de firma",Object.keys(algorithms))},action:"Verificar bundle",sample:bundleFixture,run:async v=>{
   const bundle=JSON.parse(v.bundleFile?await read(v.bundleFile):v.bundle);
   if(!/^application\/vnd\.dev\.sigstore\.bundle\.v0\.[123]\+json$/.test(bundle.mediaType||"")&&bundle.mediaType!=="application/vnd.dev.sigstore.bundle+json;version=0.1")throw Error("Versión de bundle Sigstore no admitida.");
   const bytes=await input(v,"archive","source"),hash=await digest("SHA-256",bytes),certs=certDER(bundle).map(raw=>new pki.X509Certificate(from64(raw)));
   const env=getMessageEnvelope(bundle);
   const leafCert=certs[0],rootCerts=certificates(v.roots);
   const key=leafCert?await publicKey(leafCert.publicKey.toString("pem"),v.algorithm):await publicKey(v.key,v.algorithm);
   const signed=bundle.messageSignature;
   if(!signed&&!env)throw Error("Falta la firma de artefacto o el sobre DSSE.");
   const payload=env?from64(env.payload):null;
   const offered=env?env.signatures.map(s=>s.sig):[signed.signature];
   let verified=false;
   for(const sig of offered)if(await signature(key,v.algorithm,sig,env?pae(env.payloadType,payload):bytes)){verified=true;break;}
   const subject=env?JSON.parse(dec(payload)):null;
   const matched=env?subject.subject?.some(s=>s.digest?.sha256?.toLowerCase()===hex(hash)):signed.messageDigest?.algorithm==="SHA2_256"?equal(hash,from64(signed.messageDigest.digest)):null;
   const checks=[label(verified,"Firma criptográfica"),label(matched===null?null:!!matched,"Digest del artefacto")];
   const entries=bundle.verificationMaterial?.tlogEntries||[];
   let trustedTime=null;
   if(entries.length&&v.log.trim()&&signed){
     for(const entry of entries.slice(0,10)){try{trustedTime=(await verifyLog(entry,hex(hash),signed.signature,key,v.log,checks))??trustedTime;}catch(error){checks.push(label(false,"Evidencia Rekor",error.message));}}
   }else checks.push(label(null,"Evidencia Rekor",env?"La evidencia de log DSSE queda sin comprobar en este perfil.":"Se requiere el bundle y la clave del registro."));
   if(leafCert){
     let path;
     if(rootCerts.length)try{path=await new pki.X509ChainBuilder({certificates:certs.slice(1)}).buildToAnchor(leafCert,{trustAnchors:rootCerts});}
     catch(error){checks.push(label(false,"Ancla Fulcio explícita",error.code||error.message));}
     else checks.push(label(null,"Ancla Fulcio explícita"));
     if(path){
       checks.push(label(true,"Ruta hasta ancla Fulcio"),...checkConstraints(path,{at:trustedTime?new Date(trustedTime*1000):new Date()}));
       if(!trustedTime)checks.push(label(null,"Hora histórica autenticada","La vigencia se ha comprobado a la hora actual."));
     }
     checks.push(label(exactIdentity(leafCert,v.identity),"Identidad del certificado",v.identity));
     checks.push(label(v.issuer?oidcIssuer(leafCert)===v.issuer:null,"Emisor OIDC",v.issuer));
   }else checks.push(label(true,"Clave pública aportada explícitamente"));
   return json({digest:hex(hash),tipo:env?"DSSE":"Firma de artefacto",comprobaciones:checks},{checks});
 }},
 "verificar-slsa":{fields:{source:area("Texto del artefacto"),archive:file("Archivo del artefacto"),envelope:area("Sobre DSSE JSON"),key:area("Clave pública de confianza PEM"),algorithm:choose("Algoritmo de firma",Object.keys(algorithms)),repo:text("Repositorio esperado"),ref:text("Referencia esperada"),builder:text("Constructor esperado")},action:"Verificar procedencia",sample:provenanceFixture,run:async v=>{
   const envelope=JSON.parse(v.envelope),payload=from64(envelope.payload);
   const key=await publicKey(v.key,v.algorithm);
   const signed=pae(envelope.payloadType,payload);
   if(!Array.isArray(envelope.signatures)||envelope.signatures.length>20)throw Error("Introduce un sobre DSSE válido con hasta 20 firmas.");
   let valid=false;
   for(const entry of envelope.signatures)if(await signature(key,v.algorithm,entry.sig,signed)){valid=true;break;}
   const statement=JSON.parse(dec(payload));
   const hash=hex(await digest("SHA-256",await input(v,"archive","source")));
   const p=statement.predicate, external=p?.buildDefinition?.externalParameters;
   const builder=p?.runDetails?.builder?.id;
   const repository=external?.repository||external?.workflow?.repository;
   const reference=external?.ref||external?.workflow?.ref;
   const checks=[
     label(valid,"Firma DSSE con clave aportada"),
     label(envelope.payloadType==="application/vnd.in-toto+json"&&statement._type==="https://in-toto.io/Statement/v1"&&statement.predicateType==="https://slsa.dev/provenance/v1","Tipo de atestación SLSA v1"),
     label(!!statement.subject?.some(x=>x.digest?.sha256?.toLowerCase()===hash),"SHA-256 del artefacto"),
     label(v.repo?v.repo===repository:null,"Política de repositorio",repository||"Campo ausente"),
     label(v.ref?v.ref===reference:null,"Política de referencia",reference||"Campo ausente"),
     label(v.builder?v.builder===builder:null,"Política de constructor",builder||"Campo ausente")
   ];
   return json({digest:hash,constructor:builder,referencia:reference,repositorio:repository,comprobaciones:checks},{checks});
 }},
 "comparar-sbom":{fields:{before:area("Inventario anterior JSON",'{"bomFormat":"CycloneDX","components":[{"name":"demo","version":"1.0","purl":"pkg:npm/demo@1.0"},{"name":"anterior","version":"2.0"}]}'),oldFile:file("Archivo anterior"),after:area("Inventario nuevo JSON",'{"spdxVersion":"SPDX-2.3","packages":[{"name":"demo","versionInfo":"1.1","externalRefs":[{"referenceType":"purl","referenceLocator":"pkg:npm/demo@1.1"}]},{"name":"nuevo","versionInfo":"1.0"}]}'),newFile:file("Archivo nuevo")},action:"Comparar componentes",run:async v=>{
   const old=sbom(v.oldFile?await read(v.oldFile):v.before),next=sbom(v.newFile?await read(v.newFile):v.after);
   const groups=items=>{const map=new Map();for(const x of items){if(!map.has(x.id))map.set(x.id,new Map());map.get(x.id).set(x.version,x);}return map;};
   const a=groups(old),b=groups(next),added=[],removed=[],changed=[];
   for(const [id,versions] of b){
     if(!a.has(id)){added.push(...versions.values());continue;}
     const earlier=a.get(id);
     const came=[...versions.values()].filter(x=>!earlier.has(x.version)),left=[...earlier.values()].filter(x=>!versions.has(x.version));
     if(came.length||left.length)changed.push({id,versionesAñadidas:came,versionesRetiradas:left});
   }
   for(const [id,versions] of a)if(!b.has(id))removed.push(...versions.values());
   return json({totales:{antes:old.length,despues:next.length},añadidos:added,eliminados:removed,cambiosVersion:changed},{message:added.length+" añadidos · "+removed.length+" eliminados · "+changed.length+" componentes con cambios de versión."});
 }},
 "integridad-sri":{fields:{source:area("Contenido exacto de script o CSS","console.log('SILENOS');"),archive:file("Archivo opcional"),url:text("URL del recurso","https://cdn.example.invalid/app.js"),type:choose("Etiqueta",["Script","CSS"]),algo:choose("Algoritmo",["sha384","sha256","sha512","Todos"]),expected:area("Atributo integrity o etiqueta HTML existente"),cross:choose("Crossorigin",["anonymous","use-credentials","Omitir"])},action:"Generar y comprobar SRI",run:async v=>{
   const bytes=await input(v,"archive","source");
   const fromTag=v.expected.match(/(?:^|\s)integrity\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
   const raw=(fromTag?(fromTag[1]??fromTag[2]):v.expected).trim();
   const tokens=raw.split(/\s+/).filter(Boolean).map(x=>x.match(/^(sha(?:256|384|512))-([A-Za-z0-9+/=]+)(?:\?.*)?$/)).filter(Boolean);
   const strongest=tokens.length?tokens.reduce((a,b)=>+a[1].slice(3)>+b[1].slice(3)?a:b)[1]:null;
   const list=v.algo==="Todos"?Object.keys(sriAlgs):[v.algo];
   const generated=await Promise.all(list.map(async alg=>alg+"-"+b64(await digest(sriAlgs[alg],bytes))));
   const checked=strongest?await digest(sriAlgs[strongest],bytes):null;
   const valid=checked?tokens.some(x=>x[1]===strongest&&equal(from64(x[2]),checked)):false;
   const url=escape(v.url.trim());
   if(!url||/^(?:javascript|data|vbscript):/i.test(v.url.trim())||/[\r\n\x00]/.test(v.url))throw Error("Introduce una URL HTTP(S) o una ruta de recurso válida.");
   const cross=v.cross==="Omitir"?"":' crossorigin="'+v.cross+'"';
   const attribute=' integrity="'+generated.join(" ")+'"'+cross;
   const tag=v.type==="Script"?'<script src="'+url+'"'+attribute+'></script>':'<link rel="stylesheet" href="'+url+'"'+attribute+'>';
   return result(tag,{name:"integridad-sri.html",checks:raw?[label(valid,"Integridad con el algoritmo reconocido más fuerte",strongest||"Sin hash compatible")]:[],message:"Se han usado los bytes exactos del recurso."});
 }},
 "auditar-csp":{fields:{headers:area("Cabeceras HTTP o política CSP","Content-Security-Policy: default-src 'self'; script-src 'self' https://static.example.invalid; object-src 'none'; base-uri 'self'; frame-ancestors 'none'\nSet-Cookie: __Host-session=ejemplo; Secure; HttpOnly; SameSite=Lax; Path=/"),page:text("URL de la página","https://app.example.invalid/"),resource:text("URL del recurso simulado","https://static.example.invalid/app.js"),type:choose("Tipo de recurso",["script","style","img","font","connect","frame","media","object","worker","manifest"])},action:"Auditar políticas y simular recurso",run:v=>{
   const policies=[],cookies=[],known=new Map();
   for(const line of nonempty(v.headers)){
     const match=line.match(/^([\w-]+):\s*(.*)$/);
     if(!match){if(/^HTTP\/\S+ \d+/.test(line))continue;policies.push({report:false,text:line});continue;}
     const name=match[1].toLowerCase(),value=match[2];
     known.set(name,value);
     if(name==="content-security-policy"||name==="content-security-policy-report-only")for(const policy of value.split(","))policies.push({report:name.endsWith("report-only"),text:policy});
     if(name==="set-cookie")cookies.push(cookieAnalysis(value));
   }
   const page=new URL(v.page),resource=new URL(v.resource,page);
   if(!["https:","http:"].includes(page.protocol))throw Error("La URL de la página debe ser HTTP o HTTPS.");
   const observations=policies.map(policy=>{
     const {found,ignored}=csp(policy.text),type=v.type;
     const order=type==="script"||type==="style"?[type+"-src-elem",type+"-src","default-src"]:type==="worker"?["worker-src","child-src","script-src","default-src"]:type==="frame"?["frame-src","child-src","default-src"]:[type+"-src","default-src"];
     const rule=order.find(x=>found.has(x)),set=found.get(rule);
     const complex=type==="script"&&set?.includes("'strict-dynamic'");
     const tested=set?.map(x=>matchCSP(x,resource,page));
     const mixed=page.protocol==="https:"&&resource.protocol==="http:";
     const allowed=complex||mixed?null:!set||tested.includes(true)?true:tested.includes(null)?null:false;
     const flags=[...["object-src","base-uri","frame-ancestors"].filter(x=>!found.has(x)).map(x=>"Falta "+x)];
     for(const [name,values] of found)if(values.some(x=>["'unsafe-inline'","'unsafe-eval'","*"].includes(x)))flags.push("Revisar fuentes amplias en "+name);
     return {modo:policy.report?"Report-Only":"Aplicada",directiva:rule||"Sin restricción para el tipo",resultado:allowed===null?"No comprobado":allowed?"Permitido":"Bloqueado",observaciones:flags,directivasDuplicadas:ignored};
   });
   const baseline=[["x-content-type-options","nosniff"],["referrer-policy","strict-origin-when-cross-origin"]].filter(([name])=>!known.has(name));
   const proposal=["Content-Security-Policy: default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",...baseline.map(([name,value])=>name+": "+value)].join("\n");
   const active=observations.filter(x=>x.modo==="Aplicada");
   return json({simulacion:{recurso:resource.href,politicas:observations,efecto:!active.length?"Sin política aplicada":active.some(x=>x.resultado==="Bloqueado")?"Bloqueado":active.some(x=>x.resultado==="No comprobado")?"No comprobado":"Permitido"},cookies,cabecerasAusentes:baseline.map(x=>x[0])},{files:[["propuesta-cabeceras.txt",proposal+"\n"]],message:"Simulación para una URL y un tipo de recurso. Los casos con contexto adicional quedan como no comprobados."});
 }}
};

