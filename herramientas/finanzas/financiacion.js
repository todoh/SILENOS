import {D,zero,one,decimal,amount,optional,rate,integer,sum,ratio,nonnegative,round,money,percent,display,minorDigits,field,area,csv,select,yes,dateField,advanced,currency,records,report,day,iso,shiftMonth,by,validCode} from "./motor.js";
const yearBasis=365;
function netPresent(flows,r,anchor){
   return sum(flows.map(x=>x.value.div(one.plus(r).pow(new D(x.date-anchor).div(yearBasis)))));
}
function irr(flows){
   const times=[...by(flows,x=>x.date)].sort(([a],[b])=>a-b).map(([date,x])=>({date,value:sum(x.map(y=>y.value))})).filter(x=>!x.value.isZero());
   if(!times.some(x=>x.value.lt(0))||!times.some(x=>x.value.gt(0)))return [];
   const scale=times.reduce((m,x)=>D.max(m,x.value.abs()),zero).toNumber();
   const simple=times.map(x=>[x.value.toNumber()/scale,(x.date-times[0].date)/yearBasis]);
   const calculate=l=>simple.reduce((total,[cash,time])=>total+cash*Math.exp(-l*time),0);
   const upper=Math.log(1001),lower=Math.log(0.00001),result=[];
   let left=lower,fleft=calculate(left);
   for(let i=1;i<=360;i++){
     const right=lower+(upper-lower)*i/360,fright=calculate(right);
     if(Math.sign(fleft)!==Math.sign(fright)){
       let a=left,b=right,fa=fleft;
       for(let repeat=0;repeat<52;repeat++){
         const middle=(a+b)/2,f=calculate(middle);
         if(Math.sign(f)===Math.sign(fa)){a=middle;fa=f;}else b=middle;
       }
       const candidate=Math.expm1((a+b)/2);
       if(!result.some(x=>x.minus(candidate).abs().lt("1e-8")))result.push(new D(candidate.toPrecision(14)));
     }
     left=right;fleft=fright;
   }
   return result.sort((a,b)=>a.cmp(b));
}
const irrText=values=>values.length?values.map(percent).join(" / "):"Sin raíz detectada";
const annualRate=(value,label)=>decimal(value,label,{min:"-99.99",max:1000,empty:0}).div(100);
const annuity=(balance,monthly,n)=>monthly.isZero()?balance.div(n):balance.times(monthly).div(one.minus(one.plus(monthly).pow(-n)));
function periodToPay(balance,rate,payment){
   if(payment.lte(balance.times(rate)))return null;
   if(rate.isZero())return balance.div(payment).ceil().toNumber();
   const n=one.minus(balance.times(rate).div(payment));
   return n.ln().neg().div(one.plus(rate).ln()).ceil().toNumber();
}
function loan(v){
   const code=v.currency,digits=minorDigits(code),principal=round(decimal(v.principal,"Capital",{min:"0.01"}),digits),start=day(v.start),term=integer(v.term,"Plazo",1,720);
   const grace=integer(v.grace,"Carencia",0,term-1),fee=optional(v.upfront,"Comisión inicial"),periodFee=optional(v.periodFee,"Gasto mensual"),extraFee=rate(v.extraFee,"Comisión por amortizar");
   const rate0=annualRate(v.interest,"TIN").div(12);
   if(principal.lte(0)||fee.gte(principal))throw Error("El importe neto recibido debe ser positivo.");
   const extras=new Map();
   if(v.extras.trim())for(const row of records(v.extras,["mes","importe"],code)){
     const i=integer(row.mes,"Mes de amortización",1,term);
     extras.set(i,(extras.get(i)||zero).plus(amount(row.importe,"Amortización")));
   }
   const interestChanges=new Map();
   if(v.changes.trim())for(const row of records(v.changes,["mes","tin"],code)){
     const i=integer(row.mes,"Mes de cambio de tipo",1,term);
     if(interestChanges.has(i))throw Error("Más de un tipo previsto para el mes "+i+".");
     interestChanges.set(i,annualRate(row.tin,"TIN").div(12));
   }
   function schedule(advance){
     let balance=principal,payment=zero,monthly=rate0,maturity=term,recalculate=true,interestTotal=zero,fees=round(fee,digits);
     const rows=[],cash=[{date:start,value:principal.minus(fees)}];
     for(let i=1;i<=term&&balance.gt(0);i++){
       if(interestChanges.has(i)){monthly=interestChanges.get(i);recalculate=true;}
       const interest=round(balance.times(monthly),digits);
       const remain=Math.max(1,maturity-i+1);
       if(i>grace&&recalculate){payment=round(annuity(balance,monthly,remain),digits);recalculate=false;}
       const amort=i<=grace?zero:i===maturity||i===term?balance:D.min(balance,D.max(0,payment.minus(interest)));
       let extra=zero,charge=zero;
       balance=balance.minus(amort);
       if(advance&&extras.has(i)){
         extra=D.min(balance,round(extras.get(i),digits));
         charge=round(extra.times(extraFee),digits);
         balance=balance.minus(extra);
         if(balance.gt(0)&&extra.gt(0)){
           if(v.strategy==="Reducir cuota"||i<=grace)recalculate=true;
           else{const months=periodToPay(balance,monthly,payment);if(months!==null)maturity=Math.min(maturity,i+months);}
         }
       }
       const monthlyFees=round(periodFee,digits).plus(charge);
       const paid=interest.plus(amort).plus(extra).plus(monthlyFees);
       fees=fees.plus(monthlyFees);interestTotal=interestTotal.plus(interest);
       const date=shiftMonth(start,i);
       cash.push({date,value:paid.neg()});
       rows.push({i,date,tin:monthly.times(12),amort,interest,extra,balance,monthlyFees,paid});
     }
     return {rows,paid:sum(rows.map(r=>r.paid)).plus(fee),interest:interestTotal,fees,irr:irr(cash)};
   }
   const base=schedule(false),actual=schedule(true);
   const fmt=({i,date,tin,amort,interest,extra,balance,monthlyFees,paid})=>[i,iso(date),percent(tin),display(amort,code),display(interest,code),display(extra,code),display(monthlyFees,code),display(paid,code),display(balance,code)];
   const headers=["Mes","Fecha","TIN","Amortización","Intereses","Pago anticipado","Gastos","Pago total","Capital restante"];
   return report("Amortización de préstamo",[["Intereses con estrategia",display(actual.interest,code)],["Ahorro de intereses",display(base.interest.minus(actual.interest),code)],["Ahorro total tras comisiones",display(base.paid.minus(actual.paid),code)],["Plazo resultante",actual.rows.length+" meses"],["Coste anual efectivo estimado",irrText(actual.irr)]],
     [headers,...actual.rows.map(fmt)],{sections:[{title:"Cuadro sin amortizaciones anticipadas",rows:[headers,...base.rows.map(fmt)]}],chart:{caption:"Capital pendiente",labels:base.rows.map(x=>String(x.i)),series:[{name:"Sin anticipos",values:base.rows.map(x=>x.balance.toNumber())},{name:"Con anticipos",values:base.rows.map((_,i)=>actual.rows[i]?.balance.toNumber()??0)}]},notes:["Sistema francés con interés mensual TIN/12 y carencia de principal. El anticipo se aplica después de la cuota del mes. El coste efectivo usa los flujos fechados de este escenario y una base de 365 días."]});
}
function offers(v){
   const code=v.currency;
   const source=records(v.flows,["oferta","fecha","tipo","importe"],code);
   const grouped=by(source,x=>x.oferta);
   if(!grouped.size||grouped.size>30)throw Error("Introduce entre 1 y 30 ofertas.");
   const result=[];
   for(const [name,entries] of grouped){
     if(!name||entries.length>720)throw Error("Cada oferta necesita nombre y hasta 720 flujos.");
     const flows=entries.map(r=>{
       const type=r.tipo.toLowerCase(),value=amount(r.importe,"Importe");
       if(!["desembolso","cuota","gasto","pago_final"].includes(type))throw Error("Tipo inválido: "+r.tipo+".");
       return {date:day(r.fecha),value:type==="desembolso"?value:value.neg(),type};
     }).sort((a,b)=>a.date-b.date);
     const incoming=sum(flows.filter(x=>x.type==="desembolso").map(x=>x.value)),outgoing=sum(flows.filter(x=>x.type!=="desembolso").map(x=>x.value.abs()));
     if(incoming.isZero()||outgoing.isZero())throw Error("La oferta "+name+" requiere desembolsos y pagos positivos.");
     result.push({name,flows,incoming,outgoing,net:outgoing.minus(incoming),cost:irr(flows)});
   }
   const first=result.filter(x=>x.cost.length===1).sort((a,b)=>a.cost[0].cmp(b.cost[0]))[0];
   return report("Coste de ofertas de financiación",[["Ofertas comparadas",grouped.size],["Menor coste efectivo estimado",first?.name||"Sin resultado comparable"],["Tasa estimada",first?percent(first.cost[0]):"—"]],
     [["Oferta","Desembolsos","Pagos","Coste total","Tasa efectiva anual estimada","Fechas"],...result.map(x=>[x.name,display(x.incoming,code),display(x.outgoing,code),display(x.net,code),irrText(x.cost),iso(x.flows[0].date)+" a "+iso(x.flows.at(-1).date)])],
     {sections:[{title:"Calendario de flujos",rows:[["Oferta","Fecha","Tipo","Flujo neto"],...result.flatMap(x=>x.flows.map(f=>[x.name,iso(f.date),f.type,display(f.value,code)]))]}],notes:["Tasa estimada con fechas reales y año de 365 días sobre los flujos introducidos. Una TAE contractual puede aplicar convenciones y costes adicionales. Rango de búsqueda aproximado: −99,999 % a 100 000 %."]});
}
function investment(v){
   const code=v.currency,anchor=day(v.anchor),discount=annualRate(v.discount,"Descuento");
   const input=records(v.flows,["fecha","inversion","ingresos","gastos","residual"],code);
   if(!input.length||input.length>900)throw Error("Introduce entre 1 y 900 flujos.");
   const rows=input.map(r=>{
     const when=day(r.fecha);
     if(when<anchor)throw Error("Hay un flujo anterior a la fecha base.");
     return {date:when,investment:optional(r.inversion,"Inversión"),income:optional(r.ingresos,"Ingresos"),cost:optional(r.gastos,"Gastos"),residual:optional(r.residual,"Valor residual")};
   }).sort((a,b)=>a.date-b.date);
   const step=rate(v.sensitivity,"Variación"),values=[one.minus(step),one,one.plus(step)];
   const model=(revenue,cost)=>rows.map(x=>({date:x.date,value:x.income.times(revenue).plus(x.residual).minus(x.investment).minus(x.cost.times(cost))}));
   const main=model(one,one),solutions=irr(main),van=netPresent(main,discount,anchor);
   let cumulative=zero,discounted=zero,payback=null,presentPayback=null,spent=false;
   const detail=[...by(main,x=>x.date)].map(([date,flows])=>{
     const current={date,value:sum(flows.map(x=>x.value))};
     const pv=netPresent([current],discount,anchor);
     if(cumulative.lt(0)||current.value.lt(0))spent=true;
     cumulative=cumulative.plus(current.value);discounted=discounted.plus(pv);
     if(spent&&payback===null&&cumulative.gte(0))payback=date;
     if(spent&&presentPayback===null&&discounted.gte(0))presentPayback=date;
     return [iso(current.date),display(current.value,code),display(pv,code),display(cumulative,code),display(discounted,code)];
   });
   const matrix=[["Ventas ↓ / Gastos →",...values.map(n=>percent(n.minus(1)))],...values.map(a=>[percent(a.minus(1)),...values.map(b=>display(netPresent(model(a,b),discount,anchor),code))])];
   const signChanges=main.filter(x=>!x.value.isZero()).map(x=>x.value.isNegative()).filter((value,i,all)=>i&&value!==all[i-1]).length;
   return report("Evaluación de inversión",[["VAN",display(van,code)],["TIR fechada estimada",irrText(solutions)],["Recuperación simple",payback===null?"No recuperada":iso(payback)],["Recuperación descontada",presentPayback===null?"No recuperada":iso(presentPayback)]],
     [["Fecha","Flujo neto","Valor actualizado","Acumulado","Acumulado descontado"],...detail],
     {sections:[{title:"Sensibilidad del VAN a ventas y gastos",rows:matrix}],notes:[...(solutions.length>1||signChanges>1?["Los flujos cambian de signo varias veces. La TIR puede ser múltiple o quedar fuera del intervalo de búsqueda. Usa también el VAN."]:[]),"La recuperación se sitúa en la primera fecha con acumulado no negativo tras una salida. Una salida posterior puede volver a cambiarlo."]});
}
function leasing(v){
   const code=v.currency,months=integer(v.months,"Horizonte",1,720),start=day(v.start),discount=annualRate(v.discount,"Descuento");
   const cost=records(v.options,["opcion","entrada","cuota","mantenimiento","opcion_compra","deposito","valor_residual"],code);
   if(!cost.length||cost.length>25)throw Error("Introduce entre 1 y 25 opciones.");
   const results=cost.map(x=>{
     const upfront=optional(x.entrada,"Entrada"),monthly=optional(x.cuota,"Cuota").plus(optional(x.mantenimiento,"Mantenimiento"));
     const option=optional(x.opcion_compra,"Opción de compra"),deposit=optional(x.deposito,"Depósito recuperable"),residual=optional(x.valor_residual,"Residual");
     const end=option.minus(deposit).minus(residual),begin=upfront.plus(deposit);
     const cash=[{date:start,value:begin},...Array.from({length:months},(_,i)=>({date:shiftMonth(start,i+1),value:i+1===months?monthly.plus(end):monthly}))];
     return {name:x.opcion,begin,monthly,end,total:sum(cash.map(x=>x.value)),present:netPresent(cash,discount,start),max:D.max(begin,monthly,monthly.plus(end)),cash};
   }).sort((a,b)=>a.present.cmp(b.present));
   return report("Coste de adquirir o usar un activo",[["Menor valor actual",results[0].name],["Coste actualizado",display(results[0].present,code)],["Horizonte común",months+" meses"]],
     [["Opción","Inicio","Cuota y mantenimiento","Ajuste final neto","Coste nominal","Coste presente","Salida máxima mensual"],...results.map(r=>[r.name,...[r.begin,r.monthly,r.end,r.total,r.present,r.max].map(x=>display(x,code))])],
     {sections:[{title:"Calendario por opción",rows:[["Opción","Fecha","Salida neta"],...results.flatMap(x=>x.cash.map(r=>[x.name,iso(r.date),display(r.value,code)]))]}],notes:["El depósito introducido se considera recuperable al final. Incluye valor residual solo si corresponde al usuario tras pagar la opción de compra."]});
}
function currencyQuote(v){
   const from=validCode(v.from),to=validCode(v.to),principal=decimal(v.amount,"Importe",{min:"0.01"});
   let reference,asOf=v.asOf,source="Referencia introducida manualmente";
   if(v.ecb.trim()){
     let dayRates;
     if(v.ecb.trimStart().startsWith("<")){
       const document=new DOMParser().parseFromString(v.ecb,"application/xml");
       if(document.querySelector("parsererror"))throw Error("El XML es inválido.");
       const selection=[...document.getElementsByTagNameNS("*","Cube")].filter(x=>x.hasAttribute("time")).map(c=>({date:c.getAttribute("time"),r:[...c.children].filter(e=>e.hasAttribute("currency")).map(e=>[e.getAttribute("currency"),e.getAttribute("rate")])})).sort((a,b)=>b.date.localeCompare(a.date));
       const latest=selection.find(row=>!asOf||row.date<=asOf);
       if(!latest)throw Error("No se encontró una fecha compatible en el XML.");
       asOf=latest.date;dayRates=new Map(latest.r);
     }else{
       const all=records(v.ecb,["fecha","moneda","tipo"]);
       const dates=[...new Set(all.map(x=>{day(x.fecha);return x.fecha;}))].sort().reverse();
       asOf=dates.find(d=>!asOf||d<=asOf);
       if(!asOf)throw Error("No se encontró una fecha compatible en el CSV.");
       dayRates=new Map(all.filter(r=>r.fecha===asOf).map(x=>[x.moneda.toUpperCase(),x.tipo]));
     }
     dayRates.set("EUR","1");
     if(!dayRates.has(from)||!dayRates.has(to))throw Error("La fecha seleccionada no contiene las dos monedas.");
     reference=decimal(dayRates.get(to),"Tipo EUR de destino",{min:"0.000000001"}).div(decimal(dayRates.get(from),"Tipo EUR de origen",{min:"0.000000001"}));
     source="Archivo de cotizaciones aportado";
   }else reference=from===to?one:decimal(v.reference,"Tipo de referencia",{min:"0.000000001"});
   if(asOf)day(asOf,"Fecha de referencia");
   const offered=v.offered.trim()?decimal(v.offered,"Tipo ofrecido",{min:"0.000000001"}):reference;
   const fee=rate(v.fee,"Comisión porcentual"),fixed=optional(v.fixed,"Comisión en origen"),targetFee=optional(v.targetFee,"Comisión en destino"),shock=rate(v.shock,"Movimiento del cambio");
   if(fixed.gte(principal))throw Error("La comisión fija de origen no puede consumir todo el principal.");
   const theoretical=principal.times(reference);
   const netAt=type=>principal.minus(fixed).times(one.minus(fee)).times(type).minus(targetFee);
   const estimate=netAt(offered),spread=reference.minus(offered).div(reference);
   const scenarios=[["Referencia",reference,theoretical],["Oferta",offered,estimate],["Oferta con cambio a la baja",offered.times(one.minus(shock)),netAt(offered.times(one.minus(shock)))],["Oferta con cambio al alza",offered.times(one.plus(shock)),netAt(offered.times(one.plus(shock)))]];
   return report("Conversión con comisiones",[["Neto recibido",display(estimate,to)],["Pérdida frente a referencia",display(theoretical.minus(estimate),to)],["Diferencial de tipo",percent(spread)],["Fecha de referencia",asOf||"Sin fecha indicada"]],
     [["Escenario","Unidades destino por unidad origen","Neto estimado","Coste frente a referencia"],...scenarios.map(([name,rate,value])=>[name,money(rate,8),display(value,to),display(theoretical.minus(value),to)])],
     {notes:[source+". La referencia es informativa. Si el tipo ofrecido ya incluye el diferencial, introduce solo los cargos adicionales en las comisiones."]});
}
export const financing={
 "simulador-prestamo":{fields:{currency,principal:field("Capital","140000"),start:dateField("Fecha del desembolso","2026-12-03"),term:field("Plazo inicial (meses)","240"),interest:field("TIN inicial anual (%)","3,2"),grace:advanced(field("Meses de carencia de principal","0")),upfront:advanced(field("Comisión y gastos iniciales","240")),periodFee:advanced(field("Gastos de cada mensualidad","0")),changes:advanced(csv("Revisiones de tipo previstas","mes;tin\n37;4,1","mes, tin anual %")),extras:csv("Amortizaciones anticipadas","mes;importe\n18;5000\n42;7500","mes, importe"),strategy:select("Después de amortizar",["Reducir cuota","Reducir plazo"],"Reducir plazo"),extraFee:advanced(field("Comisión de amortización (%)","0,25"))},action:"Simular cuotas y anticipos",run:loan},
 "comparar-financiacion":{fields:{currency,flows:csv("Flujos fechados de cada oferta","oferta;fecha;tipo;importe\nOferta A;2026-12-03;desembolso;12000\nOferta A;2026-12-03;gasto;180\nOferta A;2027-06-03;cuota;4200\nOferta A;2027-12-03;cuota;4300\nOferta A;2028-06-03;pago_final;4400\nOferta B;2026-12-03;desembolso;12000\nOferta B;2027-02-03;gasto;90\nOferta B;2027-10-03;cuota;6500\nOferta B;2028-05-03;pago_final;6600","oferta, fecha, tipo (desembolso/cuota/gasto/pago_final), importe positivo")},action:"Comparar coste efectivo",run:offers},
 "van-tir-recuperacion":{fields:{currency,anchor:dateField("Fecha base para actualizar","2026-12-03"),discount:field("Tasa de descuento anual (%)","8,5"),sensitivity:field("Variación para la matriz (%)","15"),flows:csv("Flujos de la inversión","fecha;inversion;ingresos;gastos;residual\n2026-12-03;24000;0;0;0\n2027-12-03;0;18000;8500;0\n2028-12-03;3500;20000;9000;0\n2029-12-03;0;21500;9100;0\n2030-12-03;0;19100;9000;4000","fecha, inversion, ingresos, gastos, residual")},action:"Evaluar inversión y sensibilidad",run:investment},
 "compra-alquiler-leasing":{fields:{currency,start:dateField("Inicio de la comparación","2026-12-03"),months:field("Meses de uso","36"),discount:field("Tasa anual para actualizar (%)","7"),options:csv("Condiciones de cada opción","opcion;entrada;cuota;mantenimiento;opcion_compra;deposito;valor_residual\nCompra;14000;0;55;0;0;5100\nAlquiler;0;350;0;0;600;0\nLeasing;1700;285;30;1800;0;4900","opcion, entrada, cuota mensual, mantenimiento mensual, opcion_compra, deposito, valor_residual")},action:"Comparar las formas de adquisición",run:leasing},
 "divisas-comisiones":{fields:{from:field("Moneda de origen","EUR"),to:field("Moneda de destino","USD"),amount:field("Importe origen","5600"),asOf:dateField("Fecha de referencia o límite de búsqueda","2026-12-03"),reference:field("Tipo de referencia manual","1,08"),offered:field("Tipo ofrecido","1,061"),fee:field("Comisión variable (%)","0,5"),fixed:field("Cargo fijo en moneda de origen","9"),targetFee:advanced(field("Cargo fijo en moneda de destino","0")),shock:advanced(field("Sensibilidad al cambio (%)","4")),ecb:advanced(area("CSV o XML de cotizaciones contra EUR (opcional)","",{file:true,help:"CSV: fecha, moneda, tipo (unidades por EUR). También admite el XML de referencia del BCE."}))},action:"Calcular neto y diferencial",run:currencyQuote}
};

