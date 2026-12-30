let ready;
async function load(){
 if(!ready)ready=Promise.all([
  new Promise((resolve,reject)=>{
   const js=document.createElement('script');js.src='/vendor/pdfkit.standalone.js';
   js.onload=resolve;js.onerror=reject;document.head.append(js);
  }),
  ...[400,700].map(async w=>{
   const r=await fetch('/fonts/InterTight-'+w+'.ttf');
   if(!r.ok)throw Error('font');
   return new Uint8Array(await r.arrayBuffer());
  })
 ]).catch(e=>{ready=null;throw e});
 return ready;
}
export async function cardPDF(data){
 const [,regular,bold]=await load();
 const doc=new window.PDFDocument({size:'A4',margin:52,font:null,info:{Title:'SmartAIR'}});
 const parts=[];
 const result=new Promise((resolve,reject)=>{
  doc.on('data',part=>parts.push(new Uint8Array(part)));
  doc.on('end',()=>resolve(new Blob(parts,{type:'application/pdf'})));
  doc.on('error',reject);
 });
 doc.registerFont('body',regular);doc.registerFont('title',bold);
 data.blocks.forEach(([title,...lines],i)=>{
  if(doc.y>695)doc.addPage();
  if(i)doc.moveDown(0.8);
  doc.font('title').fontSize(i?16:23).fillColor(i?'#ac3915':'#342634').text(title,{paragraphGap:10});
  doc.font('body').fontSize(12).fillColor('#271f23');
  for(const line of lines)doc.text(line,{lineGap:3,paragraphGap:5});
 });
 doc.end();return result;
}
