"use strict";

const mDataFields=(example="2; 4; 6; 6; 8; 10")=>[mArea("data","Valores separados por espacios, punto y coma o saltos de línea",example),mFile("data","Cargar CSV o texto"),mText("col","Columna CSV por número o encabezado (opcional)")];
const mGetData=(v,min=1)=>v.col.trim()?mCol(v.data,v.col,min):mData(v.data,min);
const mAvg=a=>a.reduce((s,x,i)=>s+(x-s)/(i+1),0);
const mSort=a=>a.slice().sort((x,y)=>x-y);
function mVar(a,sample){const avg=mAvg(a);return a.reduce((s,x)=>s+(x-avg)**2/(a.length-Number(sample)),0);}
function mQuantile(sorted,p){const i=(sorted.length-1)*p,n=Math.floor(i);return sorted[n]+(i-n)*((sorted[n+1]??sorted[n])-sorted[n]);}
function mModes(data){
 const count=new Map();let maximum=0;
 for(const x of data){const n=(count.get(x)||0)+1;count.set(x,n);maximum=Math.max(maximum,n);}
 return maximum<2?"Sin moda":[...count].filter(([,n])=>n===maximum).map(([x])=>x).slice(0,30).map(mShow).join(", ");
}
MT["estadistica-descriptiva"]={
 fields:[...mDataFields(),mMode("kind","Conjunto",["Muestra","Población"])],
 run(v){
  const sample=v.kind==="Muestra",{data,dropped}=mGetData(v,sample?2:1),sorted=mSort(data),variance=mVar(data,sample);
  const rows=[["Observaciones",data.length],["Media",mShow(mAvg(data))],["Mediana",mShow(mQuantile(sorted,.5))],["Moda",mModes(data)],
   ["Q1",mShow(mQuantile(sorted,.25))],["Q3",mShow(mQuantile(sorted,.75))],["Mínimo",mShow(sorted[0])],["Máximo",mShow(sorted.at(-1))],
   ["Varianza",mShow(variance)],["Desviación estándar",mShow(Math.sqrt(variance))]];
  return mRes(v.kind+" de "+data.length+" valores",["Varianza con divisor "+(sample?"n − 1":"n")+".","Cuartiles con interpolación lineal (tipo 7).",dropped+" valores omitidos."],{tables:[{headers:["Medida","Valor"],rows}],csv:mCsv([["Medida","Valor"],...rows])});
 }
};
function mHistogram(data,bins,userWidth){
 const sorted=mSort(data),low=sorted[0],high=sorted.at(-1);
 const pad=Math.max(.5,Math.abs(low)*.02);
 const a=low===high?low-pad:low,b=low===high?high+pad:high;
 const width=userWidth||(b-a)/bins,actual=userWidth?Math.max(1,Math.ceil((b-a)/width)):bins;
 if(!Number.isFinite(width)||width<=0||actual>200)throw Error("El ancho debe ser positivo y producir hasta 200 intervalos.");
 const counts=Array(actual).fill(0);
 for(const x of data)counts[Math.max(0,Math.min(actual-1,Math.floor((x-a)/width)))]++;
 return counts.map((n,i)=>[a+width*i,a+width*(i+1),n,n/data.length,n/data.length/width]);
}
const mBar=(bars,name,color=mColors[0])=>({kind:"bars",bars,name,color});
MT["generador-histogramas"]={
 fields:[...mDataFields("1; 2; 2; 3; 4; 4; 5; 6; 7; 8"),mText("bins","Número de intervalos","4"),mText("width","Ancho fijo (opcional)"),mMode("kind","Eje vertical",["Frecuencia absoluta","Frecuencia relativa","Densidad"])],
 run(v){
  const {data,dropped}=mGetData(v),bins=mInt(v.bins,1,200,"intervalos"),width=v.width.trim()?mFnum(v,"width"):undefined;
  if(width!==undefined&&width<=0)throw Error("El ancho debe ser positivo.");
  const result=mHistogram(data,bins,width),i=["Frecuencia absoluta","Frecuencia relativa","Densidad"].indexOf(v.kind)+2,headers=["Desde","Hasta","Frecuencia","Proporción","Densidad"];
  return mRes(result.length+" intervalos",["Cada intervalo incluye el límite inferior. El último también incluye el límite superior.",data.length+" datos usados y "+dropped+" omitidos."],{
   tables:[{headers,rows:result.map(r=>r.map(mShow))}],csv:mCsv([headers,...result]),chart:mGraph([mBar(result.map(r=>[r[0],r[1],r[i]]),v.kind)])
  });
 }
};
MT["diagrama-de-caja"]={
 fields:[mArea("data","Un grupo por línea. Opcional: nombre: valores","Grupo A: 1; 3; 4; 5; 12\nGrupo B: 2; 3; 4; 5; 6"),mFile("data","Cargar texto con grupos"),mMode("rule","Bigotes",["Regla de Tukey (1,5 × RIC)","Mínimo y máximo"])],
 run(v){
  const lines=v.data.trim().split(/\r?\n/).filter(r=>r.trim());if(!lines.length||lines.length>15)throw Error("Introduce entre 1 y 15 grupos.");
  const groups=lines.map((line,i)=>{
   const colon=line.indexOf(":"),name=colon<0?"Grupo "+(i+1):line.slice(0,colon).trim()||"Grupo "+(i+1);
   const {data,dropped}=mData(line.slice(colon+1),2),q=mSort(data),a=mQuantile(q,.25),b=mQuantile(q,.5),c=mQuantile(q,.75),f=1.5*(c-a);
   const low=v.rule.startsWith("Regla")?a-f:-Infinity,high=v.rule.startsWith("Regla")?c+f:Infinity;
   const l=q.find(x=>x>=low),r=q.findLast(x=>x<=high),out=q.filter(x=>x<low||x>high);
   return {name,a,b,c,l,r,out,n:q.length,dropped};
  });
  const rows=groups.map(g=>[g.name,g.n,...[g.l,g.a,g.b,g.c,g.r].map(mShow),g.out.map(mShow).slice(0,30).join(", ")||"—",g.dropped]);
  return mRes(groups.length+" grupos",["Cuartiles por interpolación lineal (tipo 7). "+v.rule+"."],{chart:{boxes:groups},tables:[{headers:["Grupo","n","Bigote inferior","Q1","Mediana","Q3","Bigote superior","Atípicos","Omitidos"],rows}],csv:mCsv([["Grupo","n","Bigote inferior","Q1","Mediana","Q3","Bigote superior","Atípicos","Omitidos"],...rows])});
 }
};
function mPairedColumns(v){
 if(!v.xcol.trim()&&!v.ycol.trim())return mPairs(v.data);
 if(!v.xcol.trim()||!v.ycol.trim())throw Error("Indica las dos columnas.");
 const rows=mNumericTable(v.data),refs=[v.xcol,v.ycol].map(s=>s.trim()),named=refs.some(s=>!/^\d+$/.test(s));
 const [i,j]=refs.map(s=>/^\d+$/.test(s)?mInt(s,1,500,"columna")-1:rows[0].findIndex(x=>x.trim()===s));
 if(i<0||j<0)throw Error("No se encontró alguna de las columnas.");
 const points=[];let dropped=0;
 for(const row of named?rows.slice(1):rows){try{points.push([mNumber(row[i]??""),mNumber(row[j]??"")]);}catch{dropped++;}}
 if(points.length<2)throw Error("Haz que al menos dos filas tengan ambos valores.");
 return {points,dropped};
}
const mPairFields=()=>[mArea("data","Pares X Y. Usa punto y coma para datos con coma decimal","1 2\n2 4\n3 6"),mFile("data","Cargar CSV o texto"),mText("xcol","Columna X (opcional)"),mText("ycol","Columna Y (opcional)")];
function mCov(points){
 const mx=mAvg(points.map(p=>p[0])),my=mAvg(points.map(p=>p[1]));
 let xx=0,xy=0,yy=0;
 for(const [x,y] of points){const a=x-mx,b=y-my;xx+=a*a;xy+=a*b;yy+=b*b;}
 if(![xx,xy,yy].every(Number.isFinite))throw Error("Escala los datos a un rango numérico más pequeño.");
 return {mx,my,xx,xy,yy,r:xx&&yy?xy/Math.sqrt(xx)/Math.sqrt(yy):NaN};
}
function mRanks(data){
 const order=data.map((_,i)=>i).sort((i,j)=>data[i]-data[j]),ranks=Array(data.length);
 for(let i=0;i<order.length;){let j=i+1;while(j<order.length&&data[order[i]]===data[order[j]])j++;
  for(let k=i;k<j;k++)ranks[order[k]]=(i+j+1)/2;i=j;
 }
 return ranks;
}
MT["calculadora-correlacion"]={
 fields:mPairFields(),
 run(v){
  const {points,dropped}=mPairedColumns(v),p=mCov(points),x=mRanks(points.map(r=>r[0])),y=mRanks(points.map(r=>r[1])),s=mCov(x.map((n,i)=>[n,y[i]]));
  return mRes("Pearson = "+mShow(p.r)+" · Spearman = "+mShow(s.r),[points.length+" pares válidos y "+dropped+" omitidos.","Spearman usa rangos medios en empates.",Number.isFinite(p.r)?"Los coeficientes describen asociación.":"Una columna constante deja el coeficiente indefinido."],{chart:mGraph([mDot(points)])});
 }
};
MT["regresion-lineal"]={
 fields:[...mPairFields(),mText("at","X para predecir","4")],
 run(v){
  const {points,dropped}=mPairedColumns(v),{mx,my,xx,xy,yy,r}=mCov(points),x=mFnum(v,"at");
  if(!xx)throw Error("X es constante y no permite ajustar una pendiente.");
  const b=xy/xx,a=my-b*mx,f=x=>my+b*(x-mx),r2=yy?r*r:NaN;
  const xs=mSort(points.map(p=>p[0])),lo=xs[0],hi=xs.at(-1)[0],prediction=f(x),residuals=points.map(([x,y])=>[x,y,f(x),y-f(x)]);
  const headers=["x","y","Ajuste","Residuo"];
  return mRes("ŷ = "+mShow(a)+(b<0?" − ":" + ")+mShow(Math.abs(b))+"x",["R²: "+mShow(r2)+".",points.length+" pares usados · "+dropped+" omitidos.","Predicción en x = "+mShow(x)+": "+mShow(prediction)+(x<lo||x>hi?" (extrapolación).":"." )],
   {chart:mGraph([mDot(points),mXY([[lo,f(lo)],[hi,f(hi)]],"Ajuste"),mDot([[x,prediction]],"Predicción",mColors[2])]),
    secondary:mGraph([mDot(residuals.map(p=>[p[0],p[3]]),"Residuos")]),
    tables:[{headers,rows:residuals.slice(0,300).map(r=>r.map(mShow))}],csv:mCsv([headers,...residuals])});
 }
};
function mNormalCDF(x){
 if(x===0)return .5;
 const z=Math.abs(x)/Math.SQRT2,t=1/(1+.3275911*z);
 const p=t*(.254829592+t*(-.284496736+t*(1.421413741+t*(-1.453152027+1.061405429*t))))*Math.exp(-z*z)/2;
 return x<0?p:1-p;
}
const mNormalPDF=x=>Math.exp(-x*x/2)/Math.sqrt(2*Math.PI);
function mLogGamma(x){
 const cof=[676.5203681218851,-1259.1392167224028,771.3234287776531,-176.6150291621406,12.507343278686905,-.13857109526572012,9.984369578019572e-6,1.505632735149312e-7];
 if(x<.5)return Math.log(Math.PI/Math.sin(Math.PI*x))-mLogGamma(1-x);
 let z=x-1,a=.99999999999980993;
 for(const [i,c] of cof.entries())a+=c/(z+i+1);
 const t=z+7.5;return .5*Math.log(2*Math.PI)+(z+.5)*Math.log(t)-t+Math.log(a);
}
function mBetaCF(a,b,x){
 const safe=n=>Math.abs(n)<1e-30?1e-30:n;
 let d=1/safe(1-(a+b)*x/(a+1)),c=1,h=d;
 for(let m=1;m<=300;m++){
  const j=2*m;
  const factors=[m*(b-m)*x/((a+j-1)*(a+j)),-(a+m)*(a+b+m)*x/((a+j)*(a+j+1))];
  for(const [i,q] of factors.entries()){
   d=1/safe(1+q*d);c=safe(1+q/c);h*=d*c;
   if(i===1&&Math.abs(d*c-1)<3e-13)return h;
  }
 }
 return h;
}
function mBeta(a,b,x){
 if(x<=0)return 0;if(x>=1)return 1;
 const base=Math.exp(mLogGamma(a+b)-mLogGamma(a)-mLogGamma(b)+a*Math.log(x)+b*Math.log1p(-x));
 return x<(a+1)/(a+b+2)?base*mBetaCF(a,b,x)/a:1-base*mBetaCF(b,a,1-x)/b;
}
function mPositiveQuantile(cdf,p){
 let a=0,b=2;
 while(cdf(b)<p&&b<1e6)b*=2;
 for(let i=0;i<64;i++){const m=(a+b)/2;if(cdf(m)<p)a=m;else b=m;}
 return (a+b)/2;
}
function mStudent(df,p){return mPositiveQuantile(df>1e6?mNormalCDF:t=>1-.5*mBeta(df/2,.5,df/(df+t*t)),p);}
function mRandom(seed){let n=2166136261;for(const c of String(seed))n=Math.imul(n^c.codePointAt(0),16777619);return ()=>{n=(n+0x6d2b79f5)|0;let a=Math.imul(n^n>>>15,1|n);a^=a+Math.imul(a^a>>>7,61|a);return ((a^a>>>14)>>>0)/4294967296;};}
function mProbability(s,label){const n=mNumber(s,label);if(n<0||n>1)throw Error(label+" debe estar entre 0 y 1.");return n;}
MT["distribuciones-probabilidad"]={
 fields:[mMode("model","Distribución",["Normal","Uniforme","Binomial","Poisson"]),mText("p1","Parámetro A: media, mínimo, n o λ","0"),mText("p2","Parámetro B: desviación, máximo o p","1"),
   ...mBounds("-1","1"),mText("trials","Simulaciones (0 = desactivar)","1000"),mText("seed","Semilla","silenos")],
 run(v){
  const a=mFnum(v,"p1"),b=v.model==="Poisson"?0:mFnum(v,"p2"),l=mFnum(v,"a"),h=mFnum(v,"b"),n=mInt(v.trials,0,20000,"simulaciones"),rand=mRandom(v.seed);
  if(l>h)throw Error("Ordena los límites de probabilidad.");
  let probability,chart,inside=0;
  if(v.model==="Normal"||v.model==="Uniforme"){
   const normal=v.model==="Normal";
   if(normal&&b<=0||!normal&&b<=a)throw Error(normal?"La desviación debe ser positiva.":"El máximo debe superar al mínimo.");
   const cdf=normal?x=>mNormalCDF((x-a)/b):x=>Math.max(0,Math.min(1,(x-a)/(b-a)));
   probability=cdf(h)-cdf(l);
   const from=normal?a-4*b:a-(b-a)*.12,to=normal?a+4*b:b+(b-a)*.12,pdf=normal?x=>mNormalPDF((x-a)/b)/b:x=>x>=a&&x<=b?1/(b-a):0;
   const ls=Math.max(l,from),rs=Math.min(h,to);
   const series=[mXY(mSample(pdf,from,to),"Densidad")];
   if(rs>ls)series.push({...mXY(mSample(pdf,ls,rs,200),"Región",mColors[1]),fill:true});
   chart=mGraph(series,[from,to]);
   for(let i=0;i<n;i++){
    const x=normal?a+b*Math.sqrt(-2*Math.log(rand()||Number.MIN_VALUE))*Math.cos(2*Math.PI*rand()):a+(b-a)*rand();
    inside+=Number(x>=l&&x<=h);
   }
  }else{
   const bin=v.model==="Binomial";
   if(bin&&(!Number.isInteger(a)||a<0||a>2000||b<0||b>1)||!bin&&(a<0||a>500))throw Error(bin?"Usa n entero entre 0 y 2000 y p entre 0 y 1.":"Usa λ entre 0 y 500.");
   const end=bin?a:Math.ceil(Math.max(30,a+15*Math.sqrt(a+1)));
   const pmf=k=>bin?(b===0?+(k===0):b===1?+(k===a):Math.exp(mLogGamma(a+1)-mLogGamma(k+1)-mLogGamma(a-k+1)+k*Math.log(b)+(a-k)*Math.log1p(-b))):
    a===0?+(k===0):Math.exp(-a+k*Math.log(a)-mLogGamma(k+1));
   const mass=Array.from({length:end+1},(_,k)=>pmf(k)),cdf=[];let total=0;
   probability=0;
   for(const [k,p] of mass.entries()){total+=p;cdf.push(total);if(k>=l&&k<=h)probability+=p;}
   for(let i=0;i<n;i++){
    const target=rand()*total;let left=0,right=end;
    while(left<right){const m=(left+right)>>1;if(cdf[m]<target)left=m+1;else right=m;}
    inside+=Number(left>=l&&left<=h);
   }
   const bands=mass.map((p,k)=>[k-.45,k+.45,p]).filter(r=>r[2]>1e-8);
   const insideBands=bands.filter(r=>r[0]+.45>=l&&r[0]+.45<=h);
   chart=mGraph([mBar(bands,"Masa"),mBar(insideBands,"Región",mColors[1])]);
  }
  return mRes("P("+mShow(l)+" ≤ X ≤ "+mShow(h)+") ≈ "+mShow(Math.max(0,Math.min(1,probability))),[v.model+".",...(n?["Simulación: "+inside+" de "+n+" · proporción "+mShow(inside/n)+". Semilla: "+v.seed+"."]:[])],{chart});
 }
};
function mConfidence(s){const n=mNumber(s,"confianza");if(n<=50||n>=100)throw Error("La confianza debe ser mayor que 50 % y menor que 100 %.");return n/100;}
MT["intervalos-de-confianza"]={
 fields:[mMode("mode","Parámetro",["Media con t de Student","Proporción con Wilson"]),mArea("data","Datos de la media (opcional)"),mText("n","Tamaño muestral","25"),
  mText("mean","Media muestral o número de éxitos","50"),mText("sd","Desviación estándar muestral","10"),mText("confidence","Nivel de confianza (%)","95")],
 run(v){
  const confidence=mConfidence(v.confidence),p=(1+confidence)/2,steps=[];
  let center,low,high,n;
  if(v.mode.startsWith("Media")){
   const data=v.data.trim()?mData(v.data,2):null;
   n=data?data.data.length:mInt(v.n,2,1000000000,"tamaño muestral");
   center=data?mAvg(data.data):mFnum(v,"mean");
   const sd=data?Math.sqrt(mVar(data.data,true)):mFnum(v,"sd");
   if(sd<0)throw Error("La desviación debe ser mayor o igual que cero.");
   if(data)steps.push(data.dropped+" valores omitidos.");
   const t=mStudent(n-1,p),margin=t*sd/Math.sqrt(n);low=center-margin;high=center+margin;
   steps.push("Media ± t · s/√n. Valor crítico t: "+mShow(t)+"; margen: "+mShow(margin)+".","Supone observaciones independientes y una media aproximadamente normal.");
  }else{
   n=mInt(v.n,1,1000000000,"tamaño muestral");
   const successes=mInt(v.mean,0,n,"éxitos"),z=mPositiveQuantile(mNormalCDF,p),pHat=successes/n,w=z*z/n;
   center=pHat;const middle=(pHat+w/2)/(1+w),half=z*Math.sqrt(pHat*(1-pHat)/n+z*z/(4*n*n))/(1+w);
   low=Math.max(0,middle-half);high=Math.min(1,middle+half);
   steps.push("Wilson para observaciones independientes. Margen inferior: "+mShow(center-low)+"; superior: "+mShow(high-center)+".");
  }
  return mRes("["+mShow(low)+" ; "+mShow(high)+"]",["Estimación puntual: "+mShow(center)+" · n = "+n+" · confianza "+mShow(confidence*100)+" %.",...steps]);
 }
};
MT["simulador-muestreo"]={
 fields:[...mDataFields("2; 4; 6; 8; 10; 12"),mText("n","Tamaño de cada muestra","3"),mText("runs","Número de repeticiones","1000"),mMode("replace","Selección",["Con reemplazo","Sin reemplazo"]),
   mMode("measure","Estadística",["Media","Proporción de valores ≥ umbral"]),mText("threshold","Umbral para la proporción","6"),mText("seed","Semilla","silenos")],
 run(v){
  const {data,dropped}=mGetData(v),n=mInt(v.n,1,20000,"muestra"),runs=mInt(v.runs,1,20000,"repeticiones"),repeat=v.replace==="Con reemplazo",average=v.measure==="Media";
  if(!repeat&&n>data.length)throw Error("Sin reemplazo, la muestra no puede superar la población.");
  if(n*runs>2500000)throw Error("Reduce el tamaño o las repeticiones: máximo 2,5 millones de extracciones.");
  const t=average?0:mFnum(v,"threshold"),value=x=>average?x:Number(x>=t),rand=mRandom(v.seed),results=[];
  for(let i=0;i<runs;i++){
   let sum=0;const chosen=new Map();
   for(let j=0;j<n;j++){
    const k=Math.floor(rand()*(repeat?data.length:data.length-j));
    if(repeat)sum+=value(data[k]);
    else{sum+=value(data[chosen.get(k)??k]);const last=data.length-j-1;chosen.set(k,chosen.get(last)??last);}
   }
   results.push(sum/n);
  }
  const bins=mHistogram(results,Math.min(30,Math.ceil(Math.sqrt(runs)))),population=mAvg(data.map(value));
  return mRes(runs+" muestras simuladas",["Población: "+data.length+" · omitidos: "+dropped+" · tamaño muestral: "+n+".","Estadística de la población: "+mShow(population)+".","Promedio de las estadísticas simuladas: "+mShow(mAvg(results))+".","Semilla: "+v.seed+" · "+v.replace+"."],{kind:"Simulado",chart:mGraph([mBar(bins.map(r=>r.slice(0,3)),"Frecuencia")]),csv:mCsv([["Muestra","Estadística"],...results.map((x,i)=>[i+1,x])])});
 }
};
MT["probabilidad-condicional-bayes"]={
 fields:[mMode("mode","Entrada",["Árbol con probabilidades","Tabla de contingencia"]),mText("a","P(A) o conteo A y B","0.2"),mText("b","P(B|A) o conteo A y no B","0.8"),
   mText("c","P(B|no A) o conteo no A y B","0.1"),mText("d","Conteo no A y no B","40")],
 run(v){
  let ab,notAb,a,b;
  if(v.mode.startsWith("Árbol")){
   a=mProbability(v.a,"P(A)");b=mProbability(v.b,"P(B|A)");const c=mProbability(v.c,"P(B|no A)");
   ab=a*b;notAb=(1-a)*c;
  }else{
   const values=["a","b","c","d"].map(k=>mInt(v[k],0,1000000000,k)),[x,y,z]=values,total=values.reduce((a,b)=>a+b,0);
   if(!total)throw Error("La tabla está vacía.");
   a=(x+y)/total;b=x+y?x/(x+y):NaN;ab=x/total;notAb=z/total;
  }
  const p=ab+notAb,post=p?ab/p:NaN,rows=[["A → B",ab],["A → no B",a-ab],["no A → B",notAb],["no A → no B",1-a-notAb]];
  return mRes("P(A | B) = "+mShow(post),["P(A) = "+mShow(a)+" y P(B | A) = "+mShow(b)+".","Probabilidad total P(B) = "+mShow(ab)+" + "+mShow(notAb)+" = "+mShow(p)+".",p?"Bayes: P(A ∩ B) ÷ P(B).":"P(B) = 0 y la probabilidad condicional es indefinida."],{tables:[{headers:["Rama","Probabilidad conjunta"],rows:rows.map(([s,x])=>[s,mShow(x)])}],tree:rows});
 }
};
MT["tamano-de-muestra"]={
 fields:[mText("confidence","Nivel de confianza (%)","95"),mText("error","Margen de error en puntos porcentuales","5"),mText("p","Proporción prevista (0 a 1)","0.5"),mText("population","Tamaño de población (opcional)")], 
 run(v){
  const conf=mConfidence(v.confidence),e=mFnum(v,"error")/100,p=mProbability(v.p,"Proporción prevista"),N=v.population.trim()?mInt(v.population,1,1000000000,"población"):null;
  if(e<=0||e>=1||p===0||p===1)throw Error("Usa un margen entre 0 y 100 % y una proporción estrictamente entre 0 y 1.");
  const z=mPositiveQuantile(mNormalCDF,(1+conf)/2),n0=z*z*p*(1-p)/(e*e),correct=n=>N?n/(1+(n-1)/N):n,n=Math.max(1,Math.ceil(correct(n0)));
  if(!Number.isSafeInteger(n))throw Error("El margen produce un tamaño fuera del rango de cálculo.");
  const es=[.5,.7,.85,1,1.2,1.5,2].map(r=>e*r).filter(x=>x<1),points=es.map(x=>[100*x,Math.max(1,Math.ceil(correct(z*z*p*(1-p)/(x*x))))]);
  return mRes(n+" respuestas",["n₀ = z²·p·(1−p)/e² = "+mShow(n0)+".",N?"Corrección para población de "+mShow(N)+" y redondeo hacia arriba.":"Cálculo para población grande con redondeo hacia arriba.","Supone muestreo aleatorio simple y estima el número de respuestas completas."],{chart:mGraph([mXY(points,"Respuestas según margen (%)"),mDot([[e*100,n]],"Margen elegido")]),tables:[{headers:["Margen (%)","Respuestas"],rows:points.map(r=>r.map(mShow))}]});
 }
};
