import type { TextItem } from '@/imports/cas';
import { pageItems } from '@/imports/pdf-items';

/** Reads a PDF's text on this device with pdf.js, loaded only when needed: the file never leaves the phone or browser.
 *  Importing pdf.js's worker module makes it run on this page, so neither the web app nor the Android bundle has to host a worker file. */
export async function readPdf(data:ArrayBuffer,password?:string,onPage?:(done:number,total:number)=>void):Promise<TextItem[][]>{
  const [pdfjs]=await Promise.all([import('pdfjs-dist'),import('pdfjs-dist/build/pdf.worker.mjs')]);
  const task=pdfjs.getDocument({data:new Uint8Array(data),password,useSystemFonts:true});
  // Between pages, let the screen update so the progress shows.
  try{return await pageItems(await task.promise,(done,total)=>onPage?.(done,total));}
  catch(e){
    const name=(e as {name?:string}).name;
    if(name==='PasswordException')throw new Error(password?'That password didn’t open the PDF.':'This PDF has a password.');
    if(name==='InvalidPDFException')throw new Error('That file isn’t a readable PDF.');
    throw e;
  }finally{await task.destroy();}
}
