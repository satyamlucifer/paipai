import { z } from 'zod';
import { parseMoney, type Transaction } from '../lib/ledger';
import { textFingerprint } from '../capture/sms';
import type { Snapshot } from '../lib/mobile-store';

export type Columns={date:number;description:number;debit:number;credit:number;reference:number};
export type DateFormat='ISO'|'DMY'|'MDY';
export interface StatementRow {key:string;line:number;date:string;description:string;amount:number;direction:'debit'|'credit';account:string;reference:string}
export const statementRowSchema=z.object({key:z.string().regex(/^[0-9a-f]{16}$/),line:z.number().int().positive(),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),description:z.string().min(1).max(240),amount:z.number().int().positive().max(100_000_000_000),direction:z.enum(['debit','credit']),account:z.string().trim().min(1).max(100),reference:z.string().max(120)});

/** Small, bounded RFC-style CSV reader. Quoted commas/newlines and escaped quotes are supported. */
export function readCsv(text:string):string[][] {
  if(text.length>1_000_000)throw new Error('Choose a CSV under 1 MB.');
  text=text.replace(/^\uFEFF/,'');
  const rows:string[][]=[];let row:string[]=[],cell='',quoted=false,closed=false;
  const endCell=()=>{row.push(cell.trim());cell='';closed=false;};
  const endRow=()=>{endCell();if(row.some(Boolean))rows.push(row);row=[];if(rows.length>501)throw new Error('Import up to 500 rows at a time.');};
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=c;continue;}
    if(c===',')endCell();else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;endRow();}
    else if(c==='"'&&!cell&&!closed)quoted=true;
    else if(closed){if(!/\s/.test(c))throw new Error('Unexpected text after a quoted CSV cell.');}
    else if(c==='"')throw new Error('Quotes inside a CSV cell must be escaped.');else cell+=c;
  }
  if(quoted)throw new Error('The CSV has an unclosed quote.');
  if(cell||row.length||closed)endRow();
  if(rows.length<2)throw new Error('Include a header and at least one transaction.');
  if(rows.some(r=>r.length!==rows[0].length))throw new Error('CSV rows have different numbers of columns. Check commas and quotes.');
  return rows;
}
function dateOf(value:string,format:DateFormat):string {
  let parts:string[];
  if(format==='ISO'){if(!/^\d{4}-\d{2}-\d{2}$/.test(value))throw new Error('Use YYYY-MM-DD dates or choose another date format.');parts=value.split('-');}
  else{if(!/^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/.test(value))throw new Error('Use day/month/year or month/day/year with a four-digit year.');const [a,b,y]=value.split(/[-/]/);parts=[y,format==='DMY'?b:a,format==='DMY'?a:b];}
  const date=[parts[0],parts[1].padStart(2,'0'),parts[2].padStart(2,'0')].join('-'),d=new Date(date+'T12:00:00Z');
  if(isNaN(d.getTime())||d.toISOString().slice(0,10)!==date)throw new Error('Invalid calendar date.');return date;
}
export function parseStatement(text:string,columns:Columns,account:string,format:DateFormat):StatementRow[]{
  const rows=readCsv(text),width=rows[0].length,required=[columns.date,columns.description,columns.debit,columns.credit];
  if(!account.trim())throw new Error('Choose the account this statement belongs to.');
  if(required.some(i=>!Number.isInteger(i)||i<0||i>=width)||new Set(required).size!==4)throw new Error('Map Date, Description, Debit and Credit to different columns.');
  if(columns.reference!==-1&&(!Number.isInteger(columns.reference)||columns.reference<0||columns.reference>=width||required.includes(columns.reference)))throw new Error('Reference needs its own column, or choose None.');
  // Includes all file contents: only an exact file replay is automatically ignored. Overlapping files require review.
  const fileKey=textFingerprint(JSON.stringify([rows,account.trim(),columns,format]));
  return rows.slice(1).map((r,i)=>{
    try{
      const debit=r[columns.debit]?parseMoney(r[columns.debit]):0,credit=r[columns.credit]?parseMoney(r[columns.credit]):0;
      if((debit>0)===(credit>0))throw new Error('Exactly one of Debit or Credit must be greater than zero.');
      return statementRowSchema.parse({key:textFingerprint(`${fileKey}:${i}`),line:i+2,date:dateOf(r[columns.date],format),description:r[columns.description],amount:debit||credit,direction:debit?'debit':'credit',account:account.trim(),reference:columns.reference<0?'':r[columns.reference].trim().toUpperCase()});
    }catch(e){throw new Error(`Row ${i+2}: ${e instanceof z.ZodError?'Check the description, account and reference lengths.':(e as Error).message}`);}
  });
}
const inward=(t:Transaction)=>['income','refund','settle_up'].includes(t.kind);
/** Bank reference numbers in a description: 9 to 18 digits standing alone, as in bank alerts. */
export const referencesIn=(text:string)=>[...text.matchAll(/(?<!\d)\d{9,18}(?!\d)/g)].map(m=>m[0]);
const sameReference=(row:StatementRow,t:Transaction)=>!!t.bankReference&&(t.bankReference===row.reference||referencesIn(row.description).includes(t.bankReference));
/** Suggestions never suppress an entry. Same amount/time alone is deliberately insufficient for automatic merging, and a
 *  different reference in the Reference column proves a different payment. */
export function statementMatches(row:StatementRow,data:Snapshot):Transaction[]{
  return data.transactions.filter(t=>!t.deleted&&t.amount===row.amount&&
    ((t.account===row.account&&inward(t)===(row.direction==='credit'))||(['transfer','card_payment'].includes(t.kind)&&t.destination===row.account&&row.direction==='credit'))&&
    Math.abs(Date.parse(t.date)-Date.parse(row.date))<=3*864e5&&!(row.reference&&t.bankReference&&t.bankReference!==row.reference))
    .sort((a,b)=>Number(sameReference(row,b))-Number(sameReference(row,a))||a.id.localeCompare(b.id));
}
/** Possible matches start as Skip so nothing counts twice by accident; the same bank reference starts as Link. */
export function suggestedDecision(row:StatementRow,matches:Transaction[]):{decision:'add'|'link'|'skip';matchId:string}{
  const top=matches[0];
  return {decision:!top?'add':sameReference(row,top)?'link':'skip',matchId:top?.id||''};
}
