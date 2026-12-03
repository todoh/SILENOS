import {D,zero,one,decimal,amount,optional,rate,integer,sum,ratio,nonnegative,round,money,percent,display,minorDigits,alloc,field,csv,select,yes,advanced,currency,records,recordMap,report,day,period,monthKey,by} from "./motor.js";
export const commerce={
 "comisiones-marketplaces":{fields:{currency,tariffs:csv("Tarifas por canal y tramo","canal;desde;porcentaje;fija;minimo;cambio;reembolso\nDirecto;0;2,1;0,35;0;0;0,30\nMercado;0;9;0;0,70;0;0,20\nMercado;80;4;0;0,70;0;0,20\nInternacional;0;3,6;0,25;0;1,4;0,40","canal, desde, porcentaje, fija, minimo, cambio %, reembolso"),order:field("Importe del pedido","55"),refund:field("Probabilidad de reembolso (%)","7"),max:advanced(field("Límite para la comparación por importe","600"))},action:"Comparar canales y puntos de cambio",run(v){
   const code=v.currency,order=amount(v.order,"Importe"),limit=decimal(v.max,"Límite",{min:"0.01"}),probability=rate(v.refund,"Reembolsos");
   const minimum=new D(10).pow(-minorDigits(code));
   const tariffs=records(v.tariffs,["canal","desde","porcentaje","fija","minimo","cambio","reembolso"],code).map(x=>({name:x.canal,start:amount(x.desde,"Umbral"),fee:rate(x.porcentaje,"Comisión"),fixed:optional(x.fija,"Coste fijo"),min:optional(x.minimo,"Mínimo"),fx:rate(x.cambio,"Cambio"),refund:optional(x.reembolso,"Reembolso")}));
   const channels=by(tariffs,x=>x.name);
   if(!channels.size||channels.size>40||tariffs.length>160)throw Error("Introduce entre 1 y 40 canales y hasta 160 tramos.");
   for(const [name,rows] of channels){
     rows.sort((a,b)=>a.start.cmp(b.start));
     if(!name||!rows[0].start.isZero()||rows.some((r,i)=>i>0&&r.start.eq(rows[i-1].start)))throw Error("Cada canal debe tener un tramo desde 0 y umbrales distintos.");
   }
   const at=(rows,price)=>rows.findLast(t=>t.start.lte(price));
   const fee=(t,price)=>D.max(t.min,price.times(t.fee).plus(t.fixed)).plus(price.times(t.fx)).plus(probability.times(t.refund));
   const net=(t,price)=>price.times(one.minus(probability)).minus(fee(t,price));
   const breaks=[zero,limit];
   for(const [name,rows] of channels)for(const t of rows){
     if(t.start.gt(0)&&t.start.lt(limit))breaks.push(t.start);
     if(!t.fee.isZero()){
       const switchAt=t.min.minus(t.fixed).div(t.fee);
       if(switchAt.gt(t.start)&&switchAt.lt(limit))breaks.push(switchAt);
     }
   }
   const unique=items=>[...new Map(items.map(x=>[x.toString(),x])).values()].sort((a,b)=>a.cmp(b));
   const points=unique(breaks), crossings=[];
   for(let i=0;i<points.length-1;i++){
     const a=points[i],b=points[i+1],probe=a.plus(b).div(2),width=b.minus(a);
     const linear=[...channels.values()].map(rows=>{const t=at(rows,probe);return [net(t,a),net(t,b)];});
     for(let j=0;j<linear.length;j++)for(let k=j+1;k<linear.length;k++){
       const left=linear[j][0].minus(linear[k][0]),right=linear[j][1].minus(linear[k][1]);
       if(left.times(right).lt(0))crossings.push(a.plus(width.times(left.div(left.minus(right)))));
     }
   }
   const edges=unique([...points,...crossings]),segments=[];
   for(let i=0;i<edges.length-1;i++){
     const start=edges[i],end=edges[i+1],probe=start.plus(end).div(2);
     const ranked=[...channels].map(([name,rows])=>[name,net(at(rows,probe),probe)]).sort((a,b)=>b[1].cmp(a[1]));
     const leader=ranked.filter(x=>x[1].eq(ranked[0][1])).map(x=>x[0]).join(" / ");
     if(segments.at(-1)?.name===leader)segments.at(-1).end=end;else segments.push({start,end,name:leader});
   }
   const ranking=[...channels].map(([name,rows])=>[name,fee(at(rows,order),order),net(at(rows,order),order)]).sort((a,b)=>b[2].cmp(a[2]));
   return report("Coste por canal",[["Mejor canal para el pedido",ranking[0][0]],["Ingreso neto estimado",display(ranking[0][2],code)],["Coste de comisiones esperado",display(ranking[0][1],code)]],
     [["Canal","Coste esperado","Neto esperado"],...ranking.map(([name,cost,net])=>[name,display(cost,code),display(net,code)])],{sections:[{title:"Canal con mayor neto por tramo aproximado",rows:[["Desde","Hasta","Canal"],...segments.map(x=>[display(x.start,code),display(x.end,code),x.name])]}],notes:["Se supone que las comisiones de cobro permanecen y que la tarifa de reembolso se añade con la probabilidad indicada. Los límites de tramos se redondean para mostrarlos."]});
 }},
 "rentabilidad-pedidos":{fields:{currency,orders:csv("Líneas de pedidos","pedido;sku;unidades;venta;descuento;devolucion;unidades_dev\nA-1;TAZA;2;32;2;0;0\nA-1;BOLSA;1;10;0;0;0\nA-2;TAZA;1;16;0;16;1\nA-3;LIBRO;1;15;1;0;0","pedido, sku, unidades, venta bruta, descuento, devolucion, unidades_dev"),costs:csv("Costes unitarios por SKU","sku;coste\nTAZA;6,80\nBOLSA;3,20\nLIBRO;12,50","sku, coste"),fees:csv("Comisiones y logística por pedido","pedido;comision;logistica;abono\nA-1;3,10;4,20;0\nA-2;1,10;4,20;0\nA-3;1,40;4,20;0","pedido, comision, logistica, abono (recuperación adicional)"),salvage:advanced(field("Coste recuperado de unidades devueltas (%)","80"))},action:"Calcular rentabilidad por pedido y SKU",run(v){
   const code=v.currency,digits=minorDigits(code),recovery=rate(v.salvage,"Coste recuperado");
   const costs=recordMap(records(v.costs,["sku","coste"],code),"sku"),fees=recordMap(records(v.fees,["pedido","comision","logistica","abono"],code),"pedido");
   const orders=by(records(v.orders,["pedido","sku","unidades","venta","descuento","devolucion","unidades_dev"],code),r=>r.pedido);
   const detail=[], summaries=[],missing=new Set(),missingFees=new Set();
   if(!orders.size)throw Error("Añade líneas de pedido.");
   for(const [id,rows] of orders){
     if(!id)throw Error("Falta el identificador de un pedido.");
     const entries=rows.map(r=>{
       if(!r.sku)throw Error("Falta SKU en la fila "+r.line+".");
       const n=amount(r.unidades,"Unidades"),returned=amount(r.unidades_dev,"Unidades devueltas");
       if(returned.gt(n))throw Error("Unidades devueltas superiores a las vendidas en "+id+".");
       const gross=amount(r.venta,"Venta"),sales=gross.minus(optional(r.descuento,"Descuento")).minus(optional(r.devolucion,"Devolución"));
       const item=costs.get(r.sku);if(!item)missing.add(r.sku);
       const cost=item?amount(item.coste,"Coste").times(n.minus(returned.times(recovery))):null;
       return {...r,gross,sales,cost};
     });
     const entry=fees.get(id);if(!entry)missingFees.add(id);
     const totalFees=entry?optional(entry.comision,"Comisión").plus(optional(entry.logistica,"Logística")).minus(optional(entry.abono,"Abono")):null;
     const weights=entries.some(x=>x.gross.gt(0))?entries.map(x=>x.gross):entries.map(()=>one);
     const charge=totalFees===null?null:alloc(totalFees,weights,digits);
     entries.forEach((x,i)=>detail.push({...x,margin:x.cost===null||charge===null?null:x.sales.minus(x.cost).minus(charge[i])}));
     const tail=detail.slice(-entries.length), known=tail.every(x=>x.margin!==null);
     summaries.push({id,sales:sum(tail.map(x=>x.sales)),margin:known?sum(tail.map(x=>x.margin)):null});
   }
   const sku=[...by(detail,x=>x.sku)].map(([key,rows])=>[key,rows.length,display(sum(rows.map(x=>x.sales)),code),display(rows.some(x=>x.margin===null)?null:sum(rows.map(x=>x.margin)),code)]);
   return report("Resultado de los pedidos",[["Pedidos analizados",summaries.length],["Contribución de pedidos completos",display(sum(summaries.filter(x=>x.margin!==null).map(x=>x.margin)),code)],["Pedidos deficitarios completos",summaries.filter(x=>x.margin?.lt(0)).length],["Pedidos con datos pendientes",summaries.filter(x=>x.margin===null).length]],
     [["Pedido","Ingresos netos","Contribución","Estado"],...summaries.map(x=>[x.id,display(x.sales,code),display(x.margin,code),x.margin===null?"Incompleto":x.margin.lt(0)?"Deficitario":"Completo"])],
     {sections:[{title:"Rentabilidad por SKU",rows:[["SKU","Líneas","Ingresos netos","Contribución"],...sku]}],notes:[...(missing.size?["Faltan costes de: "+[...missing].join(", ")]:[]),...(missingFees.size?["Faltan comisiones o logística de: "+[...missingFees].join(", ")]:[]),"Los costes de cabecera se reparten por valor bruto de línea."]});
 }},
 "coste-devoluciones":{fields:{currency,orders:field("Pedidos del período","700"),gross:field("Contribución de un pedido conservado","18"),price:field("Ingreso perdido al reembolsar","42"),returns:field("Tasa de devolución (%)","12"),reverse:field("Envío inverso","4,80"),inspection:field("Inspección y reacondicionamiento","3,10"),replace:advanced(field("Reposición o compensación media","1,50")),resale:field("Valor neto recuperado en reventa","19"),alternative:advanced(field("Tasa alternativa (%)","18"))},action:"Calcular coste esperado y umbral",run(v){
   const code=v.currency,n=integer(v.orders,"Pedidos",1,100000000),normal=decimal(v.gross,"Contribución"),lost=amount(v.price,"Ingreso perdido");
   const handling=optional(v.reverse,"Envío").plus(optional(v.inspection,"Inspección")).plus(optional(v.replace,"Reposición")),resale=optional(v.resale,"Reventa");
   const impact=lost.plus(handling).minus(resale),r=rate(v.returns,"Tasa"),r2=rate(v.alternative,"Tasa alternativa");
   const threshold=impact.gt(0)&&normal.gte(0)?normal.div(impact):null;
   const projected=normal.minus(impact.times(r));
   return report("Coste esperado de devoluciones",[["Pérdida incremental por devolución",display(impact,code)],["Impacto esperado por pedido",display(impact.times(r),code)],["Contribución esperada del período",display(projected.times(n),code)],["Tasa que agotaría el margen",threshold?.lte(1)?percent(threshold):"Fuera del intervalo 0–100 %"]],
     [["Escenario","Tasa","Devoluciones esperadas","Coste incremental","Contribución total"],...[[r,"Base"],[r2,"Alternativo"]].map(([p,name])=>[name,percent(p),money(p.times(n),1),display(p.times(n).times(impact),code),display(normal.minus(impact.times(p)).times(n),code)])]);
 }},
 "cac-roas-cohortes":{fields:{currency,spend:csv("Gasto y clientes por cohorte","cohorte;canal;gasto;clientes\n2026-07;Búsqueda;1200;55\n2026-08;Búsqueda;1450;61\n2026-10;Afiliación;400;28","cohorte AAAA-MM, canal, gasto, clientes"),data:csv("Actividad mensual por cohorte","cohorte;canal;periodo;ventas;descuentos;devoluciones;costes\n2026-07;Búsqueda;2026-07;2300;100;140;1100\n2026-07;Búsqueda;2026-08;950;25;30;460\n2026-08;Búsqueda;2026-08;2600;250;300;1350\n2026-08;Búsqueda;2026-09;1100;100;70;500\n2026-10;Afiliación;2026-10;780;70;80;320","cohorte, canal, periodo AAAA-MM, ventas, descuentos, devoluciones, costes"),asOf:field("Último período cerrado","2026-10"),age:advanced(field("Meses de observación para considerar madura","3"))},action:"Analizar adquisición y recuperación",run(v){
   const code=v.currency,asOf=period(v.asOf),threshold=integer(v.age,"Meses de observación",1,120);
   const key=r=>JSON.stringify([period(r.cohorte),r.canal]);
   const campaigns=by(records(v.spend,["cohorte","canal","gasto","clientes"],code),key);
   const events=by(records(v.data,["cohorte","canal","periodo","ventas","descuentos","devoluciones","costes"],code),key);
   for(const id of events.keys())if(!campaigns.has(id))throw Error("Hay ventas sin una cohorte de adquisición correspondiente.");
   const month=n=>+n.slice(0,4)*12+ +n.slice(5,7);
   const rows=[],trail=[];
   for(const [id,group] of campaigns){
     const [cohort,channel]=JSON.parse(id);
     if(cohort>asOf)continue;
     const cost=sum(group.map(r=>amount(r.gasto,"Gasto"))),clients=sum(group.map(r=>new D(integer(r.clientes,"Clientes",0,100000000))));
     const monthly=by((events.get(id)||[]).filter(r=>period(r.periodo)<=asOf),r=>r.periodo);
     let revenue=zero,profit=zero,payback=null;
     for(const [p,lines] of [...monthly].sort(([a],[b])=>a.localeCompare(b))){
       if(p<cohort)throw Error("Un período de actividad precede a su cohorte.");
       const monthlyNet=sum(lines.map(r=>amount(r.ventas,"Ventas").minus(optional(r.descuentos,"Descuentos")).minus(optional(r.devoluciones,"Devoluciones"))));
       revenue=revenue.plus(monthlyNet);profit=profit.plus(monthlyNet).minus(sum(lines.map(r=>optional(r.costes,"Costes"))));
       if(payback===null&&profit.gte(cost))payback=p;
       trail.push([cohort,channel,p,display(monthlyNet,code),display(profit,code),display(profit.minus(cost),code)]);
     }
     const margin=revenue.gt(0)?profit.div(revenue):null,elapsed=month(asOf)-month(cohort)+1;
     rows.push([cohort,channel,display(ratio(cost,clients),code),display(profit,code),display(profit.minus(cost),code),ratio(revenue,cost)?.toFixed(2)??"—",margin?.gt(0)?one.div(margin).toFixed(2):"—",payback||"Pendiente",elapsed>=threshold?"Madura":"En observación"]);
   }
   return report("Rendimiento de adquisición",[["Cohortes analizadas",rows.length],["Cohortes recuperadas",rows.filter(row=>row[7]!=="Pendiente").length],["Período de corte",asOf]],
     [["Cohorte","Canal","CAC","Contribución","Tras adquisición","ROAS neto","ROAS de equilibrio","Recuperación","Madurez"],...rows],{sections:[{title:"Evolución mensual",rows:[["Cohorte","Canal","Período","Ventas netas","Contribución acumulada","Después de adquisición"],...trail]}],notes:["El ROAS de equilibrio deriva del margen de contribución observado antes de adquisición. Los meses sin filas aportan cero a la suma."]});
 }},
 "inventario-capital":{fields:{currency,sku:csv("Inventario y demanda por SKU","sku;stock;coste;demanda_diaria;desviacion;plazo;en_transito;reservas\nCAM-01;120;8,40;9;2,1;10;20;15\nCAM-02;35;12,60;5;1,7;13;0;8","sku, stock, coste, demanda_diaria, desviacion diaria, plazo en días, en_transito, reservas"),service:select("Nivel de servicio aproximado",["90 %","95 %","97,5 %","99 %"],"95 %"),lot:field("Unidades mínimas por lote","24"),carrying:advanced(field("Coste anual de mantener inventario (%)","22")),horizon:advanced(field("Horizonte de cobertura simulado (días)","28"))},action:"Simular existencias y pedidos",run(v){
   const code=v.currency,z={"90 %":new D("1.28155"),"95 %":new D("1.64485"),"97,5 %":new D("1.95996"),"99 %":new D("2.32635")}[v.service];
   const lot=integer(v.lot,"Lote",1,10000000),carry=rate(v.carrying,"Coste anual"),horizon=amount(v.horizon,"Horizonte");
   const rows=[...recordMap(records(v.sku,["sku","stock","coste","demanda_diaria","desviacion","plazo","en_transito","reservas"],code),"sku").values()].map(r=>{
     const stock=amount(r.stock,"Stock"),cost=amount(r.coste,"Coste unitario"),demand=amount(r.demanda_diaria,"Demanda"),dev=amount(r.desviacion,"Desviación"),lead=amount(r.plazo,"Plazo");
     const position=stock.plus(optional(r.en_transito,"En tránsito")).minus(optional(r.reservas,"Reservas"));
     const safety=z.times(dev).times(lead.sqrt()).ceil(),orderPoint=demand.times(lead).plus(safety).ceil();
     const target=D.max(orderPoint,demand.times(horizon).plus(safety).ceil());
     const order=position.lte(orderPoint)?nonnegative(target.minus(position)).div(lot).ceil().times(lot):zero;
     return {sku:r.sku,stock,position,safety,orderPoint,order,capital:stock.times(cost),buy:order.times(cost),coverage:ratio(stock,demand),turnover:ratio(demand.times(365),stock),gap:nonnegative(demand.times(lead).minus(position)).ceil()};
   });
   const total=sum(rows.map(x=>x.capital));
   return report("Inventario y tesorería",[["Capital inmovilizado",display(total,code)],["Coste de mantenimiento anual",display(total.times(carry),code)],["Compra recomendada por el escenario",display(sum(rows.map(x=>x.buy)),code)],["SKU bajo punto de pedido",rows.filter(x=>x.position.lte(x.orderPoint)).length]],
     [["SKU","Stock","Posición neta","Cobertura días","Rotación anual","Stock de seguridad","Punto pedido","Faltante medio al recibir","Pedido por lotes","Capital de la compra"],...rows.map(x=>[x.sku,x.stock.toString(),x.position.toString(),money(x.coverage,1),money(x.turnover,1),x.safety.toString(),x.orderPoint.toString(),x.gap.toString(),x.order.toString(),display(x.buy,code)])],{notes:["Modelo de demanda diaria independiente con plazo fijo. El faltante mostrado es el del escenario medio, no una probabilidad."]});
 }}
};

