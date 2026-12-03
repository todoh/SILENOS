import {SignJWT,createLocalJWKSet,jwtVerify,compactVerify,decodeProtectedHeader,calculateJwkThumbprint} from "jose";
import {decode as cbor} from "cbor-x";
import jsQR from "jsqr";
import {derToRaw} from "./integridad.js";
import {area,text,file,choose,number,result,json,enc,dec,b64,from64,hex,equal,digest,concat,date,nonempty,label,bounded,read} from "./motor.js";
const jwtAlgs=["RS256","PS256","ES256","ES384","EdDSA"];
function jwks(value){
  const set=JSON.parse(value);
  if(!Array.isArray(set.keys)||set.keys.length>100)throw Error("Introduce un JWKS con un array keys de hasta 100 claves públicas.");
  for(const key of set.keys)if(!key||!key.kty||key.kty==="oct"||"d" in key)throw Error("El JWKS debe contener solo claves públicas.");
  return set;
}
async function jwtFixture(){
  const {publicKey,privateKey}=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
  const key={...await crypto.subtle.exportKey("jwk",publicKey),kid:"demo-1",alg:"ES256",use:"sig"};
  const token=await new SignJWT({sub:"ejemplo"}).setProtectedHeader({alg:"ES256",kid:"demo-1",typ:"JWT"}).setIssuer("https://identidad.example.invalid").setAudience("silenos").setExpirationTime("10m").sign(privateKey);
  return {token,set:JSON.stringify({keys:[key]},null,2),algorithm:"ES256",issuer:"https://identidad.example.invalid",audience:"silenos"};
}
async function thumbprints(set){
  return Promise.all(set.keys.map(async key=>({kid:key.kid||null,alg:key.alg||null,uso:key.use||null,huella:await calculateJwkThumbprint(key)})));
}
function coseToJwk(key){
  const get=n=>key instanceof Map?key.get(n):key[n];
  if(get(1)===2&&get(3)===-7&&get(-1)===1)return {kty:"EC",crv:"P-256",x:b64(get(-2),true),y:b64(get(-3),true)};
  if(get(1)===1&&get(3)===-8&&get(-1)===6)return {kty:"OKP",crv:"Ed25519",x:b64(get(-2),true)};
  if(get(1)===3&&get(3)===-257)return {kty:"RSA",n:b64(get(-1),true),e:b64(get(-2),true)};
  throw Error("Clave COSE no admitida. Usa ES256, Ed25519 o RS256.");
}
async function checkWebAuthnSignature(jwk,signature,body){
  if(jwk.d)throw Error("Introduce la clave pública registrada.");
  const params=jwk.kty==="EC"&&jwk.crv==="P-256"?{name:"ECDSA",namedCurve:"P-256"}:jwk.kty==="OKP"&&jwk.crv==="Ed25519"?{name:"Ed25519"}:jwk.kty==="RSA"?{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"}:null;
  if(!params)throw Error("Clave pública WebAuthn no admitida.");
  const key=await crypto.subtle.importKey("jwk",jwk,params,false,["verify"]);
  return crypto.subtle.verify(params.name==="ECDSA"?{name:"ECDSA",hash:"SHA-256"}:params.name,key,params.name==="ECDSA"?derToRaw(signature,32):signature,body);
}
async function authFixture(){
  const challenge=b64(enc("challenge-de-prueba-silenos-2026"),true), rp="example.invalid", origin="https://"+rp;
  const client=enc(JSON.stringify({type:"webauthn.get",challenge,origin}));
  const auth=concat(await digest("SHA-256",enc(rp)),Uint8Array.of(5,0,0,0,12));
  const pair=await crypto.subtle.generateKey("Ed25519",true,["sign","verify"]);
  const signed=await crypto.subtle.sign("Ed25519",pair.privateKey,concat(auth,await digest("SHA-256",client)));
  return {source:JSON.stringify({response:{clientDataJSON:b64(client,true),authenticatorData:b64(auth,true),signature:b64(signed,true)}},null,2),challenge,origin,rp,key:JSON.stringify(await crypto.subtle.exportKey("jwk",pair.publicKey))};
}
function from32(value){
  const a="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const clean=value.toUpperCase().replace(/[\s-]/g,"").replace(/=+$/,"");
  if(!/^[A-Z2-7]+$/.test(clean)||[1,3,6].includes(clean.length%8))throw Error("Secreto Base32 inválido.");
  let carry=0,bits=0;
  const bytes=[];
  for(const c of clean){carry=(carry<<5)|a.indexOf(c);bits+=5;if(bits>=8){bits-=8;bytes.push((carry>>bits)&255);}}
  if(carry&((1<<bits)-1))throw Error("Relleno Base32 no canónico.");
  return Uint8Array.from(bytes);
}
async function qrValue(file){
  const bmp=await createImageBitmap(file);
  try{
    const scale=Math.min(1,1800/Math.max(bmp.width,bmp.height));
    const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.floor(bmp.width*scale));canvas.height=Math.max(1,Math.floor(bmp.height*scale));
    const ctx=canvas.getContext("2d",{willReadFrequently:true});ctx.drawImage(bmp,0,0,canvas.width,canvas.height);
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
    const qr=jsQR(pixels.data,pixels.width,pixels.height);
    if(!qr)throw Error("No se encontró un QR legible.");
    return qr.data;
  }finally{bmp.close();}
}
const detectors=[
 ["Clave privada PEM",/-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----[\s\S]{1,200000}?-----END (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/g],
 ["Credencial GitHub",/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g],
 ["Clave de acceso AWS",/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g],
 ["JWT",/\beyJ[\w-]{4,}\.eyJ[\w-]{4,}\.[\w-]{8,}\b/g],
 ["Cabecera Bearer",/(?:Bearer\s+)([A-Za-z0-9._~+\/=-]{18,})/gi],
 ["Secreto configurado",/(?:\b(?:password|passwd|secret|api[_-]?key|token|access[_-]?key)\b[ "'\t]*[:=][ "'\t]*)([^\s"',;#}]{8,})/gi]
];
function entropy(value){
  const counts=new Map();
  for(const char of value)counts.set(char,(counts.get(char)||0)+1);
  return [...counts.values()].reduce((s,n)=>s-n/value.length*Math.log2(n/value.length),0);
}
function auditSecrets(text,highEntropy){
  const matches=[];
  for(const [type,pattern] of detectors)for(const m of text.matchAll(pattern)){
    const value=m[1]||m[0];
    const start=m.index+(m[1]?m[0].lastIndexOf(m[1]):0);
    matches.push({start,end:start+value.length,type});
    if(matches.length>15000)throw Error("El informe supera el máximo de 15 000 posibles secretos.");
  }
  if(highEntropy)for(const m of text.matchAll(/[A-Za-z0-9_+/=-]{30,180}/g)){
    if(/\d/.test(m[0])&&/[A-Za-z]/.test(m[0])&&entropy(m[0])>=4.2)matches.push({start:m.index,end:m.index+m[0].length,type:"Alta entropía · requiere revisión"});
    if(matches.length>15000)throw Error("El informe supera el máximo de 15 000 posibles secretos.");
  }
  matches.sort((a,b)=>a.start-b.start||b.end-a.end);
  const merged=[];
  for(const item of matches){
    const previous=merged.at(-1);
    if(previous&&item.start<previous.end)previous.end=Math.max(previous.end,item.end);
    else merged.push(item);
  }
  const findings=[];
  let cursor=0,line=1,output="";
  for(const item of merged){
    const prefix=text.slice(cursor,item.start),secret=text.slice(item.start,item.end);
    line+=(prefix.match(/\n/g)||[]).length;
    output+=prefix+"[REDACTADO]";
    findings.push({linea:line,tipo:item.type,longitud:secret.length});
    line+=(secret.match(/\n/g)||[]).length;
    output+="\n".repeat((secret.match(/\n/g)||[]).length);
    cursor=item.end;
  }
  return {redacted:output+text.slice(cursor),findings};
}
export const identityTools={
 "verificar-jwt":{fields:{token:area("Token JWT"),set:area("JWKS público"),algorithm:choose("Algoritmo permitido",jwtAlgs,"ES256"),issuer:text("Emisor esperado"),audience:text("Audiencia esperada"),tolerance:number("Tolerancia en segundos",0,0,300)},action:"Verificar JWT",sample:jwtFixture,run:async v=>{
   const set=jwks(v.set),compact=v.token.trim();
   const header=decodeProtectedHeader(compact);
   const get=createLocalJWKSet(set);
   const checks=[];
   let payload=null;
   try{
     const verified=await compactVerify(compact,get,{algorithms:[v.algorithm]});
     checks.push(label(true,"Firma JWT"));
     payload=JSON.parse(dec(verified.payload));
   }catch(error){checks.push(label(false,"Firma o clave JWT",error.code||error.message));}
   if(payload){
     try{await jwtVerify(compact,get,{algorithms:[v.algorithm],issuer:v.issuer.trim()||undefined,audience:v.audience.trim()||undefined,clockTolerance:bounded(v.tolerance,0,300,"Tolerancia"),requiredClaims:["exp"]});checks.push(label(true,"Caducidad y claims solicitados"));}
     catch(error){checks.push(label(false,"Claims",error.claim||error.code||error.message));}
     if(!v.issuer.trim())checks.push(label(null,"Emisor esperado"));
     if(!v.audience.trim())checks.push(label(null,"Audiencia esperada"));
   }else checks.push(label(null,"Claims"));
   return json({cabecera:header,claims:payload,comprobaciones:checks},{checks});
 }},
 "comparar-jwks":{fields:{before:area("JWKS anterior"),after:area("JWKS nuevo")},action:"Comparar conjuntos",sample:async()=>{
   const before=await jwtFixture(),after=await jwtFixture();
   const next=JSON.parse(after.set);next.keys[0].kid="demo-2";
   return {before:before.set,after:JSON.stringify({keys:[...next.keys,...JSON.parse(before.set).keys]},null,2)};
 },run:async v=>{
   const old=await thumbprints(jwks(v.before)),current=await thumbprints(jwks(v.after));
   const duplicate=keys=>[...new Set(keys.filter((x,i)=>x.kid&&keys.findIndex(k=>k.kid===x.kid)!==i).map(x=>x.kid))];
   const changes={incorporadas:current.filter(x=>!old.some(y=>x.huella===y.huella)),retiradas:old.filter(x=>!current.some(y=>x.huella===y.huella)),conservadas:current.filter(x=>old.some(y=>x.huella===y.huella)),kidReutilizados:current.filter(x=>x.kid&&old.some(y=>x.kid===y.kid&&x.huella!==y.huella)),duplicados:{antes:duplicate(old),despues:duplicate(current)}};
   return json(changes,{checks:[label(!changes.duplicados.despues.length,"Identificadores duplicados"),label(!changes.kidReutilizados.length,"Reutilización de kid con otra clave")]});
 }},
 "inspector-webauthn":{fields:{source:area("Respuesta WebAuthn JSON con campos Base64URL"),challenge:text("Challenge esperado (Base64URL)"),origin:text("Origen esperado"),rp:text("RP ID esperado"),key:area("Clave pública registrada JWK (para autenticación)"),previous:text("Contador anterior opcional"),uv:choose("Exigir verificación de usuario",["Sí","No"])},action:"Inspeccionar respuesta",sample:authFixture,run:async v=>{
   const data=JSON.parse(v.source),response=data.response||data;
   const client=from64(response.clientDataJSON);
   const details=JSON.parse(dec(client));
   const registration=details.type==="webauthn.create";
   const att=response.attestationObject?cbor(from64(response.attestationObject)):null;
   const readKey=(obj,key)=>obj instanceof Map?obj.get(key):obj?.[key];
   const auth=att?readKey(att,"authData"):from64(response.authenticatorData);
   if(!(auth instanceof Uint8Array)||auth.length<37)throw Error("Datos de autenticador truncados.");
   const flags=auth[32],view=new DataView(auth.buffer,auth.byteOffset,auth.byteLength);
   const signCount=view.getUint32(33);
   const checks=[
     label(registration||details.type==="webauthn.get","Tipo WebAuthn",details.type),
     label(v.challenge?equal(from64(v.challenge),from64(details.challenge)):null,"Challenge"),
     label(v.origin?details.origin===new URL(v.origin).origin:null,"Origen",details.origin),
     label(details.crossOrigin!==true,"Contexto de origen cruzado"),
     label(v.rp?equal(auth.slice(0,32),await digest("SHA-256",enc(v.rp.toLowerCase()))):null,"Hash de RP ID"),
     label(!!(flags&1),"Presencia de usuario"),
     label(v.uv==="Sí"?!!(flags&4):null,"Verificación de usuario")
   ];
   let publicKey=null,aaguid=null,credentialId=null;
   if(flags&64){
     if(auth.length<55)throw Error("Datos de credencial truncados.");
     const length=view.getUint16(53);
     if(55+length>=auth.length)throw Error("Datos COSE truncados.");
     aaguid=hex(auth.slice(37,53));credentialId=b64(auth.slice(55,55+length),true);
     if(!(flags&128))publicKey=coseToJwk(cbor(auth.slice(55+length)));
   }
   const signed=concat(auth,await digest("SHA-256",client));
   if(registration){
     const fmt=readKey(att,"fmt");
     const statement=readKey(att,"attStmt");
     if(fmt==="packed"&&!readKey(statement,"x5c")&&publicKey&&readKey(statement,"sig"))checks.push(label(await checkWebAuthnSignature(publicKey,readKey(statement,"sig"),signed),"Autofirma de atestación"));
     else checks.push(label(null,"Confianza de atestación",fmt||"Sin evidencia"));
   }else checks.push(label(v.key.trim()?await checkWebAuthnSignature(JSON.parse(v.key),from64(response.signature),signed):null,"Firma con clave registrada"));
   if(v.previous!==""){
     const previous=bounded(v.previous,0,4294967295,"Contador anterior");
     checks.push(label(previous||signCount?signCount>previous:null,"Evolución del contador"));
   }
   return json({tipo:details.type,origen:details.origin,contador:signCount,flags,credencial:credentialId,aaguid,clavePublica:publicKey,formato:readKey(att,"fmt")||null},{checks});
 }},
 "comprobar-totp":{fields:{secret:area("Secreto Base32 o URI otpauth","otpauth://totp/Demo?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&algorithm=SHA1&digits=8&period=30"),qr:file("QR opcional",{accept:"image/*"}),at:text("Fecha ISO o segundos Unix","59"),algo:choose("Algoritmo predeterminado",["SHA-1","SHA-256","SHA-512"]),digits:number("Dígitos predeterminados",6,6,8),period:number("Periodo predeterminado",30,10,120),provided:text("Código esperado","94287082"),window:number("Ventana de desfase",1,0,5)},action:"Comprobar TOTP",run:async v=>{
   let source=v.qr?await qrValue(v.qr):v.secret.trim(), algo=v.algo, digits=v.digits, period=v.period, account="";
   if(source.startsWith("otpauth://")){
     const u=new URL(source);
     if(u.hostname!=="totp")throw Error("La URI debe ser del tipo TOTP.");
     source=u.searchParams.get("secret")||"";
     algo=(u.searchParams.get("algorithm")||algo).toUpperCase().replace(/^SHA-?(\d+)$/,"SHA-$1");
     digits=u.searchParams.get("digits")||digits;period=u.searchParams.get("period")||period;
     account=decodeURIComponent(u.pathname.slice(1));
   }
   if(!["SHA-1","SHA-256","SHA-512"].includes(algo))throw Error("Algoritmo TOTP incompatible.");
   digits=bounded(digits,6,8,"Dígitos");period=bounded(period,10,120,"Periodo");
   const window=bounded(v.window,0,5,"Ventana");
   const epoch=/^\d+$/.test(v.at)?Number(v.at):date(v.at).getTime()/1000;
   if(!Number.isSafeInteger(Math.floor(epoch))||epoch<0||epoch>8.64e12)throw Error("La fecha de prueba queda fuera de rango.");
   const key=await crypto.subtle.importKey("raw",from32(source),{name:"HMAC",hash:algo},false,["sign"]);
   const counter=Math.floor(epoch/period), codes=[];
   for(let delta=-window;delta<=window;delta++){
     if(counter+delta<0)continue;
     const packet=new ArrayBuffer(8);new DataView(packet).setBigUint64(0,BigInt(counter+delta));
     const mac=new Uint8Array(await crypto.subtle.sign("HMAC",key,packet));
     const offset=mac.at(-1)&15;
     const value=(new DataView(mac.buffer).getUint32(offset)&0x7fffffff)%10**digits;
     codes.push({desfasePeriodos:delta,codigo:String(value).padStart(digits,"0")});
   }
   const matches=codes.filter(x=>equal(enc(x.codigo),enc(v.provided.trim())));
   return json({cuenta:account,algoritmo:algo,digitos:digits,periodo:period,fecha:new Date(epoch*1000).toISOString(),codigos:codes},{checks:v.provided.trim()?[label(matches.length>0,"Código esperado",matches.map(x=>x.desfasePeriodos+" periodos").join(", "))]:[]});
 }},
 "auditar-secretos":{fields:{source:area("Texto para revisar","APP_NAME=SILENOS\nAPI_KEY=example-ficticio-ABC123\nPORT=8080"),files:file("Archivos de texto",{multiple:true}),entropy:choose("Incluir posibles secretos por alta entropía",["No","Sí"])},action:"Detectar y preparar copias redactadas",run:async v=>{
   const inputs=v.files.length?await Promise.all(v.files.map(async f=>({name:f.name,text:await read(f)}))):[{name:"texto.txt",text:v.source}];
   const reports=inputs.map(item=>({name:item.name,...auditSecrets(item.text,v.entropy==="Sí")}));
   const count=reports.reduce((sum,r)=>sum+r.findings.length,0);
   return json(reports.map(({name,findings})=>({archivo:name,hallazgos:findings})),{message:count+" posibles secretos. Revisa las copias antes de compartir.",files:reports.map((x,i)=>[(i+1)+"-redactado-"+x.name,x.redacted])});
 }}
};

