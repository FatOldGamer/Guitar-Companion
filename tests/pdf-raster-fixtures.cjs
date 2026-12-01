'use strict';
function vectorPdf(options=[]){
  const streams=Array.from({length:3},(_,index)=>{const item=options[index]||{};return `BT /F1 16 Tf ${item.x??15} ${item.y??60} Td (ORIGINAL-PAGE-${index+1}) Tj ET\n`;});
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R 5 0 R 7 0 R] /Count 3 >>'];
  for(let i=0;i<3;i++){const item=options[i]||{};objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [${(item.media||[0,0,300,150]).join(' ')}] ${item.crop?`/CropBox [${item.crop.join(' ')}]`:''} ${item.rotation?`/Rotate ${item.rotation}`:''} /Resources << /Font << /F1 9 0 R >> >> /Contents ${4+i*2} 0 R >>`,`<< /Length ${Buffer.byteLength(streams[i])} >>\nstream\n${streams[i]}endstream`);}
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  let text='%PDF-1.7\n',offsets=[0];for(const [index,object]of objects.entries()){offsets.push(Buffer.byteLength(text));text+=`${index+1} 0 obj\n${object}\nendobj\n`;}
  const start=Buffer.byteLength(text);text+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n${offsets.slice(1).map(offset=>String(offset).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return {bytes:new Uint8Array(Buffer.from(text)),streams};
}
module.exports={vectorPdf};
