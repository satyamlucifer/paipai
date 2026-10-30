import type { TextItem } from '../../src/imports/cas';

/** A plain PDF with each piece of text at its position (Helvetica, Latin-1 only), which pdf.js reads back piece by piece. */
export function textPdf(pages:TextItem[][]):Buffer{
  const objects:string[]=[],add=(o:string)=>objects.push(o),esc=(s:string)=>s.replace(/[\\()]/g,m=>'\\'+m);
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');add('');// 1 font, 2 page tree
  const kids=pages.map(items=>{
    const text=items.filter(i=>/^[\x20-\xff]*$/.test(i.str)).map(i=>`BT /F1 7 Tf ${i.x} ${i.y} Td (${esc(i.str)}) Tj ET`).join('\n');
    const content=add(`<< /Length ${Buffer.byteLength(text,'latin1')} >>\nstream\n${text}\nendstream`);
    return add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 1 0 R >> >> /Contents ${content} 0 R >>`);
  });
  objects[1]=`<< /Type /Pages /Kids [${kids.map(k=>`${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  const root=add('<< /Type /Catalog /Pages 2 0 R >>'),offsets:number[]=[];
  let pdf='%PDF-1.4\n';
  objects.forEach((o,i)=>{offsets.push(Buffer.byteLength(pdf,'latin1'));pdf+=`${i+1} 0 obj\n${o}\nendobj\n`;});
  const xref=Buffer.byteLength(pdf,'latin1');
  pdf+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n${offsets.map(o=>`${String(o).padStart(10,'0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length+1} /Root ${root} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf,'latin1');
}
