import Decimal from "decimal.js";

export const D=Decimal.clone({precision:36,rounding:Decimal.ROUND_HALF_UP,toExpNeg:-24,toExpPos:40});
export const zero=new D(0);
export const one=new D(1);
export function decimal(value,label="Importe",{empty,min,max}={}){
  const raw=String(value??"").trim();
  if(!raw&&empty!==undefined)return new D(empty);
  if(!/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(raw)||raw.length>45)throw Error(label+": usa un número sin separador de miles.");
  const n=new D(raw.replace(",","."));
  if(!n.isFinite()||n.abs().gte("1e24"))throw Error(label+": número fuera de rango.");
  if(min!==undefined&&n.lt(min)||max!==undefined&&n.gt(max))throw Error(label+": valor fuera del intervalo "+(min??"sin mínimo")+" a "+(max??"sin máximo")+".");
  return n;
}
export function integer(value,name,min,max){
  const n=decimal(value,name,{min,max});
  if(!n.isInteger())throw Error(name+": introduce un entero.");
  return n.toNumber();
}
export const amount=(value,label)=>decimal(value,label,{min:0});
export const optional=(value,label)=>decimal(value,label,{empty:0,min:0});
export const rate=(value,label)=>decimal(value,label,{min:0,max:100,empty:0}).div(100);
export const ratio=(numerator,denominator)=>denominator.isZero()?null:numerator.div(denominator);
export const sum=values=>values.reduce((a,b)=>a.plus(b),zero);
export const money=(n,digits=2)=>n===null?"—":new D(n).toFixed(digits);
export const percent=n=>n===null?"—":money(n.times(100))+" %";
export const nonnegative=n=>D.max(0,n);
export const round=(n,digits=2)=>n.toDecimalPlaces(digits);
export const unitCount=n=>new D(n).ceil().toString();
export function alloc(total,weights,digits=2){
  if(total.isZero())return weights.map(()=>zero);
  const overall=sum(weights);
  if(overall.lte(0)||weights.some(x=>x.lt(0)))throw Error("La base de reparto debe tener ponderaciones no negativas y suma positiva.");
  const factor=new D(10).pow(digits),units=round(total,digits).abs().times(factor);
  const records=weights.map((w,index)=>{const amount=units.times(w).div(overall),whole=amount.floor();return {index,whole,rem:amount.minus(whole)};});
  let remainder=units.minus(sum(records.map(r=>r.whole))).toNumber();
  if(remainder<0||remainder>records.length)throw Error("No se pudo redondear el reparto.");
  records.sort((a,b)=>b.rem.cmp(a.rem)||a.index-b.index);
  for(const record of records)if(remainder-->0)record.whole=record.whole.plus(1);
  return records.sort((a,b)=>a.index-b.index).map(x=>x.whole.div(factor).times(total.isNegative()?-1:1));
}
export const field=(label,sample="",options={})=>({label,sample,...options});
export const area=(label,sample="",options={})=>field(label,sample,{type:"area",...options});
export const select=(label,choices,sample=choices[0],options={})=>field(label,sample,{type:"select",choices,...options});
export const csv=(label,sample,columns)=>area(label,sample,{file:true,help:"Columnas: "+columns});
export const yes=(label,sample="No")=>select(label,["No","Sí"],sample);
export const dateField=(label,value)=>field(label,value,{type:"date"});
export const advanced=(definition)=>({...definition,advanced:true});
export const currency=select("Moneda de trabajo",["EUR","USD","GBP","MXN","COP","ARS","CLP","PEN","CHF","JPY"]);
export function display(n,code="EUR"){
  if(n===null)return "—";
  const decimals=["JPY","CLP"].includes(code)?0:2;
  return money(n,decimals)+" "+code;
}
export const minorDigits=code=>["JPY","CLP"].includes(code)?0:2;
const escCell=value=>{
  const isAmount=typeof value==="number"||Decimal.isDecimal(value)||/^-?\d+(?:\.\d+)?$/.test(String(value??""));
  let s=String(value??"");
  if(!isAmount&&/^[\s]*[=+\-@]/.test(s))s="'"+s;
  return '"'+s.replace(/"/g,'""')+'"';
};
export function csvExport(rows){return "\uFEFF"+rows.map(row=>row.map(escCell).join(";")).join("\r\n")+"\r\n";}
export function report(title,metrics,table=[],options={}){
  return {title,metrics,table,...options};
}
function normalized(s){return String(s??"").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/\s+/g,"_");}
function parseRows(source,separator){
  const rows=[];let row=[],value="",quoted=false,closed=false;
  for(let i=0;i<source.length;i++){
    const c=source[i];
    if(quoted){
      if(c==='"'&&source[i+1]==='"'){value+='"';i++;}
      else if(c==='"'){closed=true;quoted=false;}
      else value+=c;
      continue;
    }
    if(c===separator){row.push(value);value="";closed=false;continue;}
    if(c==="\r"||c==="\n"){
      row.push(value);if(row.some(x=>x.trim()))rows.push(row);
      row=[];value="";closed=false;
      if(c==="\r"&&source[i+1]==="\n")i++;
      if(rows.length>15001)throw Error("El límite es de 15 000 filas por tabla.");
      continue;
    }
    if(closed){if(c===" ")continue;throw Error("Hay texto fuera de las comillas en una celda CSV.");}
    if(c==='"'){if(value.trim())throw Error("Comillas inesperadas en el CSV.");value="";quoted=true;}
    else value+=c;
  }
  if(quoted)throw Error("Faltan comillas de cierre en el CSV.");
  row.push(value);if(row.some(x=>x.trim()))rows.push(row);
  return rows;
}
export function records(source,required,code=null){
  const clean=source.replace(/^\uFEFF/,"").replace(/^(?:[ \t]*\r?\n)+/,"");
  if(!clean.trim())throw Error("Introduce una tabla CSV con cabecera: "+required.join(", ")+".");
  const row=clean.split(/\r?\n/,1)[0];
  const delimiter=row.includes(";")?";":row.includes("\t")?"\t":",";
  const [header,...body]=parseRows(clean,delimiter);
  const keys=header.map(normalized);
  if(new Set(keys).size!==keys.length||keys.some(x=>!x))throw Error("La cabecera tiene columnas vacías o repetidas.");
  const absent=required.filter(name=>!keys.includes(name));
  if(absent.length)throw Error("Faltan columnas: "+absent.join(", ")+".");
  return body.map((values,i)=>{
    if(values.length!==keys.length)throw Error("Fila "+(i+2)+": tiene "+values.length+" celdas, se esperaban "+keys.length+".");
    const result=Object.fromEntries(keys.map((key,j)=>[key,values[j].trim()]));
    if(code&&result.moneda&&result.moneda.toUpperCase()!==code)throw Error("Fila "+(i+2)+": la moneda no coincide con "+code+".");
    return {...result,line:i+2};
  });
}
export function recordMap(rows,field){
  const result=new Map();
  for(const row of rows){
    if(!row[field])throw Error("Falta "+field+" en la fila "+row.line+".");
    if(result.has(row[field]))throw Error("Identificador duplicado: "+row[field]+".");
    result.set(row[field],row);
  }
  return result;
}
const DAY=86400000;
export function day(value,label="Fecha"){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))throw Error(label+": escribe una fecha AAAA-MM-DD.");
  const date=new Date(value+"T00:00:00Z");
  if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value)throw Error(label+": fecha inexistente.");
  return Math.round(date.getTime()/DAY);
}
export const iso=days=>new Date(days*DAY).toISOString().slice(0,10);
export function monthKey(value){return iso(day(value)).slice(0,7);}
export function period(value){if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(value))throw Error("Período no válido: "+value+". Usa AAAA-MM.");return value;}
export function shiftMonth(start,i){
  const date=new Date(start*DAY);
  const j=date.getUTCDate();
  date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()+i+1,0);
  date.setUTCDate(Math.min(j,date.getUTCDate()));
  return Math.round(date.getTime()/DAY);
}
export function csvExample(rows){return rows.map(row=>row.join(";")).join("\n");}
export const by=(items,key)=>{
  const groups=new Map();
  for(const value of items){const k=key(value);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(value);}
  return groups;
};
export function weightedRate(values,valueOf,weightOf){
  return ratio(sum(values.map(x=>valueOf(x).times(weightOf(x)))),sum(values.map(weightOf)));
}
export function validCode(code){
  const input=code.trim().toUpperCase();
  if(!/^[A-Z]{3}$/.test(input))throw Error("Escribe un código de moneda de tres letras.");
  return input;
}

