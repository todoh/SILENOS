"use strict";

const mExpr=(value="x^2")=>mText("expr","Expresión",value);
const mBounds=(a="-5",b="5")=>[mText("a","Límite inferior",a),mText("b","Límite superior",b)];
const mXY=(points,name="Función",color=mColors[0])=>({kind:"line",points,name,color});
const mDot=(points,name="Datos",color=mColors[1])=>({kind:"points",points,name,color});
const mGraph=(series,x,y)=>({series,x,y});
const mFnum=(v,k)=>mNumber(v[k],k);
MT["calculadora-cientifica"]={
  fields:[mExpr("sin(30) + 2^3"),mMode("angle","Ángulos",["Grados","Radianes"])],history:true,
  run(v,s){
    const n=mEval(mParse(v.expr,["ans"]),0,v.angle==="Grados",s.ans??0);
    if(!Number.isFinite(n))throw Error("La operación queda fuera del dominio real o produce un valor no finito.");
    s.ans=n;return mRes(mShow(n),["Resultado numérico. Puedes reutilizarlo con ans.","Ángulos: "+v.angle+"."],{raw:String(n),history:v.expr+" = "+mShow(n)});
  }
};
MT["graficar-funciones"]={
  fields:[mArea("functions","Una función de x por línea","x^2\n2*x+3"),...mBounds(),mText("at","Consultar x","2")],pan:true,
  run(v){
    const range=mRange(mFnum(v,"a"),mFnum(v,"b")),at=mFnum(v,"at"),texts=v.functions.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    if(!texts.length||texts.length>5)throw Error("Introduce de una a cinco funciones.");
    const fs=texts.map(t=>{const node=mParse(t);return x=>mEval(node,x);});
    const rows=fs.map((f,i)=>[texts[i],mShow(f(at)),mCrossings(f,...range).map(mShow).join(", ")||"—"]);
    const crosses=[];
    for(let i=0;i<fs.length;i++)for(let j=i+1;j<fs.length;j++)for(const x of mCrossings(x=>fs[i](x)-fs[j](x),...range))crosses.push([texts[i]+" y "+texts[j],mShow(x),mShow(fs[i](x))]);
    return mRes(texts.length+" funciones",["Raíces e intersecciones estimadas en el intervalo visible. Las curvas se trazan mediante muestreo."],{
      tables:[{headers:["Función","Valor en "+mShow(at),"Raíces"],rows},{headers:["Intersección","x","y"],rows:crosses}],
      chart:mGraph(fs.map((f,i)=>mXY(mSample(f,...range),texts[i],mColors[i])),range)
    });
  }
};
MT["ecuaciones-segundo-grado"]={
  fields:[mText("a","Coeficiente a","1"),mText("b","Coeficiente b","-5"),mText("c","Coeficiente c","6")],
  run(v){
    const a=mFnum(v,"a"),b=mFnum(v,"b"),c=mFnum(v,"c");
    if(a===0){
      if(!b)return mRes(c?"Sin solución":"Infinitas soluciones",["La ecuación se reduce a "+mShow(c)+" = 0."]);
      return mRes("x = "+mShow(-c/b),["Como a = 0, se resuelve b·x + c = 0.","x = −c/b."]);
    }
    const scale=Math.max(Math.abs(a),Math.abs(b),Math.abs(c)),A=a/scale,B=b/scale,C=c/scale,D=B*B-4*A*C,vertex=-B/(2*A),y=(a*vertex+b)*vertex+c;
    const discriminant=Number.isFinite(b*b-4*a*c)?mShow(b*b-4*a*c):mShow(D)+" × "+mShow(scale)+"²";
    let result,values=[];
    if(D<0)result="x = "+mShow(vertex)+" ± "+mShow(Math.sqrt(-D)/(2*Math.abs(A)))+"i";
    else if(D===0){values=[vertex];result="Raíz doble: "+mShow(vertex);}
    else{
      const q=-.5*(B+(B>=0?1:-1)*Math.sqrt(D));values=[q/A,C/q].sort((x,y)=>x-y);result="x₁ = "+mShow(values[0])+" · x₂ = "+mShow(values[1]);
    }
    const span=Math.max(2,...values.map(x=>Math.abs(x-vertex)*1.4)),lo=vertex-span,hi=vertex+span,f=x=>(a*x+b)*x+c;
    return mRes(result,["Discriminante Δ = b² − 4ac = "+discriminant+".","Aplica x = (−b ± √Δ)/(2a).","Vértice: ("+mShow(vertex)+", "+mShow(y)+")."],{chart:Number.isFinite(lo+hi)&&lo<hi?mGraph([mXY(mSample(f,lo,hi),"Parábola"),mDot(values.map(x=>[x,0]),"Raíces")],[lo,hi]):null});
  }
};
function mFraction(input){
  const t=String(input).trim(),m=t.match(/^([+-]?)(?:(\d+)\s+)?(\d+)\s*\/\s*(-?\d+)$/);
  if(!m)return [mBig(t),1n];
  if(t.length>2000)throw Error("La fracción es demasiado larga.");
  const sign=m[1]==="-"?-1n:1n,d=BigInt(m[4]);if(!d)throw Error("El denominador debe ser distinto de cero.");
  if(m[2]&&d<0n)throw Error("Usa un denominador positivo en un número mixto.");
  return [sign*(BigInt(m[2]||0)*d+BigInt(m[3])),d];
}
const mFrac=(a,b)=>b===1n?String(a):a+"/"+b;
MT["calculadora-fracciones"]={
  fields:[mText("left","Primera fracción","1/2"),mMode("op","Operación",["+","−","×","÷"]),mText("right","Segunda fracción","1/3")],
  run(v){
    const [a,b]=mFraction(v.left),[c,d]=mFraction(v.right),op=v.op;
    if(op==="÷"&&!c)throw Error("No se puede dividir por cero.");
    const n=op==="+"?a*d+c*b:op==="−"?a*d-c*b:op==="×"?a*c:a*d,q=op==="÷"?b*c:b*d,g=mGCD(n,q),sign=q<0n?-1n:1n,num=sign*n/g,den=sign*q/g;
    const scaled=num*1000000000000n/den,negative=num<0n,abs=scaled<0n?-scaled:scaled;
    const decimal=(negative?"−":"")+abs/1000000000000n+","+String(abs%1000000000000n).padStart(12,"0").replace(/0+$/,"").padEnd(1,"0");
    return mRes(mFrac(num,den),[op==="+"||op==="−"?"Usa denominador común "+mShow((b*d<0n)?-b*d:b*d)+".":op==="÷"?"Multiplica por el recíproco de la segunda fracción.":"Multiplica numeradores y denominadores.","Antes de simplificar: "+mFrac(n,q)+".","Divide numerador y denominador por su MCD, "+g+".","Aproximación decimal: "+decimal+"."],{kind:"Exacto"});
  }
};
const mDigits="0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
MT["conversor-bases-numericas"]={
  fields:[mText("value","Número entero","FF"),mText("from","Base de origen","16"),mText("to","Base de destino","10")],
  run(v){
    const from=mInt(v.from,2,36,"base de origen"),to=mInt(v.to,2,36,"base de destino"),raw=v.value.trim().toUpperCase(),negative=raw.startsWith("-");
    const digits=raw.replace(/^[+-]/,"");if(!digits||digits.length>2000)throw Error("Introduce hasta 2000 dígitos.");
    let value=0n;
    for(const c of digits){const d=mDigits.indexOf(c);if(d<0||d>=from)throw Error("El dígito "+c+" no pertenece a la base "+from+".");value=value*BigInt(from)+BigInt(d);}
    const x=negative?-value:value,steps=["Acumula los dígitos: valor nuevo = valor anterior × "+from+" + dígito."];
    let u=value;for(let i=0;u>0n&&i<12;i++){const p=u/BigInt(to),r=u%BigInt(to);steps.push(u+" ÷ "+to+" = "+p+" con resto "+mDigits[Number(r)]+".");u=p;}
    return mRes(x.toString(to).toUpperCase(),steps,{kind:"Exacto",tables:[{headers:["Base","Resultado"],rows:[2,8,10,16].map(n=>[n,x.toString(n).toUpperCase()])}]});
  }
};
MT["mcd-mcm"]={
 fields:[mArea("values","Enteros separados por espacios, comas o saltos de línea","12 18 30")],
 run(v){
  const tokens=v.values.trim().split(/[\s,;]+/);if(tokens.length<2||tokens.length>40)throw Error("Introduce entre 2 y 40 enteros.");
  const list=tokens.map(mBig).map(x=>x<0n?-x:x),steps=[];let gcd=0n,lcm=1n;
  for(const x of list){
   let a=gcd,b=x;
   while(b){if(steps.length<36)steps.push(a+" = "+a/b+" × "+b+" + "+a%b);[a,b]=[b,a%b];}
   gcd=a;lcm=lcm&&x?lcm/mGCD(lcm,x)*x:0n;if(String(lcm).length>10000)throw Error("El mcm supera el límite de 10 000 cifras.");
  }
  return mRes("MCD = "+gcd+" · mcm = "+lcm,steps,{kind:"Exacto"});
 }
};
function mModPow(a,p,n){let x=1n;while(p){if(p&1n)x=x*a%n;a=a*a%n;p>>=1n;}return x;}
const mPrimeLimit=18446744073709551615n;
function mPrime(n){
 if(n<2n)return false;
 for(const p of [2n,3n,5n,7n,11n,13n,17n,19n,23n,29n,31n,37n]){if(n===p)return true;if(n%p===0n)return false;}
 let d=n-1n,s=0;while(!(d&1n)){d>>=1n;s++;}
 for(const a of [2n,325n,9375n,28178n,450775n,9780504n,1795265022n]){
  if(a%n===0n)continue;let x=mModPow(a%n,d,n);if(x===1n||x===n-1n)continue;
  let passed=false;for(let k=1;k<s;k++){x=x*x%n;if(x===n-1n){passed=true;break;}}
  if(!passed)return false;
 }
 return true;
}
function mFactors(value){
 const out=[],deadline=Date.now()+500;
 function factor(n){
  if(n===1n)return;
  for(const p of [2n,3n,5n,7n,11n,13n,17n,19n,23n,29n,31n,37n])if(n%p===0n){out.push(p);factor(n/p);return;}
  if(mPrime(n)){out.push(n);return;}
  for(let c=1n;c<=20n;c++){
   let x=2n,y=2n,g=1n;const f=a=>(a*a+c)%n;
   for(let i=0;i<150000&&g===1n;i++){
    if(i%256===0&&Date.now()>deadline)throw Error("No se completó la factorización dentro del tiempo disponible.");
    x=f(x);y=f(f(y));g=mGCD(x-y,n);
   }
   if(g>1n&&g<n){factor(g);factor(n/g);return;}
  }
  throw Error("No se encontró un factor dentro del límite de cálculo.");
 }
 factor(value);return out.sort((a,b)=>a<b?-1:a>b?1:0);
}
function m64(s){const n=mBig(s);if(n>mPrimeLimit||n< -mPrimeLimit)throw Error("El valor absoluto debe ser inferior a 2^64.");return n;}
MT["factorizacion-prima"]={
 fields:[mText("n","Número entero","360")],
 run(v){
  const n=m64(v.n),u=n<0n?-n:n;if(!u)throw Error("Cero no tiene factorización prima.");
  const factors=mFactors(u),exponents=new Map();let divisors=[1n];
  for(const p of factors)exponents.set(p,(exponents.get(p)||0)+1);
  for(const [p,k] of exponents){
   const old=divisors.slice();for(let i=1;i<=k;i++)for(const x of old)divisors.push(x*p**BigInt(i));
  }
  divisors.sort((a,b)=>a<b?-1:a>b?1:0);
  const expression=[...(n<0n?["−1"]:[]),...[...exponents].map(([p,k])=>p+(k>1?"^"+k:""))].join(" × ")||"1";
  return mRes(n+" = "+expression,["Comprobación del producto: "+(factors.reduce((a,b)=>a*b,1n)*(n<0n?-1n:1n))+".","Divisores positivos: "+divisors.length+"."],{kind:"Exacto",tables:[{headers:["Divisor positivo"],rows:divisors.slice(0,150).map(x=>[x])}],csv:mCsv([["Divisor positivo"],...divisors.map(x=>[x])])});
 }
};
MT["numeros-primos"]={
 fields:[mMode("mode","Operación",["Comprobar y buscar vecinos","Listar intervalo"]),mText("n","Número a comprobar","97"),...mBounds("80","110")],
 run(v){
  if(v.mode==="Listar intervalo"){
   const a=m64(v.a),b=m64(v.b);if(a>b||b-a>20000n)throw Error("El intervalo debe estar ordenado y contener hasta 20 001 enteros.");
   const rows=[];for(let i=a<2n?2n:a;i<=b;i++)if(mPrime(i))rows.push([i]);
   return mRes(rows.length+" primos",["Prueba determinista en el rango de 64 bits."],{kind:"Exacto",tables:[{headers:["Primo"],rows}],csv:mCsv([["Primo"],...rows])});
  }
  const n=m64(v.n),prime=mPrime(n),steps=["Los enteros menores que 2 no son primos."];
  if(n>1n&&!prime){try{steps.push("Divisor encontrado: "+mFactors(n)[0]+".");}catch{steps.push("Se confirmó que es compuesto. No se obtuvo un divisor dentro del límite.");}}
  let lo=n-1n,hi=n<2n?2n:n+1n;
  for(let i=0;i<4000&&lo>=2n&&!mPrime(lo);i++)lo--;
  for(let i=0;i<4000&&hi<=mPrimeLimit&&!mPrime(hi);i++)hi++;
  if(lo>=2n&&mPrime(lo))steps.push("Primo anterior: "+lo+".");
  if(hi<=mPrimeLimit&&mPrime(hi))steps.push("Primo siguiente: "+hi+".");
  return mRes(n+(prime?" es primo":" no es primo"),steps,{kind:"Exacto"});
 }
};
MT["porcentajes-regla-de-tres"]={
 fields:[mMode("mode","Cálculo",["Porcentaje de una cantidad","Variación porcentual","Valor original tras variación","Regla de tres directa","Regla de tres inversa"]),mText("a","A: cantidad, valor anterior o referencia","240"),mText("b","B: porcentaje, nuevo valor o valor asociado","15"),mText("c","C: nueva referencia en la regla de tres","100")],
 run(v){
  const a=mFnum(v,"a"),b=mFnum(v,"b"),c=v.mode.startsWith("Regla")?mFnum(v,"c"):0,mode=v.mode;
  let x,formula;
  if(mode==="Porcentaje de una cantidad"){x=a*(b/100);formula=a+" × "+b+"/100";}
  else if(mode==="Variación porcentual"){if(!a)throw Error("El valor anterior debe ser distinto de cero.");x=(b/a-1)*100;formula="("+b+" − "+a+") ÷ "+a+" × 100";}
  else if(mode==="Valor original tras variación"){if(b===-100)throw Error("Una variación del −100 % no determina el valor original.");x=a/(1+b/100);formula=a+" ÷ (1 + "+b+"/100)";}
  else if(mode.endsWith("directa")){if(!a)throw Error("La referencia A debe ser distinta de cero.");x=c*b/a;formula=c+" × "+b+" ÷ "+a;}
  else{if(!c)throw Error("La referencia C debe ser distinta de cero.");x=a*b/c;formula=a+" × "+b+" ÷ "+c;}
  if(!Number.isFinite(x))throw Error("El resultado está fuera del rango numérico.");
  return mRes(mShow(x)+(mode==="Variación porcentual"?" %":""),[formula+" = "+mShow(x)+"."]);
 }
};
function mMatrix(text){
 const rows=text.trim().split(/\r?\n/).filter(r=>r.trim()).map(r=>r.trim().split(/[ \t;]+/).map(s=>mNumber(s,"celda")));
 if(!rows.length||rows.length>10||!rows[0].length||rows[0].length>11||rows.some(r=>r.length!==rows[0].length))throw Error("Introduce una matriz rectangular de hasta 10 filas y 11 columnas.");
 return rows;
}
function mEliminate(input,cols){
 const rows=input.map(r=>r.slice()),norm=Math.max(...rows.flatMap(r=>r.slice(0,cols).map(Math.abs))),tol=Math.max(Number.MIN_VALUE,norm*1e-12),pivots=[],steps=[];let rank=0,det=1;
 for(let c=0;c<cols&&rank<rows.length;c++){
  let i=rank;
  for(let j=rank+1;j<rows.length;j++)if(Math.abs(rows[j][c])>Math.abs(rows[i][c]))i=j;
  if(Math.abs(rows[i][c])<=tol)continue;
  if(i!==rank){[rows[i],rows[rank]]=[rows[rank],rows[i]];det=-det;steps.push("Intercambia F"+(rank+1)+" y F"+(i+1)+".");}
  const p=rows[rank][c];det*=p;rows[rank]=rows[rank].map(x=>x/p);steps.push("Divide F"+(rank+1)+" por "+mShow(p)+".");
  for(let j=0;j<rows.length;j++)if(j!==rank){
   const f=rows[j][c];if(!f)continue;
   rows[j]=rows[j].map((x,k)=>k===c?0:x-f*rows[rank][k]);
   steps.push("F"+(j+1)+" ← F"+(j+1)+" − ("+mShow(f)+")·F"+(rank+1)+".");
  }
  pivots.push(c);rank++;
 }
 if(rows.some(r=>r.some(x=>!Number.isFinite(x))))throw Error("El cálculo de la matriz supera el rango numérico.");
 return {rows,rank,pivots,steps,det:rank===cols?det:0};
}
const mTableMatrix=rows=>({headers:rows[0].map((_,i)=>String(i+1)),rows:rows.map(r=>r.map(mShow))});
MT["calculadora-matrices"]={
 fields:[mArea("matrix","Matriz A, una fila por línea","1 2\n3 4"),mArea("other","Matriz B para suma o producto","2 0\n1 3"),mMode("op","Operación",["Determinante","Inversa","Rango","Transpuesta","Suma","Producto"])],
 run(v){
  const a=mMatrix(v.matrix),n=a.length,m=a[0].length,op=v.op;
  if(op==="Transpuesta")return mRes(m+" × "+n,["Intercambia filas y columnas."],{tables:[mTableMatrix(a[0].map((_,j)=>a.map(r=>r[j])))]});
  if(op==="Suma"||op==="Producto"){
   const b=mMatrix(v.other);
   if(op==="Suma"&&(b.length!==n||b[0].length!==m)||op==="Producto"&&m!==b.length)throw Error("Las dimensiones de A y B no son compatibles.");
   const r=op==="Suma"?a.map((row,i)=>row.map((x,j)=>x+b[i][j])):a.map(row=>b[0].map((_,j)=>row.reduce((s,x,i)=>s+x*b[i][j],0)));
   if(r.some(row=>row.some(x=>!Number.isFinite(x))))throw Error("El resultado está fuera del rango.");
   return mRes(op+" de matrices",[],{tables:[mTableMatrix(r)]});
  }
  if(op!=="Rango"&&n!==m)throw Error("Esta operación requiere una matriz cuadrada.");
  const full=op==="Inversa"?a.map((row,i)=>[...row,...a.map((_,j)=>Number(i===j))]):a;
  const r=mEliminate(full,m);
  if(op==="Inversa"&&r.rank<n)return mRes("La matriz es singular",r.steps);
  return mRes(op==="Inversa"?"Matriz inversa":op==="Rango"?"Rango = "+r.rank:"Determinante = "+mShow(r.det),r.steps,{tables:[mTableMatrix(op==="Inversa"?r.rows.map(row=>row.slice(m)):r.rows)]});
 }
};
MT["sistemas-ecuaciones-lineales"]={
 fields:[mArea("matrix","Matriz aumentada: coeficientes y término independiente","1 1 5\n2 -1 1")],
 run(v){
  const a=mMatrix(v.matrix),m=a[0].length-1;if(m<1)throw Error("Incluye al menos una incógnita y el término independiente.");
  const r=mEliminate(a,m),rhsTol=Math.max(Number.MIN_VALUE,...a.map(row=>Math.abs(row[m])*1e-12));
  const impossible=r.rows.some(row=>row.slice(0,m).every(x=>Math.abs(x)<1e-10)&&Math.abs(row[m])>rhsTol);
  const unique=r.rank===m,free=Array.from({length:m},(_,i)=>i).filter(i=>!r.pivots.includes(i));
  const rows=impossible?[]:r.pivots.map((j,i)=>["x"+(j+1),[mShow(r.rows[i][m]),...free.filter(k=>Math.abs(r.rows[i][k])>1e-12).map(k=>(r.rows[i][k]<0?" + ":" − ")+mShow(Math.abs(r.rows[i][k]))+"·x"+(k+1))].join("")]);
  for(const j of impossible?[]:free)rows.push(["x"+(j+1),"Parámetro libre"]);
  return mRes(impossible?"Sistema incompatible":unique?"Solución única":"Infinitas soluciones",r.steps,{tables:[...(rows.length?[{headers:["Incógnita","Valor"],rows}]:[]),mTableMatrix(r.rows)]});
 }
};
MT["calculadora-derivadas"]={
 fields:[mExpr("x^3 + sin(x)"),mText("at","Punto de evaluación","1"),...mBounds("-3","3")],
 run(v){
  const node=mParse(v.expr),steps=[],der=mDifferentiate(node,steps),x=mFnum(v,"at"),fn=z=>mEval(node,z),y=fn(x);
  const slope=Number.isFinite(y)?mEval(der,x):NaN,r=mRange(mFnum(v,"a"),mFnum(v,"b"));
  steps.push("Pendiente en x = "+mShow(x)+": "+mShow(slope)+". Los ángulos se expresan en radianes.");
  const series=[mXY(mSample(fn,...r),"f(x)")];
  if(Number.isFinite(slope+y))series.push(mXY(r.map(t=>[t,y+slope*(t-x)]),"Tangente",mColors[1]));
  return mRes("f′(x) = "+mPrint(der),steps,{kind:"Simbólico · evaluación aproximada",chart:mGraph(series,r)});
 }
};
MT["integracion-numerica"]={
 fields:[mExpr("x^2"),...mBounds("0","1"),mText("n","Subdivisiones pares para Simpson","100")],
 run(v){
  const a=mFnum(v,"a"),b=mFnum(v,"b"),n=mInt(v.n,2,10000,"subdivisiones"),node=mParse(v.expr),f=x=>mEval(node,x);
  if(n%2)throw Error("Simpson necesita un número par de subdivisiones.");
  if(a===b)return mRes("Integral = 0",["Los límites coinciden."],{kind:"Exacto"});
  const [lo,hi]=mRange(Math.min(a,b),Math.max(a,b)),sign=a<=b?1:-1;
  function calc(k){
   const h=(hi-lo)/k,l=f(lo),r=f(hi);let trap=(l+r)/2,simp=l+r;
   for(let i=1;i<k;i++){const y=f(lo+i*h);trap+=y;simp+=(i%2?4:2)*y;}
   if(!Number.isFinite(trap)||!Number.isFinite(simp))throw Error("La función tiene un valor no finito en la malla de integración.");
   return [trap*h*sign,simp*h/3*sign];
  }
  const [t,s]=calc(n),[t2,s2]=calc(n*2),points=mSample(f,lo,hi);
  return mRes("Simpson ≈ "+mShow(s2),["Trapecios: "+mShow(t2)+".","Cambio al duplicar la malla: Simpson "+mShow(Math.abs(s2-s))+" y trapecios "+mShow(Math.abs(t2-t))+".","La convergencia observada no garantiza continuidad entre puntos."],
   {chart:mGraph([{...mXY(points,"Área con signo"),fill:true}],[lo,hi])});
 }
};
function mPairs(text,min=2){
 const rows=mNumericTable(text),points=[];let dropped=0;
 for(const row of rows){try{points.push([mNumber(row[0]),mNumber(row[1])]);}catch{dropped++;}}
 if(points.length<min)throw Error("Introduce al menos "+min+" pares numéricos.");
 return {points,dropped};
}
MT["interpolacion-puntos"]={
 fields:[mArea("data","Pares x e y, una fila por punto","1 2\n2 4\n3 7"),mText("at","Valor de x a estimar","1,5"),mMode("mode","Método",["Lineal por tramos","Polinómica de Newton"])],
 run(v){
  const {points,dropped}=mPairs(v.data),p=points.sort((a,b)=>a[0]-b[0]),x=mFnum(v,"at");
  if(p.length>2500||p.some((r,i)=>i&&r[0]===p[i-1][0]))throw Error("Usa hasta 2500 puntos y valores x diferentes.");
  const lo=p[0][0],hi=p.at(-1)[0],coeff=p.map(r=>r[1]);
  if(v.mode.startsWith("Polinómica")){
   if(p.length>30)throw Error("La interpolación polinómica admite hasta 30 puntos.");
   for(let j=1;j<p.length;j++)for(let i=p.length-1;i>=j;i--)coeff[i]=(coeff[i]-coeff[i-1])/(p[i][0]-p[i-j][0]);
  }
  function f(z){
   if(v.mode.startsWith("Polinómica")){let y=coeff.at(-1);for(let i=p.length-2;i>=0;i--)y=coeff[i]+(z-p[i][0])*y;return y;}
   let a=0,b=p.length-1;while(a+1<b){const i=(a+b)>>1;if(p[i][0]<=z)a=i;else b=i;}
   return p[a][1]+(z-p[a][0])*(p[b][1]-p[a][1])/(p[b][0]-p[a][0]);
  }
  return mRes("y("+mShow(x)+") ≈ "+mShow(f(x)),[v.mode+". "+(x<lo||x>hi?"Extrapolación fuera del intervalo observado.":"Dentro del intervalo observado."),dropped+" filas omitidas."],{chart:mGraph([mXY(mSample(f,lo,hi),"Interpolación"),mDot(p),mDot([[x,f(x)]],"Estimación",mColors[2])])});
 }
};
MT["combinaciones-permutaciones"]={
 fields:[mText("n","Elementos disponibles n","10"),mText("k","Elementos seleccionados k","3"),mMode("mode","Tipo",["Sin orden, sin repetición","Con orden, sin repetición","Sin orden, con repetición","Con orden, con repetición"])],
 run(v){
  const n=mInt(v.n,1,10000,"n"),k=mInt(v.k,0,2500,"k"),ordered=v.mode.startsWith("Con orden"),repeat=v.mode.includes(", con");
  let x=1n,formula;
  if(!repeat&&k>n){x=0n;formula="k > n: no hay selecciones.";}
  else if(ordered&&repeat){x=BigInt(n)**BigInt(k);formula="n^k";}
  else if(ordered){for(let i=0;i<k;i++)x*=BigInt(n-i);formula="n!/(n−k)!";}
  else{
   const N=repeat?n+k-1:n,K=Math.min(k,N-k);
   for(let i=1;i<=K;i++)x=x*BigInt(N-K+i)/BigInt(i);
   formula=repeat?"C(n+k−1,k)":"C(n,k) = n!/(k!·(n−k)!)";
  }
  const steps=[formula];
  if(x>0n&&x<=60n&&n<=10&&k<=8&&k>0){
   const all=[];
   function visit(prefix,start){if(prefix.length===k){all.push(prefix.join("–"));return;}for(let i=start;i<=n;i++){if(!repeat&&prefix.includes(i))continue;visit([...prefix,i],ordered?1:repeat?i:i+1);}}
   visit([],1);steps.push("Selecciones: "+all.join(", ")+".");
  }
  return mRes(x.toString(),steps,{kind:"Exacto"});
 }
};
