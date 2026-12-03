import {D,zero,one,decimal,amount,optional,rate,integer,sum,ratio,nonnegative,round,money,percent,display,minorDigits,field,csv,select,yes,dateField,advanced,currency,records,report,day,iso,monthKey,period,shiftMonth,by} from "./motor.js";
const weeksCash=13;
function cashForecast(v){
   const code=v.currency,start=day(v.start),ending=start+weeksCash*7;
   const initial=decimal(v.opening,"Saldo inicial"),buffer=optional(v.buffer,"Colchón");
   const late=integer(v.delay,"Retraso de cobros",0,180),expenseShock=rate(v.increase,"Aumento de pagos");
   const feed=records(v.flows,["fecha","concepto","tipo","importe","frecuencia"],code);
   const scenarios=[{name:"Base",delay:0,shock:zero},{name:"Tensión",delay:late,shock:expenseShock}];
   function upcoming(rows,scenario){
     const result=Array.from({length:weeksCash},()=>({entradas:zero,salidas:zero}));
     for(const row of rows){
       const entry=day(row.fecha),amount_=amount(row.importe,"Importe"),income=row.tipo.toLowerCase()==="cobro";
       if(!income&&row.tipo.toLowerCase()!=="pago")throw Error("Tipo inválido, usa cobro o pago.");
       const types=["unica","semanal","mensual"];
       const mode=row.frecuencia.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
       if(!types.includes(mode))throw Error("Frecuencia inválida en "+row.concepto+".");
       const offset=income?scenario.delay:0;
       const qty=income?amount_:amount_.times(one.plus(scenario.shock));
       const expiry=row.hasta?day(row.hasta):Infinity;
       if(expiry<entry)throw Error("La fecha hasta precede al comienzo de "+row.concepto+".");
       function add(original){
         const when=original+offset;
         if(original>expiry||when<start||when>=ending)return;
         const bucket=result[Math.floor((when-start)/7)];
         const field=income?"entradas":"salidas";bucket[field]=bucket[field].plus(qty);
       }
       if(mode==="unica"){add(entry);continue;}
       if(mode==="semanal"){
         const from=Math.max(0,Math.ceil((start-entry-offset)/7));
         for(let i=from;entry+i*7+offset<ending&&entry+i*7<=expiry;i++)add(entry+i*7);
       }else{
         const a=new Date((start-offset)*86400000),b=new Date(entry*86400000);
         const begin=Math.max(0,(a.getUTCFullYear()-b.getUTCFullYear())*12+a.getUTCMonth()-b.getUTCMonth()-1);
         for(let i=begin;i<=begin+6;i++){
           const planned=shiftMonth(entry,i);if(planned+offset>=ending||planned>expiry)break;add(planned);
         }
       }
     }
     let balance=initial,min=initial,minWeek=0;
     const points=result.map((item,i)=>{
       balance=balance.plus(item.entradas).minus(item.salidas);
       if(balance.lt(min)){min=balance;minWeek=i+1;}
       return {...item,balance,week:i+1};
     });
     return {...scenario,points,balance,min,minWeek,gap:nonnegative(buffer.minus(min))};
   }
   const [base,stress]=scenarios.map(x=>upcoming(feed,x));
   return report("Tesorería a 13 semanas",[["Saldo mínimo base",display(base.min,code)],["Saldo mínimo con tensión",display(stress.min,code)],["Semana de mínimo con tensión",stress.minWeek||"Inicio"],["Falta para mantener el colchón",display(stress.gap,code)]],
     [["Semana","Desde","Cobros base","Pagos base","Saldo base","Cobros tensión","Pagos tensión","Saldo tensión"],...base.points.map((r,i)=>{
       const alt=stress.points[i];
       return [r.week,iso(start+i*7),display(r.entradas,code),display(r.salidas,code),display(r.balance,code),display(alt.entradas,code),display(alt.salidas,code),display(alt.balance,code)];
     })],{chart:{caption:"Saldo al cierre por semana",labels:base.points.map(x=>String(x.week)),series:[{name:"Base",values:base.points.map(x=>x.balance.toNumber())},{name:"Tensión",values:stress.points.map(x=>x.balance.toNumber())}]},notes:["El retraso desplaza cobros dentro o fuera del horizonte. El saldo inicial se introduce ya conciliado a la fecha de arranque."]});
}
function budgetComparison(v){
   const code=v.currency,start=period(v.from),end=period(v.to);
   if(start>end)throw Error("El período final no puede preceder al inicial.");
   const required=["periodo","centro","categoria","importe"];
   const data=[["plan",v.plan],["real",v.actual],["committed",v.committed]];
   const shared=new Map();
   for(const [type,raw] of data){
     if(!raw.trim())continue;
     for(const r of records(raw,required,code)){
       if(period(r.periodo)<start||r.periodo>end)continue;
       if(!r.centro||!r.categoria)throw Error("Centro o categoría ausente en fila "+r.line+".");
       const key=JSON.stringify([r.periodo,r.centro,r.categoria]);
       if(!shared.has(key))shared.set(key,{name:[r.periodo,r.centro,r.categoria],plan:[],real:[],committed:[]});
       shared.get(key)[type].push({amount:decimal(r.importe,"Importe"),count:r.unidades?optional(r.unidades,"Unidades"):null,price:r.precio?optional(r.precio,"Precio"):null});
     }
   }
   const rows=[...shared.values()].sort((a,b)=>a.name.join().localeCompare(b.name.join())).map(x=>{
     const totals=Object.fromEntries(["plan","real","committed"].map(k=>[k,sum(x[k].map(r=>r.amount))]));
     let volume=null,price=null,residue=null;
     if(x.plan.length&&x.real.length&&[...x.plan,...x.real].every(r=>r.count!==null&&r.price!==null)){
       const q0=sum(x.plan.map(r=>r.count)),q1=sum(x.real.map(r=>r.count));
       const planValue=sum(x.plan.map(r=>r.count.times(r.price))),actualValue=sum(x.real.map(r=>r.count.times(r.price)));
       if(q0.gt(0)&&q1.gt(0)){
         const p0=planValue.div(q0),p1=actualValue.div(q1);
         volume=q1.minus(q0).times(p0);price=p1.minus(p0).times(q1);residue=totals.real.minus(totals.plan).minus(volume).minus(price);
       }
     }
     return {...x,...totals,volume,price,residue};
   });
   const total=key=>sum(rows.map(r=>r[key]));
   return report("Control de presupuesto",[["Presupuesto",display(total("plan"),code)],["Gasto real",display(total("real"),code)],["Compromisos pendientes",display(total("committed"),code)],["Desviación proyectada",display(total("real").plus(total("committed")).minus(total("plan")),code)]],
     [["Período","Centro","Categoría","Presupuesto","Real","Desviación","Efecto volumen","Efecto precio","Otros ajustes","Comprometido","Proyección"],...rows.map(x=>[...x.name,display(x.plan,code),display(x.real,code),display(x.real.minus(x.plan),code),display(x.volume,code),display(x.price,code),display(x.residue,code),display(x.committed,code),display(x.real.plus(x.committed),code)])],{notes:["La proyección suma gasto real y compromisos pendientes. Para descomponer por precio y volumen se necesitan unidades y precios tanto en presupuesto como en gasto real."]});
}
function cashCycle(v){
   const code=v.currency,days=integer(v.days,"Días",1,366),sales=amount(v.sales,"Ventas a crédito"),cost=amount(v.cost,"Coste de ventas"),purchase=amount(v.purchase,"Compras a crédito");
   const averages=(a,b,name)=>optional(a,name).plus(optional(b,name)).div(2);
   const rec=averages(v.rec0,v.rec1,"Clientes"),inv=averages(v.inv0,v.inv1,"Inventario"),pay=averages(v.pay0,v.pay1,"Proveedores");
   const dso=ratio(rec.times(days),sales),dio=ratio(inv.times(days),cost),dpo=ratio(pay.times(days),purchase);
   const cycle=dso&&dio&&dpo?dso.plus(dio).minus(dpo):null;
   const recDays=amount(v.reduceReceivables,"Reducción en cobro"),invDays=amount(v.reduceStock,"Reducción en inventario"),payDays=amount(v.extendSupplier,"Ampliación de pago");
   const releaseReceivable=dso?D.min(dso,recDays).times(sales).div(days):null;
   const releaseInv=dio?D.min(dio,invDays).times(cost).div(days):null;
   const releasePay=dpo?payDays.times(purchase).div(days):null;
   const release=[releaseReceivable,releaseInv,releasePay];
   const working=optional(v.assets,"Activo corriente").minus(optional(v.liabilities,"Pasivo corriente"));
   return report("Fondo de maniobra y caja",[["Fondo de maniobra",display(working,code)],["Ciclo de conversión",cycle===null?"Incompleto":money(cycle,1)+" días"],["Caja potencial liberada",release.every(x=>x!==null)?display(sum(release),code):"Incompleto"],["Capital operativo medio",display(rec.plus(inv).minus(pay),code)]],
     [["Palanca","Días actuales","Días objetivo","Caja liberada"],["Cobro de clientes",money(dso,1),money(dso?nonnegative(dso.minus(recDays)):null,1),display(releaseReceivable,code)],["Inventario",money(dio,1),money(dio?nonnegative(dio.minus(invDays)):null,1),display(releaseInv,code)],["Pago a proveedores",money(dpo,1),money(dpo?dpo.plus(payDays):null,1),display(releasePay,code)]],{notes:["Días de proveedores usa compras a crédito. Los indicadores quedan sin calcular cuando falta un denominador positivo. El escenario asume el mismo volumen de actividad."]});
}
function subscriptions(v){
   const code=v.currency,from=period(v.from),to=period(v.to);
   const ordinal=m=>+m.slice(0,4)*12+ +m.slice(5);
   if(ordinal(to)<ordinal(from)||ordinal(to)-ordinal(from)>59)throw Error("El intervalo debe contener entre 1 y 60 meses.");
   const months=Array.from({length:ordinal(to)-ordinal(from)+1},(_,i)=>iso(shiftMonth(day(from+"-01"),i)).slice(0,7));
   const changes=records(v.stream,["fecha","cliente","suscripcion","evento","importe","meses","descuento"],code).map((r,i)=>{
     day(r.fecha);
     if(!r.cliente||!r.suscripcion)throw Error("Falta cliente o suscripción.");
     const type=r.evento.toLowerCase();
     if(!["alta","cambio","baja"].includes(type))throw Error("Usa alta, cambio o baja.");
     const value=type==="baja"?zero:amount(r.importe,"Importe").times(one.minus(rate(r.descuento,"Descuento"))).div(integer(r.meses,"Meses de facturación",1,60));
     return {...r,type,value,i};
   }).sort((a,b)=>a.fecha.localeCompare(b.fecha)||a.i-b.i).filter(x=>monthKey(x.fecha)<=to);
   const subscriptions=new Map(),customers=new Map(),first=new Map(),activeByMonth=[];
   function apply(event){
     const key=JSON.stringify([event.cliente,event.suscripcion]),before=subscriptions.get(key)||zero;
     if(event.type==="alta"&&before.gt(0))throw Error("Alta duplicada de la suscripción "+event.suscripcion+".");
     if(event.type!=="alta"&&!subscriptions.has(key))throw Error("Falta el estado de origen de la suscripción "+event.suscripcion+".");
     subscriptions.set(key,event.value);
     customers.set(event.cliente,(customers.get(event.cliente)||zero).plus(event.value).minus(before));
     if(!first.has(event.cliente)&&event.value.gt(0))first.set(event.cliente,monthKey(event.fecha));
   }
   let i=0;
   while(changes[i]&&monthKey(changes[i].fecha)<from){apply(changes[i++]);}
   const metricsMonths=[];
   for(const m of months){
     const opening=sum([...customers.values()]),before=new Map();
     while(changes[i]&&monthKey(changes[i].fecha)===m){
       const event=changes[i++];
       if(!before.has(event.cliente))before.set(event.cliente,customers.get(event.cliente)||zero);
       apply(event);
     }
     let acquired=zero,reactivated=zero,expansion=zero,reduction=zero,churn=zero;
     for(const [client,prev] of before){
       const next=customers.get(client)||zero,delta=next.minus(prev);
       if(delta.isZero())continue;
       if(prev.isZero()&&next.gt(0)){if(first.get(client)===m)acquired=acquired.plus(next);else reactivated=reactivated.plus(next);}
       else if(next.isZero())churn=churn.plus(prev);
       else if(delta.gt(0))expansion=expansion.plus(delta);
       else reduction=reduction.minus(delta);
     }
     const closing=sum([...customers.values()]);
     metricsMonths.push({m,opening,acquired,reactivated,expansion,reduction,churn,closing,nrr:ratio(opening.plus(expansion).minus(reduction).minus(churn),opening)});
     const perCohort=new Map();
     for(const [client,value] of customers)if(value.gt(0)){const c=first.get(client);perCohort.set(c,(perCohort.get(c)||0)+1);}
     activeByMonth.push(perCohort);
   }
   const size=new Map();
   for(const cohort of first.values())size.set(cohort,(size.get(cohort)||0)+1);
   const cohortTable=[["Cohorte","Clientes iniciales",...months],...[...size.keys()].sort().map(key=>[key,size.get(key),...months.map((m,i)=>m<key?"—":percent(new D(activeByMonth[i].get(key)||0).div(size.get(key))))])];
   const latest=metricsMonths.at(-1);
   return report("Ingresos recurrentes",[["MRR final",display(latest.closing,code)],["ARR al ritmo actual",display(latest.closing.times(12),code)],["Retención neta del último mes",percent(latest.nrr)],["Clientes activos finales",[...customers.values()].filter(x=>x.gt(0)).length]],
     [["Mes","MRR inicial","Altas","Reactivación","Expansión","Contracción","Bajas","MRR final","Retención neta"],...metricsMonths.map(x=>[x.m,...[x.opening,x.acquired,x.reactivated,x.expansion,x.reduction,x.churn,x.closing].map(v=>display(v,code)),percent(x.nrr)])],
     {sections:[{title:"Retención de clientes por cohorte",rows:cohortTable}],chart:{caption:"MRR al cierre",labels:months,series:[{name:"MRR",values:metricsMonths.map(x=>x.closing.toNumber())}]},notes:["El MRR se normaliza al mes y mide el importe contratado al cierre. Las altas anteriores al inicio permiten reconstruir el saldo de apertura."]});
}
function advanceInvoice(v){
   const code=v.currency,value=decimal(v.amount,"Nominal",{min:"0.01"}),now=day(v.today),due=day(v.due),early=day(v.early),factor=day(v.factoring);
   if(!(now<=early&&early<=due&&now<=factor&&factor<=due))throw Error("Los anticipos deben situarse entre la fecha de cálculo y el vencimiento.");
   const discount=rate(v.discount,"Descuento"),advanceRate=rate(v.advance,"Porcentaje anticipado"),upfront=optional(v.fixed,"Gasto fijo").plus(value.times(rate(v.fee,"Comisión factoring")));
   const upfrontPayment=value.times(advanceRate).minus(upfront),reserve=value.times(one.minus(advanceRate));
   const offered=value.times(one.minus(discount));
   const savings=optional(v.timeValue,"Tasa de descuento anual").div(100);
   const present=(amount,when)=>amount.div(one.plus(savings).pow(new D(when-now).div(365)));
   const annual=(repaid,received,days)=>days>0&&received.gt(0)&&repaid.gt(0)?repaid.div(received).pow(new D(365).div(days)).minus(1):null;
   const options=[["Cobro al vencimiento",due,value,zero,value,zero,present(value,due)],["Pronto pago",early,offered,zero,offered,annual(value,offered,due-early),present(offered,early)],["Factoring",factor,upfrontPayment,reserve,upfrontPayment.plus(reserve),annual(value.minus(reserve),upfrontPayment,due-factor),present(upfrontPayment,factor).plus(present(reserve,due))]];
   return report("Alternativas de cobro",[["Nominal de la factura",display(value,code)],["Anticipo inicial de factoring",display(upfrontPayment,code)],["Coste directo de factoring",display(upfront,code)],["Coste de pronto pago",display(value.minus(offered),code)]],
     [["Opción","Primera fecha","Primer ingreso","Reserva al vencimiento","Total recibido","Coste anualizado estimado","Valor actualizado"],...options.map(([name,time,first,reserve,total,rate,pv])=>[name,iso(time),display(first,code),display(reserve,code),display(total,code),percent(rate),display(pv,code)])],{notes:["El coste anualiza la diferencia entre el importe adelantado neto y el cobro que lo sustituye. Se supone que la reserva se libera al vencimiento."]});
}
export const treasury={
 "tesoreria-13-semanas":{fields:{currency,start:dateField("Fecha inicial","2026-12-07"),opening:field("Saldo disponible inicial","9800"),buffer:field("Colchón mínimo deseado","5000"),flows:csv("Calendario de cobros y pagos","fecha;concepto;tipo;importe;frecuencia;hasta\n2026-12-11;Factura A;cobro;6700;unica;\n2026-12-09;Proveedor;pago;5100;unica;\n2026-12-15;Nómina;pago;4300;mensual;\n2026-12-18;Mantenimiento;pago;160;semanal;2027-03-01\n2026-12-27;Suscripciones;cobro;4700;mensual;","fecha, concepto, tipo (cobro/pago), importe, frecuencia (unica/semanal/mensual), hasta (opcional)"),delay:field("Retraso de cobros en tensión (días)","14"),increase:advanced(field("Aumento de pagos en tensión (%)","8"))},action:"Proyectar 13 semanas",run:cashForecast},
 "presupuesto-vs-real":{fields:{currency,from:field("Desde (AAAA-MM)","2026-10"),to:field("Hasta (AAAA-MM)","2026-12"),plan:csv("Presupuesto aprobado","periodo;centro;categoria;importe;unidades;precio\n2026-11;Tienda;Embalaje;500;1000;0,50\n2026-12;Operaciones;Alquiler;900;;","periodo, centro, categoria, importe, unidades y precio (opcionales)"),actual:csv("Gasto real","periodo;centro;categoria;importe;unidades;precio\n2026-11;Tienda;Embalaje;624;1040;0,60\n2026-12;Operaciones;Alquiler;450;;","periodo, centro, categoria, importe, unidades y precio (opcionales)"),committed:csv("Compromisos pendientes","periodo;centro;categoria;importe\n2026-12;Operaciones;Alquiler;500","periodo, centro, categoria, importe")},action:"Comparar presupuesto y gasto",run:budgetComparison},
 "ciclo-caja":{fields:{currency,days:field("Días del período","365"),sales:field("Ventas a crédito del período","250000"),cost:field("Coste de ventas del período","117000"),purchase:field("Compras a crédito del período","120000"),rec0:field("Clientes inicial","28000"),rec1:field("Clientes final","32000"),inv0:field("Inventario inicial","16000"),inv1:field("Inventario final","17000"),pay0:field("Proveedores inicial","9000"),pay1:field("Proveedores final","11000"),assets:advanced(field("Activo corriente","67000")),liabilities:advanced(field("Pasivo corriente","30500")),reduceReceivables:field("Reducir cobro (días)","7"),reduceStock:field("Reducir inventario (días)","5"),extendSupplier:field("Ampliar plazo de pago (días)","4")},action:"Calcular ciclo y simular mejoras",run:cashCycle},
 "analizar-mrr-arr":{fields:{currency,from:field("Primer mes","2026-08"),to:field("Último mes","2026-12"),stream:csv("Eventos de suscripción","fecha;cliente;suscripcion;evento;importe;meses;descuento\n2026-07-12;A;PRO;alta;1200;12;10\n2026-08-03;B;BASE;alta;45;1;0\n2026-09-10;A;PRO;cambio;1440;12;10\n2026-10-01;C;BASE;alta;55;1;0\n2026-11-18;B;BASE;baja;0;1;0\n2026-12-03;B;BASE;alta;60;1;0","fecha, cliente, suscripcion, evento (alta/cambio/baja), importe, meses, descuento %")},action:"Reconstruir MRR y cohortes",run:subscriptions},
 "pronto-pago-factoring":{fields:{currency,amount:field("Nominal de la factura","8500"),today:dateField("Fecha de cálculo","2026-12-03"),due:dateField("Fecha de vencimiento","2027-02-02"),early:dateField("Fecha del pronto pago","2026-12-12"),discount:field("Descuento por pronto pago (%)","2"),factoring:dateField("Fecha de anticipo de factoring","2026-12-08"),advance:field("Porcentaje anticipado (%)","85"),fee:field("Comisión de factoring (%)","2,1"),fixed:advanced(field("Otros gastos de factoring","35")),timeValue:advanced(field("Tasa anual para comparar valor actual (%)","6"))},action:"Comparar liquidez y coste",run:advanceInvoice}
};

