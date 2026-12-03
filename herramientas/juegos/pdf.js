import {PDFDocument,StandardFonts,rgb} from "pdf-lib";
function plain(text){return String(text??"").replace(/[^\x20-\x7e\xa0-\xff€]/g,"?");}
function wrap(text,font,size,width){
  const result=[];let line="";
  for(const word of plain(text).split(/\s+/)){
    const fragments=[];
    let part="";
    for(const c of word){if(font.widthOfTextAtSize(part+c,size)>width){fragments.push(part);part="";}part+=c;}
    fragments.push(part);
    for(const fragment of fragments){
      const combined=line?line+" "+fragment:fragment;
      if(line&&font.widthOfTextAtSize(combined,size)>width){result.push(line);line=fragment;}else line=combined;
    }
  }
  return [...result,line];
}
export async function sheetPDF(title,blocks){
  const doc=await PDFDocument.create(),font=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
  let page,y;
  function start(){
    page=doc.addPage([595,842]);y=803;
    page.drawText(plain("SILENOS · "+title),{x:36,y,size:12,font:bold,color:rgb(.14,.28,.62),maxWidth:510});
    y-=31;
  }
  start();
  for(const block of blocks){
    if(block.page&&y<765)start();
    for(const item of block.lines){
      for(const line of wrap(item.text??item,item.bold?bold:font,item.size||10,517)){
        if(y<48)start();
        page.drawText(line,{x:38,y,size:item.size||10,font:item.bold?bold:font});
        y-=item.size?item.size+5:15;
      }
    }
    y-=8;
  }
  return doc.save();
}
export async function bingoPDF(cards,entries,n,pattern){
  const doc=await PDFDocument.create(),font=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
  const size=496/n;
  cards.forEach((card,index)=>{
    const page=doc.addPage([595,842]);
    page.drawText("SILENOS · Cartón "+(index+1),{x:49,y:790,size:18,font:bold,color:rgb(.14,.28,.62)});
    page.drawText(plain("Victoria: "+pattern),{x:49,y:754,size:11,font});
    card.forEach((entry,i)=>{
      const x=49+(i%n)*size,y=718-(Math.floor(i/n)+1)*size;
      page.drawRectangle({x,y,width:size,height:size,borderWidth:.8,borderColor:rgb(.36,.44,.60)});
      wrap(entry,font,9,size-13).slice(0,Math.floor((size-12)/12)).forEach((line,j)=>page.drawText(line,{x:x+6,y:y+size-17-j*12,size:9,font}));
    });
  });
  const control=doc.addPage([595,842]);
  control.drawText("Hoja de control · orden de llamada",{x:38,y:795,size:16,font:bold});
  entries.forEach((entry,i)=>{
    const x=38+Math.floor(i/35)*259,y=765-(i%35)*20;
    control.drawText(wrap((i+1)+". "+entry,font,9,249)[0],{x,y,size:9,font});
  });
  return doc.save();
}

