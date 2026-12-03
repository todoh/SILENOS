import {PDFDocument,StandardFonts,rgb} from "pdf-lib";
import {D,zero,one,decimal,amount,optional,rate,integer,sum,ratio,nonnegative,round,money,percent,display,minorDigits,alloc,field,area,csv,select,yes,dateField,advanced,currency,records,recordMap,report,day,iso,by} from "./motor.js";
const rounding=select("Redondeo del impuesto",["Por línea","Por tipo de IVA"]);
const vatRows="concepto;cantidad;importe;iva\nConsultoría;2;75;21\nManual;3;15;4\nAjuste;1;-7,50;21";
function totals(source,discount,mode,v,csvKey="importe"){
   const code=v.currency,digits=minorDigits(code);
   const vatInput=records(source,["concepto","cantidad",csvKey,"iva"],code);
   if(!vatInput.length)throw Error("Añade al menos una línea.");
   const inverse=mode==="Extraer IVA del precio final";
   const lines=vatInput.map(r=>{
     if(!r.concepto)throw Error("Introduce un concepto en la fila "+r.line+".");
     const quantity=decimal(r.cantidad,"Cantidad",{min:"0.000001"}),tax=rate(r.iva,"IVA");
     const unit=decimal(r[csvKey],"Importe unitario"),gross=round(unit.times(quantity),digits);
     return {name:r.concepto,quantity,tax,unit,gross};
   });
   const discounts=alloc(discount,lines.map(x=>nonnegative(x.gross)),digits);
   const values=lines.map((r,i)=>{
     if(discounts[i].gt(nonnegative(r.gross)))throw Error("El descuento excede el total de líneas positivas.");
     const input=r.gross.minus(discounts[i]),base=inverse?input.div(one.plus(r.tax)):input;
     return {...r,discount:discounts[i],input,baseExact:base,vatExact:inverse?input.minus(base):base.times(r.tax)};
   });
   const summaries=[];
   for(const [type,rows] of by(values,x=>x.tax.toString())){
     if(v.rounding==="Por tipo de IVA"){
       // Allocate rounded taxes without losing signed correction lines.
       const cents=new D(10).pow(digits);
       const sorted=rows.map((row,index)=>{
         const raw=row.vatExact.times(cents),floored=raw.floor();
         return {row,index,floored,remainder:raw.minus(floored)};
       }).sort((a,b)=>b.remainder.cmp(a.remainder)||a.index-b.index);
       let distribute=round(sum(rows.map(x=>x.vatExact)),digits).times(cents).minus(sum(sorted.map(x=>x.floored))).toNumber();
       for(const entry of sorted)entry.row.vat=entry.floored.plus(distribute-->0?1:0).div(cents);
     }else for(const row of rows)row.vat=round(row.vatExact,digits);
     for(const row of rows){row.base=inverse?row.input.minus(row.vat):row.input;row.total=row.base.plus(row.vat);}
     summaries.push({tax:new D(type),base:sum(rows.map(r=>r.base)),vat:sum(rows.map(r=>r.vat)),total:sum(rows.map(r=>r.total))});
   }
   return {rows:values,groups:summaries,base:sum(values.map(x=>x.base)),vat:sum(values.map(x=>x.vat)),total:sum(values.map(x=>x.total))};
}
const vatTable=(rows,code)=>[["Concepto","Unidades","Unitario introducido","Descuento","Base","IVA %","Cuota IVA","Total"],...rows.map(r=>[r.name,r.quantity.toString(),r.unit.toString(),display(r.discount,code),display(r.base,code),percent(r.tax),display(r.vat,code),display(r.total,code)])];
const vatSummary=(groups,code)=>[["IVA %","Base acumulada","Cuota","Total"],...groups.map(r=>[percent(r.tax),display(r.base,code),display(r.vat,code),display(r.total,code)])];
function plain(value){return String(value??"").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g," ").replace(/[^\x20-\x7e\u00a0-\u00ff€\n]/g,"?");}
async function invoicePDF(v,lines,summary){
   if(lines.length>500)throw Error("El borrador PDF permite hasta 500 líneas.");
   const pdf=await PDFDocument.create();
   const base=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
   let page,y;
   const pageHeader=()=>{
     page=pdf.addPage([595.28,841.89]);y=798;
     page.drawText("SILENOS · Borrador para revisión",{x:42,y,size:11,font:bold,color:rgb(.15,.31,.66)});
     page.drawText(String(pdf.getPageCount()),{x:535,y,size:9,font:base});
     y-=30;
   };
   function add(value,opts={}){
     const font=opts.bold?bold:base,size=opts.size||10,pad=opts.pad||0;
     const paragraphs=plain(value).split("\n"),width=511-pad;
     for(const para of paragraphs){
       const lines=[];let current="";
       for(const word of para.split(/\s+/)){
         if(font.widthOfTextAtSize(word,size)>width){
           if(current){lines.push(current);current="";}
           let part="";
           for(const c of word){if(font.widthOfTextAtSize(part+c,size)>width){lines.push(part);part="";}part+=c;}
           current=part;continue;
         }
         const next=current?current+" "+word:word;
         if(current&&font.widthOfTextAtSize(next,size)>width){lines.push(current);current=word;}else current=next;
       }
       lines.push(current);
       for(const line of lines){if(y<52)pageHeader();page.drawText(line,{x:42+pad,y,size,font});y-=size+5;}
     }
     y-=opts.space||0;
   }
   pageHeader();
   add(v.mode==="Factura"?"FACTURA · "+v.number:"FACTURA RECTIFICATIVA · "+v.number,{bold:true,size:19,space:8});
   add("Emisión: "+v.issue+"  |  Operación: "+(v.operation||v.issue)+"  |  Vencimiento: "+v.due+"  |  Moneda: "+v.currency,{space:7});
   add("Emisor: "+v.seller+" · "+v.sellerId,{bold:true});add(v.sellerAddress,{space:5});
   add("Cliente: "+v.customer+" · "+v.customerId,{bold:true});add(v.customerAddress,{space:10});
   if(v.mode!=="Factura"){add("Factura original: "+v.original+" · "+v.originalDate,{bold:true});add("Motivo: "+v.reason,{space:7});}
   lines.forEach((row,i)=>{
     add((i+1)+". "+row.name,{bold:true});
     add("Unidades: "+row.quantity+" · Unitario: "+row.unit+" · Base: "+display(row.base,v.currency)+" · IVA "+percent(row.tax)+": "+display(row.vat,v.currency)+" · Total: "+display(row.total,v.currency),{pad:10,space:5});
   });
   add("Desglose y liquidación",{bold:true,space:5});
   for(const [name,value] of summary)add(name+": "+value,{bold:name==="Pendiente"});
   if(v.note.trim())add(v.note,{space:5});
   pdf.setTitle("Borrador "+plain(v.number));pdf.setAuthor("SILENOS");
   return pdf.save();
}
function invoiceAmounts(v){
   const code=v.currency,now=day(v.asOf),docs=recordMap(records(v.docs,["factura","cliente","vencimiento","importe"],code),"factura");
   const entries=[...docs.values()].map(item=>{
     if(!item.cliente)throw Error("Falta cliente en la fila "+item.line+".");
     return {id:item.factura,customer:item.cliente,due:day(item.vencimiento,"Vencimiento"),total:amount(item.importe,"Importe"),collected:zero};
   });
   const index=new Map(entries.map(x=>[x.id,x]));
   const movements=v.moves.trim()?records(v.moves,["factura","fecha","importe","tipo"],code):[];
   for(const r of movements){
     const target=index.get(r.factura);
     if(!target)throw Error("Hay un movimiento sin factura existente: "+r.factura+".");
     if(!["cobro","abono","reversion"].includes(r.tipo.toLowerCase()))throw Error("Tipo inválido en fila "+r.line+" de movimientos.");
     if(day(r.fecha)>now)continue;
     const amount_=amount(r.importe,"Importe del movimiento");
     target.collected=target.collected.plus(r.tipo.toLowerCase()==="reversion"?amount_.neg():amount_);
   }
   return {entries,now};
}
function reconcile(v){
   const code=v.currency,tolerance=optional(v.tolerance,"Tolerancia"),window=integer(v.window,"Ventana de días",0,365);
   const invoices=recordMap(records(v.invoices,["factura","cliente","vencimiento","pendiente"],code),"factura");
   const movements=recordMap(records(v.bank,["movimiento","fecha","importe","referencia","comision"],code),"movimiento");
   for(const invoice of invoices.values()){
     invoice.pending=amount(invoice.pendiente,"Pendiente");invoice.due=day(invoice.vencimiento);
   }
   for(const move of movements.values()){
     move.net=decimal(move.importe,"Importe bancario");move.expected=move.net.plus(optional(move.comision,"Comisión"));move.date=day(move.fecha);
   }
   const applied=new Map();
   if(v.confirmed.trim())for(const row of records(v.confirmed,["movimiento","factura","importe"],code)){
     const movement=movements.get(row.movimiento),invoice=invoices.get(row.factura);
     if(!movement||!invoice)throw Error("La asignación confirmada debe referenciar un movimiento y una factura existentes.");
     const value=decimal(row.importe,"Importe confirmado",{min:"0.00000001"});
     if(value.gt(invoice.pending))throw Error("La asignación supera el saldo pendiente en "+row.factura+".");
     invoice.pending=invoice.pending.minus(value);
     const used=applied.get(row.movimiento)||zero;
     if(used.plus(value).gt(movement.expected))throw Error("La asignación supera el importe del movimiento "+row.movimiento+".");
     applied.set(row.movimiento,used.plus(value));
   }
   const proposals=[], detail=[];
   const active=[...invoices.values()].filter(x=>x.pending.gt(0)).sort((a,b)=>a.due-b.due);
   if(active.length>3000||movements.size>3000)throw Error("Usa hasta 3000 facturas y movimientos por ejecución.");
   for(const movement of movements.values()){
     const used=applied.get(movement.movimiento)||zero,rest=movement.expected.minus(used);
     if(rest.lte(0)||movement.net.lte(0)){
       proposals.push({movement,rest,choices:[],state:used.gt(0)?"Asignado":"Fuera de cobros positivos"});continue;
     }
     const reference=movement.referencia.toLocaleLowerCase("es").split(/[\s,;/|:]+/).filter(Boolean);
     const matched=active.filter(r=>reference.includes(r.factura.toLocaleLowerCase("es")));
     const near=active.filter(r=>Math.abs(r.due-movement.date)<=window&&!matched.includes(r));
     const pool=[...matched,...near].slice(0,32), choices=[];
     const add=(docs,value,type)=>{
       const delta=rest.minus(value).abs();
       if(delta.gt(tolerance)&&type!=="Parcial por referencia")return;
       const hits=docs.filter(x=>matched.includes(x)).length;
       choices.push({docs,value,type,score:hits*20+(delta.isZero()?4:0)+(docs.length===1?2:0),delta});
     };
     for(const item of pool){add([item],item.pending,"Factura completa");if(matched.includes(item)&&rest.lt(item.pending)&&item.pending.minus(rest).gt(tolerance))add([item],rest,"Parcial por referencia");}
     for(let i=0;i<pool.length;i++)for(let j=i+1;j<pool.length;j++){
       const subtotal=pool[i].pending.plus(pool[j].pending);
       add([pool[i],pool[j]],subtotal,"Pago agrupado");
       if(v.groups==="Sí"&&subtotal.lte(rest.plus(tolerance)))for(let k=j+1;k<pool.length;k++)add([pool[i],pool[j],pool[k]],subtotal.plus(pool[k].pending),"Pago agrupado");
       if(choices.length>400)break;
     }
     choices.sort((a,b)=>b.score-a.score||a.delta.cmp(b.delta));
     proposals.push({movement,rest,choices:choices.slice(0,5),state:choices.length?"Candidatas":"Sin coincidencia"});
     detail.push(...choices.slice(0,5).map(x=>[movement.movimiento,x.type,x.docs.map(d=>d.factura).join(" + "),display(x.value,code),display(x.delta,code),x.score]));
   }
   const preferred=proposals.filter(x=>x.choices.length&&(!x.choices[1]||x.choices[0].score>x.choices[1].score||x.choices[0].delta.lt(x.choices[1].delta)));
   const overlaps=by(preferred.flatMap(p=>p.choices[0].docs.map(d=>({d:d.factura,p}))),x=>x.d);
   for(const p of preferred)p.state=p.choices[0].docs.some(d=>overlaps.get(d.factura).length>1)?"Conflicto entre movimientos":"Propuesta única";
   for(const p of proposals.filter(x=>x.state==="Candidatas"))p.state="Revisión manual";
   return report("Conciliación de cobros",[["Propuestas únicas",proposals.filter(x=>x.state==="Propuesta única").length],["Movimientos revisados",movements.size],["Saldo pendiente tras confirmaciones",display(sum(active.map(x=>x.pending)),code)],["Asignación confirmada",display(sum([...applied.values()]),code)]],
     [["Movimiento","Fecha","Importe sin asignar","Estado","Mejor candidatura"],...proposals.map(p=>[p.movement.movimiento,p.movement.fecha,display(p.rest,code),p.state,p.choices[0]?.docs.map(d=>d.factura).join(" + ")||"—"])],
     {sections:[{title:"Candidaturas y motivo de coincidencia",rows:[["Movimiento","Motivo","Factura(s)","Importe","Diferencia","Puntuación"],...detail]}],notes:["Las propuestas no alteran saldos. Introduce las asignaciones revisadas en el CSV de confirmaciones. Cada búsqueda usa hasta 32 facturas cercanas por fecha o referencia."]});
}
export const accounting={
 "calculadora-iva":{fields:{currency,mode:select("Operación",["Añadir IVA a la base","Extraer IVA del precio final"]),lines:csv("Líneas para calcular IVA",vatRows,"concepto, cantidad, importe unitario, iva %"),discount:field("Descuento global sobre líneas positivas","5"),rounding},action:"Calcular bases y cuotas",run(v){
   const code=v.currency,cut=optional(v.discount,"Descuento"),summary=totals(v.lines,cut,v.mode,v);
   const otherMode=v.rounding==="Por línea"?"Por tipo de IVA":"Por línea";
   const other=totals(v.lines,cut,v.mode,{...v,rounding:otherMode});
   const comparison=[["Redondeo","Base","IVA","Total"],...[[v.rounding,summary],[otherMode,other]].map(([method,item])=>[method,display(item.base,code),display(item.vat,code),display(item.total,code)])];
   return report("Desglose de IVA",[["Base total",display(summary.base,code)],["Cuota de IVA",display(summary.vat,code)],["Total con IVA",display(summary.total,code)]],vatTable(summary.rows,code),{sections:[{title:"Totales por tipo de IVA",rows:vatSummary(summary.groups,code)},{title:"Comparación de redondeos",rows:comparison}],notes:["Modo de cálculo: "+v.mode+". Redondeo: "+v.rounding+". Los tipos son los introducidos por línea."]});
 }},
 "borrador-factura":{fields:{currency,mode:select("Documento",["Factura","Rectificativa por diferencia","Rectificativa por sustitución"]),number:field("Número y serie","F-2026-025"),issue:dateField("Fecha de emisión","2026-12-03"),operation:advanced(dateField("Fecha de operación si es distinta","")),due:dateField("Vencimiento","2027-01-03"),seller:field("Nombre del emisor","Estudio Ejemplo"),sellerId:field("Identificación fiscal del emisor","B00000000"),sellerAddress:field("Domicilio del emisor","Calle Ejemplo 10, Madrid"),customer:field("Nombre del cliente","Comercio Demo"),customerId:field("Identificación fiscal del cliente","B00000001"),customerAddress:field("Domicilio del cliente","Calle de Prueba 5, Madrid"),lines:csv("Líneas de factura",vatRows,"concepto, cantidad, importe unitario sin IVA, iva %"),discount:advanced(field("Descuento global","0")),withholding:advanced(field("Retención aplicable (%)","0")),advance:advanced(field("Anticipo a descontar del pendiente","0")),rounding:advanced(rounding),original:field("Factura original a rectificar",""),originalDate:dateField("Fecha de la factura original",""),originalBase:advanced(field("Base total original (sustitución)","")),originalVAT:advanced(field("IVA total original (sustitución)","")),reason:field("Motivo de rectificación",""),note:advanced(area("Notas y condiciones de pago",""))},action:"Preparar borrador y PDF",run:async v=>{
   const code=v.currency,digits=minorDigits(code);
   for(const key of ["number","seller","sellerId","sellerAddress","customer","customerId","customerAddress"])if(!v[key].trim())throw Error("Completa los datos de identificación y domicilio del documento.");
   const issue=day(v.issue),due=day(v.due);
   if(due<issue)throw Error("El vencimiento no puede preceder a la emisión.");
   if(v.operation)day(v.operation);
   if(v.mode!=="Factura"&&(!v.original.trim()||!v.reason.trim()||!v.originalDate))throw Error("Indica la factura original, su fecha y el motivo de rectificación.");
   if(v.mode!=="Factura"&&day(v.originalDate)>issue)throw Error("La factura original no puede ser posterior a la rectificativa.");
   const data=totals(v.lines,optional(v.discount,"Descuento"),"Añadir IVA",v),withholding=round(data.base.times(rate(v.withholding,"Retención")),digits);
   const advance=optional(v.advance,"Anticipo"),payable=data.total.minus(withholding).minus(advance);
   const summary=[["Base",display(data.base,code)],["IVA",display(data.vat,code)],["Total del documento",display(data.total,code)],["Retención",display(withholding,code)],["Anticipo",display(advance,code)],["Pendiente",display(payable,code)]];
   if(v.mode==="Rectificativa por sustitución"){
     const before=decimal(v.originalBase,"Base original"),vat=decimal(v.originalVAT,"IVA original");
     summary.push(["Base de la rectificación",display(data.base.minus(before),code)],["IVA de la rectificación",display(data.vat.minus(vat),code)],["Importe de la rectificación",display(data.total.minus(before).minus(vat),code)]);
   }
   const pdf=await invoicePDF(v,data.rows,summary);
   return report("Borrador de factura",summary,vatTable(data.rows,code),{sections:[{title:"Impuestos por tipo",rows:vatSummary(data.groups,code)}],files:[[v.number+".pdf",pdf]],notes:["Documento de revisión y exportación. La opción de anticipo descuenta el pago del saldo pendiente."]});
 }},
 "conciliar-banco":{fields:{currency,invoices:csv("Facturas pendientes","factura;cliente;vencimiento;pendiente\nF-101;Cliente A;2026-11-29;120\nF-102;Cliente B;2026-12-01;45\nF-103;Cliente B;2026-12-02;55\nF-104;Cliente C;2026-12-08;90","factura, cliente, vencimiento, pendiente"),bank:csv("Movimientos del banco","movimiento;fecha;importe;referencia;comision\nM-1;2026-11-29;119;F-101;1\nM-2;2026-12-02;100;F-102 F-103;0\nM-3;2026-12-03;35;F-104;0","movimiento, fecha, importe, referencia, comision"),confirmed:advanced(csv("Asignaciones confirmadas (opcional)","","movimiento, factura, importe")),tolerance:advanced(field("Tolerancia de importe","0,01")),window:advanced(field("Ventana de vencimiento en días","15")),groups:advanced(yes("Considerar pagos de tres facturas","Sí"))},action:"Proponer conciliaciones",run:reconcile},
 "antiguedad-deuda":{fields:{currency,docs:csv("Facturas emitidas","factura;cliente;vencimiento;importe\nF-101;Cliente A;2026-10-25;840\nF-102;Cliente B;2026-11-08;500\nF-103;Cliente A;2026-12-20;250\nF-104;Cliente C;2026-08-20;920","factura, cliente, vencimiento, importe"),moves:csv("Cobros, abonos y reversiones","factura;fecha;importe;tipo\nF-101;2026-11-05;210;cobro\nF-104;2026-11-29;120;abono","factura, fecha, importe, tipo: cobro, abono o reversion"),asOf:dateField("Fecha de corte","2026-12-03")},action:"Clasificar vencimientos",run(v){
   const code=v.currency,{entries,now}=invoiceAmounts(v);
   const bands=["Al día","1–30","31–60","61–90","Más de 90"];
   const buckets=Object.fromEntries(bands.map(x=>[x,zero])),pending=[],over=[];
   for(const entry of entries){
     const remaining=entry.total.minus(entry.collected),days=now-entry.due;
     if(remaining.lt(0)){over.push(entry.id+" ("+display(remaining.abs(),code)+")");continue;}
     if(remaining.isZero())continue;
     const band=days<=0?0:days<=30?1:days<=60?2:days<=90?3:4;
     buckets[bands[band]]=buckets[bands[band]].plus(remaining);
     pending.push({...entry,remaining,days,band:bands[band]});
   }
   pending.sort((a,b)=>b.days-a.days||b.remaining.cmp(a.remaining));
   const total=sum(Object.values(buckets));
   const customers=[...by(pending,x=>x.customer)].map(([name,group])=>{const subtotal=sum(group.map(x=>x.remaining));return {name,subtotal,overdue:sum(group.filter(x=>x.days>0).map(x=>x.remaining))};}).sort((a,b)=>b.subtotal.cmp(a.subtotal));
   return report("Antigüedad de cuentas por cobrar",[["Saldo abierto",display(total,code)],["Saldo vencido",display(total.minus(buckets["Al día"]),code)],["Concentración mayor cliente",percent(customers[0]?ratio(customers[0].subtotal,total):null)],["Facturas con saldo",pending.length]],
     [["Factura","Cliente","Vencimiento","Días de atraso","Tramo","Pendiente"],...pending.map(x=>[x.id,x.customer,iso(x.due),Math.max(0,x.days),x.band,display(x.remaining,code)])],
     {sections:[{title:"Tramos de deuda",rows:[["Tramo","Saldo"],...bands.map(name=>[name,display(buckets[name],code)])]},{title:"Concentración por cliente",rows:[["Cliente","Saldo","Vencido","% del saldo"],...customers.map(x=>[x.name,display(x.subtotal,code),display(x.overdue,code),percent(ratio(x.subtotal,total))])]}],notes:over.length?["Facturas con cobros por encima del total: "+over.join(", ")]:[]});
 }},
 "balance-comprobacion":{fields:{currency,ledger:csv("Líneas del diario contable","asiento;fecha;cuenta;concepto;debe;haber;referencia\n001;2026-10-31;572;Aportación;2500;0;INI-1\n001;2026-10-31;100;Aportación;0;2500;INI-1\n002;2026-11-04;430;Venta;340;0;F-4\n002;2026-11-04;700;Venta;0;340;F-4\n003;2026-11-20;572;Cobro;340;0;B-8\n003;2026-11-20;430;Cobro;0;340;B-8","asiento, fecha, cuenta, concepto, debe, haber, referencia (opcional)"),from:dateField("Inicio del período","2026-11-01"),to:dateField("Fin del período","2026-11-30"),account:advanced(field("Filtrar cuentas por prefijo",""))},action:"Revisar diario y calcular balance",run(v){
   const code=v.currency,start=day(v.from),end=day(v.to),digits=minorDigits(code);
   if(start>end)throw Error("El fin del período debe ser posterior al inicio.");
   const rows=records(v.ledger,["asiento","fecha","cuenta","concepto","debe","haber"],code).map(r=>{
     if(!r.asiento)throw Error("Falta el identificador de un asiento.");
     return {...r,date:day(r.fecha),debit:round(optional(r.debe,"Debe"),digits),credit:round(optional(r.haber,"Haber"),digits)};
   }).filter(r=>r.date<=end);
   const issues=[];
   for(const [id,lines] of by(rows,x=>x.asiento)){
     const delta=sum(lines.map(x=>x.debit.minus(x.credit)));
     if(!delta.isZero())issues.push([id,"Asiento descuadrado",display(delta,code)]);
     if(new Set(lines.map(x=>x.fecha)).size>1)issues.push([id,"Varias fechas para el mismo asiento",""]);
   }
   for(const [ref,lines] of by(rows.filter(r=>r.referencia),x=>x.referencia)){
     const ids=[...new Set(lines.map(x=>x.asiento))];
     if(ids.length>1)issues.push([ref,"Referencia repetida en varios asientos",ids.join(", ")]);
   }
   for(const row of rows){
     if(!row.cuenta)issues.push([row.asiento,"Cuenta ausente","Fila "+row.line]);
     if(row.debit.gt(0)&&row.credit.gt(0))issues.push([row.asiento,"Debe y Haber informados en la misma línea","Fila "+row.line]);
   }
   const filtered=rows.filter(x=>!v.account.trim()||x.cuenta.startsWith(v.account.trim()));
   const accounts=[...by(filtered,x=>x.cuenta||"(Sin cuenta)")].sort(([a],[b])=>a.localeCompare(b)).map(([account,group])=>{
     const initial=sum(group.filter(x=>x.date<start).map(x=>x.debit.minus(x.credit)));
     const rows=group.filter(x=>x.date>=start),debit=sum(rows.map(x=>x.debit)),credit=sum(rows.map(x=>x.credit));
     return [account,display(initial,code),display(debit,code),display(credit,code),display(initial.plus(debit).minus(credit),code)];
   });
   let balance=new Map();
   const journal=[...filtered].sort((a,b)=>a.date-b.date||a.line-b.line).flatMap(x=>{
     const running=(balance.get(x.cuenta)||zero).plus(x.debit).minus(x.credit);balance.set(x.cuenta,running);
     return x.date<start?[]:[[x.fecha,x.asiento,x.cuenta,x.concepto,display(x.debit,code),display(x.credit,code),display(running,code)]];
   });
   return report("Balance de comprobación",[["Cuentas visibles",accounts.length],["Asientos revisados",new Set(rows.map(x=>x.asiento)).size],["Incidencias",issues.length],["Debe menos Haber del conjunto",display(sum(rows.map(x=>x.debit.minus(x.credit))),code)]],
     [["Cuenta","Saldo inicial","Debe período","Haber período","Saldo final"],...accounts],
     {sections:[{title:"Incidencias",rows:[["Asiento o referencia","Incidencia","Detalle"],...issues]},{title:"Diario con saldos acumulados",rows:[["Fecha","Asiento","Cuenta","Concepto","Debe","Haber","Saldo acumulado"],...journal]}]});
 }}
};

