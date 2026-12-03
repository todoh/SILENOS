import {D,zero,one,decimal,amount,optional,rate,integer,sum,ratio,nonnegative,round,money,percent,display,minorDigits,alloc,field,csv,select,yes,advanced,currency,records,recordMap,report} from "./motor.js";
const priceFields={currency};
export const prices={
 "precio-margen":{fields:{...priceFields,cost:field("Coste unitario","13,40"),fees:field("Comisión variable (%)","12"),fixed:field("Comisión fija por venta","0,30"),ship:field("Envío y embalaje por unidad","3,10"),returns:advanced(field("Pedidos con devolución (%)","5")),returnCost:advanced(field("Coste adicional por devolución","7,50")),target:field("Margen objetivo sobre venta (%)","25"),tax:advanced(field("IVA de venta para precio mostrado (%)","21")),step:advanced(field("Incremento de redondeo del precio final","0,05"))},action:"Calcular precio objetivo",run(v){
   const code=v.currency,fees=rate(v.fees,"Comisión"),target=rate(v.target,"Margen"),tax=rate(v.tax,"IVA");
   const direct=amount(v.cost,"Coste unitario"),fixed=optional(v.fixed,"Comisión fija"),shipping=optional(v.ship,"Envío y embalaje");
   const expected=rate(v.returns,"Devoluciones").times(optional(v.returnCost,"Coste de devolución"));
   const base=direct.plus(fixed).plus(shipping).plus(expected),room=one.minus(fees).minus(target);
   if(room.lte(0))throw Error("La comisión y el margen objetivo deben sumar menos del 100 %.");
   const step=amount(v.step,"Incremento de redondeo");
   if(step.lt(new D(10).pow(-minorDigits(code))))throw Error("Indica un incremento de al menos una unidad monetaria menor.");
   const exact=base.div(room), exactGross=exact.times(one.plus(tax));
   const gross=exactGross.div(step).ceil().times(step),net=gross.div(one.plus(tax));
   const margin=net.minus(base).minus(fees.times(net));
   return report("Precio de venta", [["Precio final redondeado",display(gross,code)],["Precio antes de IVA",display(net,code)],["Margen tras redondeo",percent(ratio(margin,net))],["Beneficio unitario estimado",display(margin,code)]],
     [["Concepto","Importe"],["Coste unitario",display(direct,code)],["Envío y embalaje",display(shipping,code)],["Coste esperado de devoluciones",display(expected,code)],["Comisiones totales",display(fixed.plus(fees.times(net)),code)],["Precio teórico antes de IVA",display(exact,code)],["Recargo sobre coste directo",percent(ratio(net.minus(direct),direct))]],{notes:["La comisión porcentual se aplica al precio sin IVA. El coste adicional de devolución se pondera por su frecuencia."]});
 }},
 "descuentos-promociones":{fields:{...priceFields,price:field("Precio por unidad sin impuestos","30"),cost:field("Coste por unidad","11,50"),quantity:field("Unidades del pedido","4"),promo:select("Promoción de unidades",["Ninguna","2×1","3×2","4×3"],"2×1"),coupon:field("Cupón porcentual (%)","10"),fixed:field("Cupón fijo","2"),threshold:advanced(field("Umbral mínimo del cupón","45")),stack:advanced(yes("Acumular cupones con promoción de unidades","Sí")),fee:advanced(field("Comisión variable (%)","4")),feeFixed:advanced(field("Comisión fija por pedido","0,35")),shipping:advanced(field("Coste de envío","5")),charged:advanced(field("Envío cobrado al cliente","6")),free:advanced(field("Umbral de envío gratis (vacío = inactivo)","60"))},action:"Simular pedido y promoción",run(v){
   const code=v.currency,p=amount(v.price,"Precio"),cost=amount(v.cost,"Coste"),n=integer(v.quantity,"Unidades",1,1000000);
   const full=p.times(n),ship=optional(v.shipping,"Coste de envío"),charge=optional(v.charged,"Envío cobrado"),fee=rate(v.fee,"Comisión"),fixedFee=optional(v.feeFixed,"Comisión fija");
   const bundle=v.promo==="Ninguna"?0:Number(v.promo[0]),freeUnits=bundle?Math.floor(n/bundle):0;
   const afterBundle=p.times(n-freeUnits);
   const couponAllowed=afterBundle.gte(optional(v.threshold,"Umbral"))&&(v.stack==="Sí"||!freeUnits);
   const afterPercent=couponAllowed?afterBundle.times(one.minus(rate(v.coupon,"Cupón porcentual"))):afterBundle;
   const discounted=nonnegative(afterPercent.minus(couponAllowed?optional(v.fixed,"Cupón fijo"):zero));
   const freeAt=v.free.trim()?optional(v.free,"Umbral de envío gratis"):null;
   const chargeFor=sub=>freeAt!==null&&sub.gte(freeAt)?zero:charge;
   const contribution=sub=>sub.plus(chargeFor(sub)).times(one.minus(fee)).minus(fixedFee).minus(ship).minus(cost.times(n));
   const old=contribution(full),now=contribution(discounted);
   const extra=old.gt(now)&&now.gt(0)?D.max(0,old.div(now).ceil().minus(1)).times(n).toFixed(0):old.gt(now)?"No recuperable con este margen":"0";
   return report("Impacto de la promoción",[["Total promocionado",display(discounted.plus(chargeFor(discounted)),code)],["Contribución del pedido",display(now,code)],["Cambio frente al precio normal",display(now.minus(old),code)],["Unidades adicionales equivalentes",extra]],
     [["Concepto","Valor"],["Unidades gratis",freeUnits],["Subtotal antes de descuentos",display(full,code)],["Después de promoción por unidades",display(afterBundle,code)],["Cupón aplicado",couponAllowed?"Sí":"No"],["Después del cupón",display(discounted,code)],["Envío cobrado",display(chargeFor(discounted),code)],["Contribución sin promoción",display(old,code)]],{notes:["La equivalencia de unidades supone pedidos idénticos al simulado, con las mismas comisiones y costes."]});
 }},
 "coste-importacion":{fields:{...priceFields,lines:csv("Artículos y coste de compra","sku;unidades;coste;kg;volumen;arancel;iva\nCAJA-A;50;5,40;20;0,35;4;21\nCAJA-B;30;9,20;15;0,22;2,5;21","sku, unidades, coste unitario, kg, volumen, arancel %, iva %"),method:select("Repartir gastos por",["Unidades","Peso (kg)","Volumen","Valor"],"Valor"),transport:field("Transporte","140"),insurance:field("Seguro","22"),other:field("Otros costes de compra","35"),exchange:advanced(field("Unidades de moneda de trabajo por unidad de compra","1")),recover:advanced(yes("IVA recuperable","Sí"))},action:"Repartir costes y calcular por SKU",run(v){
   const code=v.currency,digits=minorDigits(code),fx=decimal(v.exchange,"Tipo de compra",{min:"0.000001"});
   const lines=[...recordMap(records(v.lines,["sku","unidades","coste","kg","volumen","arancel","iva"],code),"sku").values()].map(r=>{
     const units=decimal(r.unidades,"Unidades",{min:"0.000001"}),cost=amount(r.coste,"Coste").times(fx);
     return {...r,units,value:round(units.times(cost),digits),weight:optional(r.kg,"Peso"),volume:optional(r.volumen,"Volumen")};
   });
   if(!lines.length)throw Error("Añade al menos un SKU.");
   const key={"Unidades":"units","Peso (kg)":"weight","Volumen":"volume","Valor":"value"}[v.method],weights=lines.map(r=>r[key]);
   const freight=alloc(optional(v.transport,"Transporte").plus(optional(v.insurance,"Seguro")),weights,digits);
   const extra=alloc(optional(v.other,"Otros costes"),weights,digits);
   const result=lines.map((r,i)=>{
     const duty=round(r.value.plus(freight[i]).times(rate(r.arancel,"Arancel")),digits);
     const subtotal=r.value.plus(freight[i]).plus(duty).plus(extra[i]);
     const vat=round(subtotal.times(rate(r.iva,"IVA")),digits),cost=v.recover==="Sí"?subtotal:subtotal.plus(vat);
     return {r,duty,vat,cost,freight:freight[i],extra:extra[i]};
   });
   return report("Coste puesto en almacén",[["Coste imputado",display(sum(result.map(x=>x.cost)),code)],["Aranceles estimados",display(sum(result.map(x=>x.duty)),code)],["IVA calculado",display(sum(result.map(x=>x.vat)),code)]],
     [["SKU","Unidades","Mercancía","Transporte y seguro","Otros","Arancel","IVA","Coste total","Coste por unidad"],...result.map(x=>[x.r.sku,x.r.units.toString(),display(x.r.value,code),display(x.freight,code),display(x.extra,code),display(x.duty,code),display(x.vat,code),display(x.cost,code),money(x.cost.div(x.r.units),4)+" "+code])],
     {notes:["Modelo de costes configurable. El arancel de cada línea se aplica al valor más transporte y seguro repartidos. Los tipos y la clasificación aduanera se introducen manualmente."]});
 }},
 "punto-equilibrio":{fields:{...priceFields,lines:csv("Mezcla de ventas","producto;precio;coste_variable;mezcla;mezcla_alternativa\nBásico;25;12;60;45\nPremium;46;19;40;55","producto, precio, coste_variable, mezcla, mezcla_alternativa (opcional)"),fixed:field("Costes fijos del período","7800"),capacity:field("Capacidad de venta en unidades","900"),profit:advanced(field("Beneficio objetivo adicional","1000"))},action:"Calcular punto de equilibrio",run(v){
   const code=v.currency,fixed=amount(v.fixed,"Costes fijos"),capacity=amount(v.capacity,"Capacidad"),profit=optional(v.profit,"Beneficio objetivo");
   const rows=records(v.lines,["producto","precio","coste_variable","mezcla"],code).map(x=>{
     const price=amount(x.precio,"Precio"),cost=amount(x.coste_variable,"Coste variable");
     return {name:x.producto,price,contribution:price.minus(cost),base:optional(x.mezcla,"Mezcla"),alt:x.mezcla_alternativa?optional(x.mezcla_alternativa,"Mezcla alternativa"):null};
   });
   function scenario(key){
     const weight=sum(rows.map(x=>x[key]??x.base));
     if(weight.isZero())throw Error("Introduce una mezcla con un peso positivo.");
     const avg=sum(rows.map(x=>x.contribution.times(x[key]??x.base))).div(weight);
     const price=sum(rows.map(x=>x.price.times(x[key]??x.base))).div(weight);
     const needed=avg.gt(0)?fixed.div(avg).ceil():null;
     const goal=avg.gt(0)?fixed.plus(profit).div(avg).ceil():null;
     return {avg,price,needed,goal,atCapacity:avg.times(capacity).minus(fixed)};
   }
   const basic=scenario("base"),alt=rows.some(x=>x.alt!==null)?scenario("alt"):null;
   const row=(name,s)=>[name,display(s.avg,code),s.needed?.toString()??"Sin equilibrio",s.needed?display(s.needed.times(s.price),code):"—",s.goal?.toString()??"—",display(s.atCapacity,code)];
   return report("Equilibrio por mezcla de ventas",[["Unidades de equilibrio",basic.needed?.toString()??"Sin equilibrio"],["Facturación aproximada",basic.needed?display(basic.needed.times(basic.price),code):"—"],["Capacidad suficiente",basic.needed&&basic.needed.lte(capacity)?"Sí":"No"]],
     [["Escenario","Contribución media","Unidades equilibrio","Facturación equilibrio","Unidades con objetivo","Resultado a capacidad"],row("Actual",basic),...(alt?[row("Alternativo",alt)]:[])],{notes:["Las unidades son una estimación con la combinación indicada. Cambiar la mezcla cambia la contribución media."]});
 }},
 "tarifa-autonomos":{fields:{...priceFields,income:field("Retribución anual objetivo","42000"),costs:field("Costes anuales del negocio","9600"),weeks:field("Semanas de vacaciones y otros cierres","6"),hours:field("Horas trabajadas por semana","36"),billable:field("Ocupación facturable (%)","65"),alternative:advanced(field("Ocupación alternativa (%)","55")),margin:field("Margen de negocio (%)","15"),project:field("Horas estimadas del proyecto","32"),buffer:advanced(field("Reserva de revisiones (%)","20")),dayHours:advanced(field("Horas facturables de un día","7"))},action:"Calcular tarifas y sensibilidad",run(v){
   const code=v.currency,year=new D(52).minus(decimal(v.weeks,"Semanas no disponibles",{min:0,max:51})).times(decimal(v.hours,"Horas semanales",{min:1,max:168}));
   const primary=rate(v.billable,"Ocupación"),alt=rate(v.alternative,"Ocupación alternativa"),margin=rate(v.margin,"Margen");
   const needed=amount(v.income,"Retribución").plus(optional(v.costs,"Costes"));
   if(margin.gte(1)||primary.isZero()||alt.isZero())throw Error("La ocupación debe ser positiva y el margen inferior al 100 %.");
   const annual=needed.div(one.minus(margin)),hours=year.times(primary),first=annual.div(hours),second=annual.div(year.times(alt));
   const project=amount(v.project,"Horas del proyecto").times(one.plus(rate(v.buffer,"Reserva")));
   return report("Tarifa orientada a costes",[["Tarifa por hora",display(first,code)],["Tarifa por día",display(first.times(amount(v.dayHours,"Horas por día")),code)],["Precio del proyecto con reserva",display(first.times(project),code)],["Facturación anual objetivo",display(annual,code)]],
     [["Escenario","Ocupación","Horas facturables","Tarifa por hora"],["Base",percent(primary),money(hours,1),display(first,code)],["Ocupación alternativa",percent(alt),money(year.times(alt),1),display(second,code)],["Ajuste de tarifa","—","—",percent(ratio(second.minus(first),first))]],{notes:["Los importes son anteriores a impuestos sobre la renta. Añade a los costes las cuotas, seguros y gastos que correspondan a tu actividad."]});
 }}
};

