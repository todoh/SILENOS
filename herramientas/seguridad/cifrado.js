import {Encrypter,Decrypter,generateIdentity,identityToRecipient,armor} from "age-encryption";
import * as pgp from "openpgp";
import {ml_kem512,ml_kem768,ml_kem1024} from "@noble/post-quantum/ml-kem.js";
import {wordlist as spanish} from "@scure/bip39/wordlists/spanish.js";
import {wordlist as english} from "@scure/bip39/wordlists/english.js";
import {text,area,file,choose,password,number,result,json,enc,dec,b64,from64,fromHex,nonempty,equal,input,bounded,label,tick} from "./motor.js";
const secureBytes=n=>crypto.getRandomValues(new Uint8Array(n));
const timing=t=>Math.round((performance.now()-t)*100)/100;
const operations=["Cifrar","Descifrar","Generar identidad"];
const privateAge=value=>nonempty(value).filter(x=>!x.startsWith("#"));
function runArgon(operation,params,signal){
   signal.throwIfAborted();
   return new Promise((resolve,reject)=>{
     const url=URL.createObjectURL(new Blob([__ARGON2_WORKER__],{type:"text/javascript"}));
     let worker;
     try{worker=new Worker(url);}
     catch(error){URL.revokeObjectURL(url);reject(error);return;}
     const cancel=()=>finish(signal.reason);
     function finish(error,value){
       worker.terminate();URL.revokeObjectURL(url);signal.removeEventListener("abort",cancel);
       if(error)reject(error);else resolve(value);
     }
     signal.addEventListener("abort",cancel,{once:true});
     worker.onmessage=({data})=>finish(data.error?Error(data.error):null,data.output);
     worker.onerror=()=>finish(Error("No se pudo ejecutar Argon2id en el worker local."));
     worker.postMessage({operation,params});
   });
}
async function publicPGP(value){
  const blocks=[...value.matchAll(/-----BEGIN PGP PUBLIC KEY BLOCK-----[\s\S]+?-----END PGP PUBLIC KEY BLOCK-----/g)];
  const keys=(await Promise.all(blocks.map(x=>pgp.readKeys({armoredKeys:x[0]})))).flat();
  if(!keys.length)throw Error("Importa al menos una clave pública OpenPGP ASCII.");
  return keys;
}
async function keyInfo(keys){
  return Promise.all(keys.map(async key=>{
    const expiration=await key.getExpirationTime();
    return {huella:key.getFingerprint(),identidades:key.getUserIDs(),caducidad:expiration===Infinity?"Sin caducidad":expiration,subclaves:key.getSubkeys().map(k=>({huella:k.getFingerprint(),algoritmo:k.getAlgorithmInfo()}))};
  }));
}
function takeRandom(alphabet,n){
  const max=Math.floor(2**32/alphabet.length)*alphabet.length;
  const pool=new Uint32Array(64);
  const out=[];
  while(out.length<n){
    crypto.getRandomValues(pool);
    for(const item of pool)if(item<max&&out.length<n)out.push(alphabet[item%alphabet.length]);
  }
  return out;
}
const kem={"ML-KEM-512":ml_kem512,"ML-KEM-768":ml_kem768,"ML-KEM-1024":ml_kem1024};
export const cryptoTools={
 "cifrar-age":{fields:{mode:choose("Operación",operations),source:area("Texto o bloque ASCII age","Prueba pública SILENOS"),archive:file("Archivo opcional"),recipients:area("Destinatarios públicos age"),identity:area("Identidades privadas age"),secret:password("Frase de paso opcional"),encoding:choose("Formato de salida",["Binario","ASCII"])},action:"Procesar archivo age",sample:async()=>{
   const identity=await generateIdentity();
   return {recipients:await identityToRecipient(identity),identity,encoding:"ASCII"};
 },run:async v=>{
   if(v.mode==="Generar identidad"){
     const identity=await generateIdentity();
     return result("Destinatario público\n"+await identityToRecipient(identity)+"\n\nIdentidad privada\n"+identity,{name:"identidad-age.txt",fill:{identity,recipients:await identityToRecipient(identity)}});
   }
   const bytes=await input(v,"archive","source");
   if(v.mode==="Cifrar"){
     const recipients=nonempty(v.recipients);
     if(!recipients.length&&!v.secret||recipients.length&&v.secret)throw Error("Usa destinatarios o una frase de paso.");
     const cipher=new Encrypter();
     if(v.secret)cipher.setPassphrase(v.secret);else recipients.forEach(x=>cipher.addRecipient(x));
     const encrypted=await cipher.encrypt(bytes);
     const name=(v.archive?.name||"mensaje")+".age";
     if(v.encoding==="ASCII"){
       const output=armor.encode(encrypted);
       return result(typeof output==="string"?output:dec(output),{name});
     }
     return result("Archivo cifrado · "+encrypted.byteLength+" bytes",{name,download:encrypted});
   }
   const key=new Decrypter();
   const identities=privateAge(v.identity);
   if(!identities.length&&!v.secret)throw Error("Introduce una identidad age o la frase correspondiente.");
   identities.forEach(x=>key.addIdentity(x));
   if(v.secret)key.addPassphrase(v.secret);
   const clear=await key.decrypt(bytes[0]===45?armor.decode(dec(bytes)):bytes);
   let output;
   try{output=dec(clear);}catch{output="Archivo descifrado · "+clear.length+" bytes";}
   return result(output,{name:(v.archive?.name||"mensaje.age").replace(/\.age$/i,"")||"descifrado.bin",download:clear,checks:[label(true,"Autenticación del archivo age")]});
 }},
 "openpgp":{fields:{mode:choose("Operación",["Cifrar","Descifrar","Firmar","Verificar firma","Inspeccionar claves"]),source:area("Texto o mensaje OpenPGP","Mensaje de ejemplo."),archive:file("Archivo opcional"),public:area("Claves públicas ASCII"),private:area("Clave privada ASCII"),password:password("Frase de la clave privada"),signature:area("Firma separada ASCII")},action:"Procesar OpenPGP",sample:async()=>{
   const keys=await pgp.generateKey({type:"ecc",curve:"curve25519",userIDs:[{name:"Ejemplo SILENOS",email:"demo@example.invalid"}]});
   return {public:keys.publicKey,private:keys.privateKey};
 },run:async v=>{
   if(v.mode==="Inspeccionar claves")return json(await keyInfo(await publicPGP(v.public)));
   if(v.mode==="Cifrar"){
     const keys=await publicPGP(v.public);
     const message=await pgp.createMessage(v.archive?{binary:await input(v,"archive","source"),filename:v.archive.name}:{text:v.source});
     const ciphertext=await pgp.encrypt({message,encryptionKeys:keys,format:"armored"});
     return result(ciphertext,{name:(v.archive?.name||"mensaje")+".asc",checks:[label(true,"Cifrado para "+keys.length+" destinatarios")]});
   }
   if(v.mode==="Verificar firma"){
     const keys=await publicPGP(v.public);
     const message=await pgp.createMessage({binary:await input(v,"archive","source")});
     const signature=await pgp.readSignature({armoredSignature:v.signature.trim()});
     const {signatures}=await pgp.verify({message,signature,verificationKeys:keys,format:"binary"});
     const checks=await Promise.all(signatures.map(async item=>{try{await item.verified;return label(true,"Firma "+item.keyID.toHex());}catch(e){return label(false,"Firma "+item.keyID.toHex(),e.message);}}));
     return json(checks,{checks});
   }
   let key=await pgp.readPrivateKey({armoredKey:v.private.trim()});
   if(!key.isDecrypted())key=await pgp.decryptKey({privateKey:key,passphrase:v.password});
   const bytes=await input(v,"archive","source");
   if(v.mode==="Firmar"){
     const message=await pgp.createMessage({binary:bytes});
     const signed=await pgp.sign({message,signingKeys:key,detached:true,format:"armored"});
     return result(signed,{name:(v.archive?.name||"mensaje")+".sig.asc",fill:{signature:signed}});
   }
   const message=await pgp.readMessage(bytes[0]===45?{armoredMessage:dec(bytes)}:{binaryMessage:bytes});
   const clear=await pgp.decrypt({message,decryptionKeys:key,format:"binary"});
   let output;
   try{output=dec(clear.data);}catch{output="Archivo descifrado · "+clear.data.length+" bytes";}
   return result(output,{name:clear.filename||"descifrado.bin",download:clear.data});
 }},
 "argon2id":{fields:{mode:choose("Operación",["Generar PHC","Verificar PHC","Calibrar"]),secret:password("Contraseña","Frase de ejemplo SILENOS"),phc:area("Hash PHC existente"),memory:number("Memoria (KiB)",65536,8192,262144),passes:number("Pasadas",3,1,16),parallel:number("Paralelismo",1,1,8),budget:number("Latencia objetivo (ms)",450,20,15000)},action:"Ejecutar Argon2id",run:async(v,ctx)=>{
   if(!v.secret)throw Error("Introduce una contraseña de prueba.");
   if(v.mode==="Verificar PHC"){
     const match=v.phc.trim().match(/^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$[A-Za-z0-9+/]{11,128}\$[A-Za-z0-9+/]{16,128}$/);
     if(!match)throw Error("Formato PHC Argon2id v=19 no admitido.");
     bounded(match[1],8,262144,"Memoria");bounded(match[2],1,16,"Pasadas");bounded(match[3],1,8,"Paralelismo");
     return json({memoriaKiB:+match[1],pasadas:+match[2],paralelismo:+match[3]},{checks:[label(await runArgon("verify",{password:v.secret,hash:v.phc.trim()},ctx.signal),"Contraseña frente al hash PHC")]});
   }
   const memorySize=bounded(v.memory,8192,262144,"Memoria"),parallelism=bounded(v.parallel,1,8,"Paralelismo");
   const passes=bounded(v.passes,1,16,"Pasadas"),budget=bounded(v.budget,20,15000,"Latencia objetivo");
   const measure=async iterations=>{
     await tick();ctx.check();
     const start=performance.now();
     const phc=await runArgon("hash",{password:v.secret,salt:secureBytes(16),parallelism,memorySize,iterations,hashLength:32,outputType:"encoded"},ctx.signal);
     return {pasadas:iterations,duracionMs:timing(start),phc};
   };
   if(v.mode==="Generar PHC"){
     const tested=await measure(passes);
     return result(tested.phc,{name:"argon2id.phc.txt",message:tested.duracionMs+" ms · "+memorySize+" KiB · "+parallelism+" carriles",fill:{phc:tested.phc}});
   }
   const results=[];
   for(const iterations of [...new Set([1,passes,Math.min(passes*2,16)])]){
     const {phc,...measurement}=await measure(iterations);
     results.push({...measurement,enPresupuesto:measurement.duracionMs<=budget});
     if(measurement.duracionMs>budget)break;
   }
   return json({memoriaKiB:memorySize,paralelismo:parallelism,objetivoMs:budget,medidas:results},{message:"Las medidas corresponden a este navegador y esta carga de trabajo."});
 }},
 "generar-contrasenas":{fields:{mode:choose("Generar",["Contraseña","Frase de paso"]),length:number("Caracteres o palabras",20,4,256),alphabet:choose("Conjunto de caracteres",["Letras, números y símbolos","Letras y números","Solo números"]),avoid:choose("Excluir caracteres ambiguos",["Sí","No"]),lang:choose("Lista de palabras",["Español","Inglés"]),separator:text("Separador de palabras","-"),count:number("Resultados",3,1,20)},action:"Generar con aleatoriedad criptográfica",run:v=>{
   const words=v.mode==="Frase de paso";
   const n=bounded(v.length,4,words?24:256,words?"Palabras":"Caracteres");
   const alphabet=words?(v.lang==="Español"?spanish:english):[...(v.alphabet==="Solo números"?"0123456789":v.alphabet==="Letras y números"?"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789":"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%&*+-=?_")].filter(x=>v.avoid!=="Sí"||!"0O1lI".includes(x));
   const count=bounded(v.count,1,20,"Resultados");
   if(words&&!v.separator)throw Error("Usa un separador para distinguir todas las palabras.");
   return result(Array.from({length:count},()=>takeRandom(alphabet,n).join(words?v.separator:"")).join("\n"),{name:"frases-o-contrasenas.txt",message:"Entropía del método: "+(n*Math.log2(alphabet.length)).toFixed(1)+" bits por resultado · "+alphabet.length+" opciones por posición."});
 }},
 "ml-kem":{fields:{algorithm:choose("Conjunto de parámetros",Object.keys(kem),"ML-KEM-768"),mode:choose("Operación",["Demostración completa","Encapsular","Desencapsular"]),seed:text("Semilla de prueba de 64 bytes en hex (opcional)",""),random:text("Aleatoriedad de prueba de 32 bytes en hex (opcional)",""),public:area("Clave pública Base64"),private:area("Clave privada Base64"),cipher:area("Texto encapsulado Base64"),source:area("Texto para ejemplo AES-GCM","Prueba poscuántica pública")},action:"Ejecutar ML-KEM",run:async v=>{
   const impl=kem[v.algorithm];
   const start=performance.now();
   if(v.mode==="Encapsular"){
     const {cipherText,sharedSecret}=impl.encapsulate(from64(v.public),v.random?fromHex(v.random):undefined);
     return json({encapsulado:b64(cipherText),secretoCompartido:b64(sharedSecret),duracionMs:timing(start)},{fill:{cipher:b64(cipherText)}});
   }
   if(v.mode==="Desencapsular"){
     const sharedSecret=impl.decapsulate(from64(v.cipher),from64(v.private));
     return json({secretoCompartido:b64(sharedSecret),duracionMs:timing(start)},{message:"La validez se demuestra al autenticar el mensaje cifrado asociado."});
   }
   const {secretKey,publicKey}=impl.keygen(v.seed?fromHex(v.seed):undefined), generation=timing(start);
   const beginEncapsulation=performance.now();
   const {cipherText,sharedSecret}=impl.encapsulate(publicKey,v.random?fromHex(v.random):undefined), encapsulation=timing(beginEncapsulation);
   const beginDecapsulation=performance.now();
   const recovered=impl.decapsulate(cipherText,secretKey),decapsulation=timing(beginDecapsulation);
   const first=await crypto.subtle.importKey("raw",sharedSecret,"AES-GCM",false,["encrypt"]);
   const second=await crypto.subtle.importKey("raw",recovered,"AES-GCM",false,["decrypt"]);
   const iv=secureBytes(12);
   const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv},first,enc(v.source));
   const decrypted=await crypto.subtle.decrypt({name:"AES-GCM",iv},second,encrypted);
   return json({algoritmo:v.algorithm,tamanos:{publica:publicKey.length,privada:secretKey.length,encapsulado:cipherText.length},ms:{generacion:generation,encapsulacion:encapsulation,desencapsulacion:decapsulation},aesGcm:{iv:b64(iv),cifrado:b64(encrypted),verificado:dec(decrypted)},publica:b64(publicKey),encapsulado:b64(cipherText)},{checks:[label(equal(sharedSecret,recovered),"Secreto compartido"),label(dec(decrypted)===v.source,"Autenticación AES-GCM")],fill:{public:b64(publicKey),private:b64(secretKey),cipher:b64(cipherText)},message:v.seed||v.random?"Las semillas escritas son solo para reproducir pruebas.":""});
 }}
};

