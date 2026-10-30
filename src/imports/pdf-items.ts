import type { TextItem } from './cas';

/** Minimal shape of a pdf.js document, so this works with the browser build and Node's legacy build alike. */
interface PdfDocument {numPages:number;getPage:(n:number)=>Promise<{getTextContent:()=>Promise<{items:unknown[]}>}>}

/** Every page's text pieces at their positions (x from the left, y up from the bottom). `onPage` hears after each page. */
export async function pageItems(doc:PdfDocument,onPage?:(done:number,total:number)=>void):Promise<TextItem[][]>{
  const pages:TextItem[][]=[];
  for(let n=1;n<=doc.numPages;n++){
    const {items}=await (await doc.getPage(n)).getTextContent();
    pages.push(items.flatMap(i=>{const t=i as {str?:string;transform?:number[]};return t.str&&t.transform?[{str:t.str,x:t.transform[4],y:t.transform[5]}]:[];}));
    onPage?.(n,doc.numPages);
  }
  return pages;
}
