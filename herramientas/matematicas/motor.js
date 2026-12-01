"use strict";

const MT={};
const mField=(key,label,value,type="text",options)=>({key,label,value,type,options});
const mText=(key,label,value="")=>mField(key,label,value);
const mArea=(key,label,value="")=>mField(key,label,value,"textarea");
const mMode=(key,label,options,value=options[0])=>mField(key,label,value,"select",options);
const mFile=(key,label)=>mField(key,label,null,"file");
const mFormat=new Intl.NumberFormat("es-ES",{maximumSignificantDigits:12});
function mShow(n){
  if(typeof n==="bigint")return n.toString();
  if(typeof n!=="number")return String(n);
  if(!Number.isFinite(n))return "Indefinido";
  if(n!==0&&(Math.abs(n)<1e-6||Math.abs(n)>1e12))return n.toExponential(8);
  return mFormat.format(Object.is(n,-0)?0:n);
}
function mNumber(s,label="el número"){
  if(!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(String(s).trim()))throw Error("Introduce un valor numérico válido para "+label+".");
  const n=Number(String(s).trim().replace(",","."));
  if(!Number.isFinite(n))throw Error("El valor de "+label+" está fuera del rango.");
  return n;
}
function mInt(s,min,max,label){const n=mNumber(s,label);if(!Number.isInteger(n)||n<min||n>max)throw Error("Introduce un entero entre "+min+" y "+max+" para "+label+".");return n;}
function mBig(s){const t=String(s).trim();if(!/^[+-]?\d{1,2000}$/.test(t))throw Error("Introduce un número entero de hasta 2000 cifras.");return BigInt(t);}
function mGCD(a,b){a=a<0n?-a:a;b=b<0n?-b:b;while(b)[a,b]=[b,a%b];return a;}
function mRange(lo,hi){if(!Number.isFinite(lo)||!Number.isFinite(hi)||lo>=hi||!Number.isFinite(hi-lo))throw Error("El límite superior debe ser mayor que el inferior.");return [lo,hi];}
const mRes=(title,steps=[],extra={})=>({title,steps,...extra});
const mColors=["#b3232d","#2464b7","#26876b","#8053a3","#b05b16"];
const mFuncs={sin:Math.sin,cos:Math.cos,tan:Math.tan,asin:Math.asin,acos:Math.acos,atan:Math.atan,sqrt:Math.sqrt,cbrt:Math.cbrt,exp:Math.exp,ln:Math.log,log:Math.log10,abs:Math.abs,floor:Math.floor,ceil:Math.ceil,round:Math.round};
function mParse(source,allowed=["x"]){
  const input=source.trim().toLowerCase().replaceAll("π","pi").replace(/[−–]/g,"-").replace(/[×·]/g,"*").replace(/÷/g,"/").replaceAll("²","^2").replaceAll("³","^3");
  if(!input||input.length>600)throw Error("Escribe una expresión de hasta 600 caracteres.");
  const tokens=input.match(/\d+(?:[.,]\d+)?(?:e[+-]?\d+)?|[.,]\d+(?:e[+-]?\d+)?|[a-z]+|[+*/^()-]|[^\s]/gi)||[];
  if(tokens.length>220)throw Error("La expresión tiene demasiados términos.");
  let i=0;
  const precedence={"+":1,"-":1,"*":2,"/":2,"^":4};
  function expr(min){
    const t=tokens[i++];let left;
    if(t==="("){left=expr(0);if(tokens[i++]!==")")throw Error("Falta cerrar un paréntesis.");}
    else if(t==="+"||t==="-"){const a=expr(3);left=t==="-"?["neg",a]:a;}
    else if(t&&/^[0-9.,]/.test(t))left=["n",mNumber(t)];
    else if(t==="pi"||t==="e")left=["c",t];
    else if(allowed.includes(t))left=["v",t];
    else if(Object.hasOwn(mFuncs,t)){
      if(tokens[i++]!=="(")throw Error("Escribe la función entre paréntesis, por ejemplo "+t+"(x).");
      const a=expr(0);if(tokens[i++]!==")")throw Error("Falta cerrar el paréntesis de "+t+".");left=["f",t,a];
    }else throw Error("Término no reconocido: "+(t||"(fin de expresión)")+".");
    while(i<tokens.length){
      const current=tokens[i],implicit=current==="("||/^[a-z]/.test(current),op=implicit?"*":current,p=precedence[op];
      if(p===undefined||p<min)break;
      if(!implicit)i++;
      left=[op,left,expr(p+(op==="^"?0:1))];
    }
    return left;
  }
  const node=expr(0);if(i!==tokens.length)throw Error("Revisa los símbolos o paréntesis cerca de "+tokens[i]+".");return node;
}
function mEval(node,x=0,deg=false,ans=0){
  const [k,a,b]=node;
  if(k==="n")return a;
  if(k==="v")return a==="ans"?ans:x;
  if(k==="c")return a==="pi"?Math.PI:Math.E;
  if(k==="neg")return -mEval(a,x,deg,ans);
  if(k==="f"){
    let v=mEval(b,x,deg,ans);
    if(deg&&["sin","cos","tan"].includes(a))v*=Math.PI/180;
    const n=mFuncs[a](v);
    return deg&&["asin","acos","atan"].includes(a)?n*180/Math.PI:n;
  }
  const u=mEval(a,x,deg,ans),v=mEval(b,x,deg,ans);
  switch(k){case "+":return u+v;case "-":return u-v;case "*":return u*v;case "/":return u/v;case "^":return u**v;}
}
function mPrint(node){
  const [k,a,b]=node;
  if(k==="n"||k==="v"||k==="c")return String(a);
  if(k==="f")return a+"("+mPrint(b)+")";
  if(k==="neg")return "−("+mPrint(a)+")";
  return "("+mPrint(a)+" "+k+" "+mPrint(b)+")";
}
const mN=n=>["n",n],mIs=(a,n)=>a[0]==="n"&&a[1]===n,mF=(f,a)=>["f",f,a],mNeg=a=>a[0]==="n"?mN(-a[1]):["neg",a];
function mOp(op,a,b){
  if(op==="+"&&mIs(a,0))return b;
  if((op==="+"||op==="-")&&mIs(b,0))return a;
  if(op==="*"&&(mIs(a,0)||mIs(b,0)))return mN(0);
  if(op==="*"&&mIs(a,1))return b;
  if((op==="*"||op==="/"||op==="^")&&mIs(b,1))return a;
  if(op==="^"&&mIs(b,0))return mN(1);
  if(a[0]==="n"&&b[0]==="n"){const v=mEval([op,a,b]);if(Number.isFinite(v))return mN(v);}
  return [op,a,b];
}
function mDifferentiate(root,steps){
  let count=0;
  function derive(node){
    if(++count>600)throw Error("Reduce el tamaño de la función.");
    const [k,a,b]=node,op=mOp,n=mN,f=mF;
    const note=s=>{if(!steps.includes(s))steps.push(s);};
    if(k==="n"||k==="c")return n(0);
    if(k==="v")return n(1);
    if(k==="neg")return mNeg(derive(a));
    if(k==="+"||k==="-"){note("Deriva cada término de la suma o resta.");return op(k,derive(a),derive(b));}
    if(k==="*"){note("Producto: (uv)' = u'v + uv'.");return op("+",op("*",derive(a),b),op("*",a,derive(b)));}
    if(k==="/"){note("Cociente: (u/v)' = (u'v − uv')/v².");return op("/",op("-",op("*",derive(a),b),op("*",a,derive(b))),op("^",b,n(2)));}
    if(k==="^"){
      if(b[0]==="n"){note("Potencia: (uⁿ)' = n·uⁿ⁻¹·u'.");return mIs(b,0)?n(0):op("*",op("*",b,op("^",a,n(b[1]-1))),derive(a));}
      note("Potencia general: usa e^(v·ln(u)), para base positiva.");
      return op("*",node,op("+",op("*",derive(b),f("ln",a)),op("*",b,op("/",derive(a),a))));
    }
    note("Cadena: deriva la función exterior y multiplica por la derivada interior.");
    const outer={
      sin:()=>f("cos",b),cos:()=>mNeg(f("sin",b)),tan:()=>op("/",n(1),op("^",f("cos",b),n(2))),exp:()=>node,
      ln:()=>op("/",n(1),b),log:()=>op("/",n(1),op("*",b,f("ln",n(10)))),
      sqrt:()=>op("/",n(1),op("*",n(2),node)),cbrt:()=>op("/",n(1),op("*",n(3),op("^",node,n(2)))),
      asin:()=>op("/",n(1),f("sqrt",op("-",n(1),op("^",b,n(2))))),
      acos:()=>mNeg(op("/",n(1),f("sqrt",op("-",n(1),op("^",b,n(2)))))),
      atan:()=>op("/",n(1),op("+",n(1),op("^",b,n(2)))),
      abs:()=>op("/",b,node)
    };
    if(!outer[a])throw Error("La derivación simbólica de "+a+" no está disponible.");
    return op("*",outer[a](),derive(b));
  }
  return derive(root);
}
function mSample(fn,min,max,n=450){
  return Array.from({length:n+1},(_,i)=>{const x=min+(max-min)*i/n;return [x,fn(x)];});
}
function mCrossings(fn,min,max){
  const points=mSample(fn,min,max,650),roots=[];
  const add=x=>{if(!roots.some(r=>Math.abs(x-r)<1e-6*Math.max(1,max-min))&&roots.length<40)roots.push(x);};
  if(points.every(p=>p[1]===0))return [];
  for(let i=0;i<points.length;i++){
    const [x,y]=points[i];if(!Number.isFinite(y))continue;
    if(Math.abs(y)<1e-12){add(x);continue;}
    if(i===0)continue;
    let [l,v]=points[i-1],r=x;
    if(!Number.isFinite(v)||Math.sign(y)===Math.sign(v))continue;
    for(let j=0;j<45;j++){
      const c=(l+r)/2,q=fn(c);
      if(Math.sign(q)===Math.sign(v)){l=c;v=q;}else r=c;
    }
    const q=(l+r)/2;if(Math.abs(fn(q))<1e-6*Math.max(1,Math.abs(y),Math.abs(points[i-1][1])))add(q);
  }
  for(let i=1;i+1<points.length;i++){
    const [x,y]=points[i];
    if(!Number.isFinite(y)||Math.abs(y)>=Math.min(Math.abs(points[i-1][1]),Math.abs(points[i+1][1])))continue;
    let a=points[i-1][0],b=points[i+1][0];
    for(let j=0;j<36;j++){const u=(2*a+b)/3,v=(a+2*b)/3;if(Math.abs(fn(u))<Math.abs(fn(v)))b=v;else a=u;}
    const mid=(a+b)/2;if(Math.abs(fn(mid))<1e-8)add(mid);
  }
  return roots.sort((a,b)=>a-b);
}
const mCsv=rows=>rows.map(r=>r.map(c=>'"'+String(c??"").replaceAll('"','""')+'"').join(",")).join("\r\n");
function mNumericTable(text){
  if(String(text).length>1500000)throw Error("Reduce la entrada a 1,5 millones de caracteres.");
  const lines=String(text).trim().split(/\r?\n/),detect=lines.find(line=>line.trim())||"";
  if(lines.length>50001)throw Error("Usa hasta 50 000 filas.");
  const pieces=detect.trim().split(/\s+/),decimalPair=pieces.length>=2&&pieces.every(s=>/^[+-]?\d+(?:,\d+)?$/.test(s));
  const sep=detect.includes("\t")?"\t":detect.includes(";")?";":detect.includes(",")&&!decimalPair?",":"";
  if(sep&&typeof dReadCsv==="function")return dReadCsv(text,sep).rows;
  return lines.filter(x=>x.trim()).map(line=>sep?line.split(sep):line.trim().split(/\s+/));
}
function mData(text,k=1){
  if(String(text).length>1500000)throw Error("Reduce el tamaño de los datos.");
  const tokens=String(text).trim().split(/[;\s]+/).filter(Boolean);
  if(tokens.length>50000)throw Error("Usa hasta 50 000 valores.");
  const data=[];let dropped=0;
  for(const token of tokens){try{data.push(mNumber(token));}catch{dropped++;}}
  if(data.length<k)throw Error("Introduce al menos "+k+" valores numéricos.");
  return {data,dropped};
}
function mCol(text,column,min=1){
  const rows=mNumericTable(text),ref=String(column).trim();
  if(!/^\d+$/.test(ref)){
    const index=rows[0]?.findIndex(x=>String(x).trim()===ref);
    if(index===undefined||index<0)throw Error("No se encontró la columna «"+ref+"».");
    return mData(rows.slice(1).map(row=>row[index]==null||String(row[index]).trim()===""?"NA":String(row[index]).trim()).join(";"),min);
  }
  const i=mInt(ref,1,500,"columna")-1,data=[];let dropped=0;
  for(const row of rows){try{data.push(mNumber(row[i]??""));}catch{dropped++;}}
  if(data.length<min)throw Error("La columna seleccionada necesita al menos "+min+" números.");
  return {data,dropped};
}
