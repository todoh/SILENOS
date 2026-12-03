import "reflect-metadata";
import * as pki from "@peculiar/x509";
import {importSPKI} from "jose";
import {derToRaw,inclusion,leaf,node} from "./integridad.js";
import {area,text,file,choose,json,enc,dec,b64,from64,hex,fromHex,equal,digest,concat,date,pemBlocks,label,readBytes} from "./motor.js";
export {pki};
const params={name:"ECDSA",namedCurve:"P-256",hash:"SHA-256"};
function names(cert){return (cert.getExtension(pki.SubjectAlternativeNameExtension)?.names.items||[]).map(({type,value})=>({tipo:type,valor:value}));}
export function certificates(text){
   return pemBlocks(text,"CERTIFICATE").map(x=>new pki.X509Certificate(x.bytes));
}
async function loadCerts(text,file){
   if(!file)return certificates(text);
   const bytes=await readBytes(file);
   return bytes[0]===48?[new pki.X509Certificate(bytes)]:certificates(dec(bytes));
}
const afterDays=(date,n)=>new Date(date.getTime()+n*86400000);
async function certInfo(cert,at){
   const basic=cert.getExtension(pki.BasicConstraintsExtension);
   return {sujeto:cert.subject,emisor:cert.issuer,serie:cert.serialNumber,desde:cert.notBefore.toISOString(),hasta:cert.notAfter.toISOString(),diasRestantes:Math.floor((cert.notAfter-at)/86400000),SAN:names(cert),algoritmoFirma:cert.signatureAlgorithm,algoritmoClave:cert.publicKey.algorithm,usos:cert.getExtension(pki.KeyUsagesExtension)?.usages??null,EKU:cert.getExtension(pki.ExtendedKeyUsageExtension)?.usages??[],CA:basic?.ca||false,huellaCertificado:hex(await digest("SHA-256",cert.rawData)),huellaSPKI:hex(await digest("SHA-256",cert.publicKey.rawData))};
}
export async function makeChain(){
   const now=new Date(),start=afterDays(now,-1),until=afterDays(now,60);
   const rootKeys=await crypto.subtle.generateKey(params,true,["sign","verify"]);
   const keys=await crypto.subtle.generateKey(params,true,["sign","verify"]);
   const root=await pki.X509CertificateGenerator.createSelfSigned({serialNumber:"01",name:"CN=Raíz de prueba SILENOS",keys:rootKeys,notBefore:start,notAfter:until,signingAlgorithm:params,extensions:[new pki.BasicConstraintsExtension(true,2,true),new pki.KeyUsagesExtension(pki.KeyUsageFlags.keyCertSign|pki.KeyUsageFlags.cRLSign,true)]});
   const san=new pki.SubjectAlternativeNameExtension([{type:"dns",value:"silenos.example.invalid"}]);
   const cert=await pki.X509CertificateGenerator.create({serialNumber:"02",subject:"CN=silenos.example.invalid",issuer:root.subject,publicKey:keys.publicKey,signingKey:rootKeys.privateKey,notBefore:start,notAfter:until,signingAlgorithm:params,extensions:[san,new pki.ExtendedKeyUsageExtension([pki.ExtendedKeyUsage.serverAuth])]});
   const csr=await pki.Pkcs10CertificateRequestGenerator.create({name:"CN=silenos.example.invalid",keys,signingAlgorithm:params,extensions:[san]});
   return {cert:cert.toString("pem"),root:root.toString("pem"),csr:csr.toString("pem"),host:"silenos.example.invalid"};
}
const supportedCritical=new Set(["2.5.29.14","2.5.29.15","2.5.29.17","2.5.29.19","2.5.29.35","2.5.29.37"]);
export function checkConstraints(path,options={}){
   const checks=[];
   const at=options.at||new Date();
   path.forEach((certificate,i)=>{
     checks.push(label(+certificate.notBefore<=+at&&+at<=+certificate.notAfter,"Vigencia · "+certificate.subject));
     const unknown=certificate.extensions.filter(x=>x.critical&&!supportedCritical.has(x.type)).map(x=>x.type);
     if(unknown.length)checks.push(label(null,"Extensiones críticas adicionales",unknown.join(", ")));
     if(i>0){
       const constraints=certificate.getExtension(pki.BasicConstraintsExtension);
       const usages=certificate.getExtension(pki.KeyUsagesExtension);
       checks.push(label(!!constraints?.ca&&(!usages||!!(usages.usages&pki.KeyUsageFlags.keyCertSign)),"Permiso CA · "+certificate.subject));
       const depth=path.slice(1,i).filter(x=>x.subject!==x.issuer).length;
       if(constraints?.pathLength!==undefined)checks.push(label(depth<=constraints.pathLength,"Profundidad CA · "+certificate.subject));
     }
   });
   return checks;
}
function canonicalHost(host){
   const raw=host.trim().toLowerCase().replace(/\.$/,"");
   const value=raw.includes(":")&&!raw.startsWith("[")?"["+raw+"]":raw;
   if(/[\/\s?#@]/.test(value))throw Error("Introduce un nombre de host o una dirección IP.");
   return new URL("https://"+value).hostname;
}
function checkSAN(cert,host){
   const expected=canonicalHost(host);
   const ip=expected.startsWith("[")||/^\d+(?:\.\d+){3}$/.test(expected);
   return names(cert).some(({tipo,valor})=>{
     if(ip){try{return tipo==="ip"&&canonicalHost(valor)===expected;}catch{return false;}}
     if(tipo!=="dns")return false;
     const rule=valor.toLowerCase().replace(/\.$/,"");
     return rule.startsWith("*.")?expected.endsWith(rule.slice(1))&&expected.split(".").length===rule.split(".").length:expected===rule;
   });
}
function uint(value,amount){
   const out=new Uint8Array(amount);
   let n=BigInt(value);
   if(n<0n||n>=(1n<<BigInt(8*amount)))throw Error("Entero fuera de rango.");
   for(let i=amount-1;i>=0;i--){out[i]=Number(n&255n);n>>=8n;}
   return out;
}
async function consistency(oldSize,newSize,oldRoot,newRoot,proof){
   if(!Number.isSafeInteger(oldSize)||!Number.isSafeInteger(newSize)||oldSize<=0||oldSize>newSize||proof.length>64||proof.some(x=>x.length!==32)||oldRoot.length!==32||newRoot.length!==32)return false;
   if(oldSize===newSize)return !proof.length&&equal(oldRoot,newRoot);
   let f=BigInt(oldSize-1),s=BigInt(newSize-1);
   while(f&1n){f>>=1n;s>>=1n;}
   let first=f===0n?oldRoot:proof.shift(),second=first;
   if(!first)return false;
   for(const digest of proof){
     if(s===0n)return false;
     if((f&1n)||f===s){
       first=await node(digest,first);second=await node(digest,second);
       while(f&&!(f&1n)){f>>=1n;s>>=1n;}
     }else second=await node(second,digest);
     f>>=1n;s>>=1n;
   }
   return s===0n&&equal(first,oldRoot)&&equal(second,newRoot);
}
async function verifyCT(data,certificatesPEM,keyPEM){
   if(data.version!==0)throw Error("El formato SCT de esta vista admite Certificate Transparency v1.");
   const cert=certificates(certificatesPEM)[0];
   if(!cert||!keyPEM.trim())throw Error("Adjunta un certificado X.509 final y la clave pública PEM del registro.");
   const signature=from64(data.firmaTLS);
   const algorithm=signature[1];
   if(signature[0]!==4||![1,3].includes(algorithm)||signature.length!==4+signature[2]*256+signature[3])throw Error("Firma TLS SCT incompatible o truncada.");
   const key=await importSPKI(keyPEM.trim(),algorithm===3?"ES256":"RS256",{extractable:true});
   const spki=await crypto.subtle.exportKey("spki",key);
   const certificate=new Uint8Array(cert.rawData),ext=from64(data.extensiones||"");
   const msg=concat(Uint8Array.of(0,0),uint(data.timestamp,8),Uint8Array.of(0,0),uint(certificate.length,3),certificate,uint(ext.length,2),ext);
   const actual=signature.slice(4);
   const calculated=await crypto.subtle.verify(algorithm===3?{name:"ECDSA",hash:"SHA-256"}:"RSASSA-PKCS1-v1_5",key,algorithm===3?derToRaw(actual,32):actual,msg);
   return [label(equal(await digest("SHA-256",spki),from64(data.logID)),"ID del registro"),label(calculated,"Firma del SCT sobre entrada X.509"),label(null,"Inclusión en el árbol","Utiliza la vista Prueba de inclusión si dispones de la evidencia.")];
}
async function sshItems(v){
   const known=v.type==="known_hosts";
   const entries=[];
   for(const [i,line] of v.source.split(/\r?\n/).entries()){
     if(!line.trim()||line.trim().startsWith("#"))continue;
     const key=line.match(/(?:^|\s)((?:ssh-|ecdsa-|sk-)[\w@.-]+)\s+([A-Za-z0-9+/=]+)(?:\s+(.*))?$/);
     if(!key){entries.push({linea:i+1,error:"Entrada no reconocida"});continue;}
     try{
       const bytes=from64(key[2]);
       if(bytes.length<5)throw Error("Clave truncada.");
       const length=new DataView(bytes.buffer).getUint32(0);
       if(length!==key[1].length||dec(bytes.slice(4,4+length))!==key[1])throw Error("El tipo indicado no coincide con la clave.");
       const fields=[];
       const view=new DataView(bytes.buffer);
       let offset=4+length;
       const isCertificate=key[1].endsWith("-cert-v01@openssh.com");
       while(!isCertificate&&offset<bytes.length){
         if(offset+4>bytes.length)throw Error("Campo SSH truncado.");
         const size=view.getUint32(offset);offset+=4;
         if(offset+size>bytes.length)throw Error("Campo SSH truncado.");
         fields.push(bytes.slice(offset,offset+size));offset+=size;
         if(fields.length>32)throw Error("Demasiados campos en la clave.");
       }
       if(key[1]==="ssh-ed25519"&&(fields.length!==1||fields[0].length!==32))throw Error("La clave Ed25519 tiene una longitud incorrecta.");
       let bits=key[1]==="ssh-ed25519"?256:null;
       const observations=isCertificate?["Certificado SSH. Se calcula la huella del registro sin verificar su firma."]:[];
       if(key[1]==="ssh-rsa"){
         if(fields.length!==2||!fields[0].length||!fields[1].length)throw Error("Campos RSA incompletos.");
         const modulus=fields[1],first=modulus.findIndex(x=>x!==0);
         if(first<0)throw Error("Módulo RSA vacío.");
         bits=(modulus.length-first)*8-Math.clz32(modulus[first])+24;
         if(bits<2048)observations.push("Módulo RSA inferior a 2048 bits.");
       }
       if(key[1]==="ssh-dss")observations.push("Tipo DSA heredado.");
       const fingerprint="SHA256:"+b64(await digest("SHA-256",bytes)).replace(/=+$/g,"");
       const options=line.slice(0,key.index).trim();
       entries.push({linea:i+1,tipo:key[1],huella:fingerprint,bits,observaciones:observations,[known?"hosts":"opciones"]:options,comentario:key[3]||null});
     }catch(error){entries.push({linea:i+1,error:error.message});}
   }
   return entries;
}
export const certificateTools={
 "inspector-x509":{fields:{source:area("Certificados PEM"),archive:file("Certificado o cadena DER/PEM"),at:text("Fecha de referencia ISO (opcional)")},action:"Inspeccionar certificados",sample:async()=>{const x=await makeChain();return {source:x.cert+"\n"+x.root};},run:async v=>{
   const certs=await loadCerts(v.source,v.archive);
   if(!certs.length||certs.length>60)throw Error("Introduce entre 1 y 60 certificados.");
   const items=await Promise.all(certs.map(c=>certInfo(c,date(v.at))));
   return json(items,{message:items.length+" certificados",files:[["caducidades.csv","Sujeto,Caduca UTC,Huella SHA-256\n"+items.map(x=>'"'+x.sujeto.replace(/"/g,'""')+'",'+x.hasta+','+x.huellaCertificado).join("\n")]]});
 }},
 "validar-cadena-tls":{fields:{source:area("Certificado final y cadena intermedia"),roots:area("Anclas de confianza PEM"),host:text("Host esperado"),at:text("Fecha ISO"),crl:file("CRL DER o PEM opcional")},action:"Validar cadena aportada",sample:async()=>{const x=await makeChain();return {source:x.cert,roots:x.root,host:x.host};},run:async v=>{
   const [target,...extra]=certificates(v.source), roots=certificates(v.roots),at=date(v.at);
   if(!target||!roots.length||extra.length+roots.length>100)throw Error("Introduce un certificado final y al menos una raíz explícita. Máximo 100 certificados adicionales.");
   let path;
   try{path=await new pki.X509ChainBuilder({certificates:extra}).buildToAnchor(target,{trustAnchors:roots});}
   catch(error){return json({detalle:error.message},{checks:[label(error.code==="LIMIT_EXCEEDED"?null:false,"Ruta de firmas hasta una raíz aportada",error.code||error.message)]});}
   const checks=[label(true,"Ruta de firmas hasta una raíz aportada"),...checkConstraints(path,{at})];
   checks.push(label(v.host?checkSAN(target,v.host):null,"Identidad del servidor en SAN",v.host));
   const leafUsage=target.getExtension(pki.KeyUsagesExtension);
   checks.push(label(!target.getExtension(pki.BasicConstraintsExtension)?.ca,"Certificado final de servidor"));
   checks.push(label(!leafUsage||!!(leafUsage.usages&(pki.KeyUsageFlags.digitalSignature|pki.KeyUsageFlags.keyEncipherment)),"Uso de clave del certificado final"));
   const roles=pki.ExtendedKeyUsage;
   for(const x of path.slice(0,-1)){
     const eku=x.getExtension(pki.ExtendedKeyUsageExtension);
     checks.push(label(!eku||eku.usages.some(u=>u===roles.serverAuth||u==="2.5.29.37.0"),"Uso TLS de servidor · "+x.subject));
   }
   if(v.crl&&path[1]){
     const raw=await readBytes(v.crl);
     const crl=new pki.X509Crl(raw[0]===48?raw:dec(raw));
     const issuer=path[1],ku=issuer.getExtension(pki.KeyUsagesExtension);
     const valid=crl.issuer===issuer.subject&&(!ku||!!(ku.usages&pki.KeyUsageFlags.cRLSign))&&crl.thisUpdate<=at&&crl.nextUpdate>=at&&await crl.verify({publicKey:issuer});
     const scoped=crl.extensions.some(e=>["2.5.29.27","2.5.29.28"].includes(e.type)||e.critical&&e.type!=="2.5.29.35");
     const revocation=valid&&!scoped?crl.findRevoked(target):null;
     checks.push(label(valid&&!scoped?!(revocation&&revocation.revocationDate<=at):null,"Revocación del certificado final",valid&&!scoped?"CRL aportada":"CRL sin alcance, vigencia o autenticidad comprobados"));
   }else checks.push(label(null,"Revocación del certificado final","Aporta una CRL válida para el emisor."));
   if(path.length>2)checks.push(label(null,"Revocación de intermedios"));
   if(path.some(c=>c.extensions.some(x=>["2.5.29.30","2.5.29.32","2.5.29.33","2.5.29.36","2.5.29.54"].includes(x.type))))checks.push(label(null,"Restricciones avanzadas de nombres o políticas"));
   return json({fecha:at.toISOString(),ruta:await Promise.all(path.map(c=>certInfo(c,at))),comprobaciones:checks},{checks});
 }},
 "validar-csr":{fields:{source:area("CSR en PEM"),archive:file("CSR DER o PEM opcional"),cert:area("Certificado emitido para comparar")},action:"Verificar CSR",sample:async()=>{const x=await makeChain();return {source:x.csr,cert:x.cert};},run:async v=>{
   const raw=v.archive?await readBytes(v.archive):null;
   const csr=new pki.Pkcs10CertificateRequest(raw?(raw[0]===48?raw:dec(raw)):v.source);
   const actual=certificates(v.cert)[0];
   const expected=names(csr),issued=actual?names(actual):[];
   const signature=await csr.verify();
   const checks=[label(signature,"Firma del CSR"),label(actual?equal(new Uint8Array(csr.publicKey.rawData),new Uint8Array(actual.publicKey.rawData)):null,"Coincidencia de la clave pública")];
   const missing=actual?expected.filter(x=>!issued.some(y=>x.tipo===y.tipo&&x.valor===y.valor)):[];
   const added=actual?issued.filter(x=>!expected.some(y=>x.tipo===y.tipo&&x.valor===y.valor)):[];
   return json({sujeto:csr.subject,SANSolicitados:expected,SANEmitidos:issued,ausentes:missing,adicionales:added,huellaSPKI:hex(await digest("SHA-256",csr.publicKey.rawData))},{checks});
 }},
 "certificate-transparency":{fields:{mode:choose("Comprobación",["Prueba de inclusión","Prueba de consistencia","Firma SCT v1"]),source:area("Prueba JSON"),cert:area("Certificado PEM para SCT"),key:area("Clave pública PEM del registro para SCT")},action:"Verificar evidencia de transparencia",sample:async()=>{
   const value=await leaf(enc("entrada-demo-silenos"));
   return {source:JSON.stringify({indice:0,tamano:1,hashHoja:hex(value),raiz:hex(value),nodos:[]},null,2)};
 },run:async v=>{
   const a=JSON.parse(v.source);
   let checks;
   if(v.mode==="Firma SCT v1")checks=await verifyCT(a,v.cert,v.key);
   else if(v.mode==="Prueba de consistencia")checks=[label(await consistency(a.tamanoAnterior,a.tamanoNuevo,fromHex(a.raizAnterior),fromHex(a.raizNueva),a.nodos.map(fromHex)),"Consistencia entre raíces aportadas")];
   else{
     const hash=fromHex(a.hashHoja);
     if(hash.length!==32)throw Error("El hash hoja debe ser SHA-256.");
     const computed=await inclusion(hash,a.indice,a.tamano,a.nodos.map(fromHex));
     checks=[label(!!computed&&equal(computed,fromHex(a.raiz)),"Inclusión contra la raíz aportada")];
   }
   return json(checks,{checks,message:"Para las pruebas Merkle, usa raíces obtenidas de una fuente de confianza."});
 }},
 "auditar-ssh":{fields:{type:choose("Tipo de inventario",["authorized_keys","known_hosts"]),source:area("Inventario actual"),before:area("Inventario previo (opcional)")},action:"Auditar huellas SSH",sample:async()=>{
   const pair=await crypto.subtle.generateKey("Ed25519",true,["sign","verify"]),key=new Uint8Array(await crypto.subtle.exportKey("raw",pair.publicKey));
   const blob=concat(uint(11,4),enc("ssh-ed25519"),uint(key.length,4),key);
   const line="ssh-ed25519 "+b64(blob);
   return {source:'restrict '+line+' usuario-ejemplo\n'+line+" duplicado",before:line+" usuario-ejemplo"};
 },run:async v=>{
   const current=await sshItems(v),older=await sshItems({...v,source:v.before});
   const hashes=current.filter(x=>x.huella),previous=older.filter(x=>x.huella);
   const duplicates=[...new Set(hashes.filter((x,i)=>hashes.findIndex(k=>k.huella===x.huella)!==i).map(x=>x.huella))];
   return json({actual:current,huellasDuplicadas:duplicates,incorporadas:hashes.filter(x=>!previous.some(y=>y.huella===x.huella)).map(x=>x.huella),retiradas:previous.filter(x=>!hashes.some(y=>y.huella===x.huella)).map(x=>x.huella)},{checks:[label(!current.some(x=>x.error),"Formato de las entradas"),label(!duplicates.length,"Huellas duplicadas")]});
 }}
};

