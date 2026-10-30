import { currency } from '../lib/ledger';

// CDSL's Consolidated Account Statement (CAS), read from the text pdf.js finds on each page. The layout comes from a real
// statement, inspected with names and numbers masked: a holdings table per demat account ("DP Name … BO ID"), each closed
// by "Portfolio Value ₹ X as on", then a mutual fund folio table closed by "Grand Total". Security names wrap onto lines
// above and below their ISIN. Transaction lists and the "(Other Details)" table also carry ISINs and are skipped.

/** One piece of text on a page: pdf.js coordinates, x from the left and y up from the bottom. */
export interface TextItem {str:string;x:number;y:number}
/** A holding. quantity: thousandths of a unit; price: ten-thousandths of a rupee (as AMFI NAVs); value, invested: paise.
 *  `key` groups what one statement replaces: a demat account, or all mutual fund folios. */
export interface CasHolding {key:string;account:string;isin:string;name:string;quantity:number;price:number;value:number;invested?:number}
export interface CasStatement {
  depository:'CDSL';asOf:string;holdings:CasHolding[];
  /** Every account in the statement, also those with nothing left, with the total it states and the total read. */
  accounts:{key:string;stated:number|null;read:number}[];
  total:{stated:number|null;read:number};warnings:string[];
}

const ISIN=/^IN[A-Z0-9]{10}$/,NUMBER=/^(?:--|-?[\d,]*\.?\d+)$/,DECIMAL=/^-?[\d,]*\.\d+$/,HINDI=/[ऀ-ॿ�]/;
const FOLIOS='Mutual fund folios',NEAR=16;
const iso=(d:string)=>`${d.slice(6,10)}-${d.slice(3,5)}-${d.slice(0,2)}`;

/** "1,23,456.789" as a whole number with `places` decimals, rounded half up. "--" is 0. */
function fixed(text:string,places:number){
  if(text==='--')return 0;
  const [whole,frac='']=text.replace(/[-,]/g,'').split('.'),up=Number(frac[places]||0)>=5?1:0;
  return (text.startsWith('-')?-1:1)*(Number((whole||'0')+frac.padEnd(places,'0').slice(0,places))+up);
}

/** A share's name without CDSL's share-class tail: "BETA BANK LIMITED#NEW EQUITY SHARES WITH FACE VALUE RS. 2/-" → "BETA BANK LIMITED". */
export const shortName=(name:string)=>name.split(/\s*(?:#| - |\bEQUITY SHARES\b)\s*/)[0]||name;

type Line={page:number;y:number;items:TextItem[];text:string};
/** Text pieces sharing a baseline become one line, top to bottom and page by page. */
function linesOf(pages:TextItem[][]):Line[]{
  return pages.flatMap((items,page)=>{
    const lines:Line[]=[];
    for(const it of items.filter(i=>i.str.trim()).sort((a,b)=>b.y-a.y||a.x-b.x)){
      const last=lines.at(-1);
      if(last&&Math.abs(last.y-it.y)<=1.5)last.items.push(it);else lines.push({page,y:it.y,items:[it],text:''});
    }
    for(const l of lines){l.items.sort((a,b)=>a.x-b.x);l.text=l.items.map(i=>i.str.trim()).join(' ');}
    return lines;
  });
}

type Row=CasHolding&{page:number;y:number;block:number;parts:{y:number;x:number;text:string}[]};
/** Where a security's name sits: right of the footnote marks in a demat table, the first column in the folio table. */
const inNameColumn=(section:string,i:TextItem)=>!HINDI.test(i.str)&&(section==='holdings'?i.x>=90&&i.x<245&&!/^(Security|ISIN)$/.test(i.str.trim()):i.x<85&&!/^Scheme Name$/.test(i.str.trim()));

export function parseCas(pages:TextItem[][]):CasStatement{
  const lines=linesOf(pages),all=lines.map(l=>l.text).join(' ');
  if(/National Securities Depository/i.test(all)&&!/Central Depository Services/i.test(all))throw new Error('This is an NSDL statement. PaiPai reads CDSL statements so far; NSDL needs a sample to support.');
  if(!/Central Depository Services/i.test(all)||!/CONSOLIDATED ACCOUNT STATEMENT/i.test(all))throw new Error('This doesn’t look like a CDSL Consolidated Account Statement (CAS).');
  const rows:Row[]=[],loose:{page:number;y:number;x:number;text:string;block:number}[]=[],warnings:string[]=[];
  const accounts=new Map<string,{key:string;stated:number|null;read:number}>(),open=(key:string)=>accounts.get(key)??accounts.set(key,{key,stated:null,read:0}).get(key)!;
  let section:'none'|'holdings'|'other'|'transactions'|'folios'='none',key='',asOf='',stated:number|null=null,block=0,m:RegExpExecArray|null;
  for(const line of lines){
    const t=line.text;
    if(/Total Portfolio Value/i.test(t)){
      const n=line.items.filter(i=>DECIMAL.test(i.str.trim())).at(-1);if(stated===null&&n)stated=fixed(n.str.trim(),2);continue;
    }
    if(/\bDP Name\b/.test(t)&&/\bBO ID\b/.test(t)){
      const bo=line.items.find(i=>/^\d{16}$/.test(i.str.trim()))?.str.trim(),dp=line.items.find(i=>i.x>50&&i.x<390&&/[A-Z]{2}/.test(i.str)&&!HINDI.test(i.str))?.str.trim();
      if(bo&&dp){key=`${dp} ••${bo.slice(-4)}`;open(key);}
      section='none';continue;
    }
    if((m=/HOLDING STATEMENT AS ON (\d{2}-\d{2}-\d{4})/i.exec(t))){section=/Other Details/i.test(t)?'other':'holdings';asOf||=iso(m[1]);block++;continue;}
    if(/STATEMENT OF TRANSACTIONS/i.test(t)){section='transactions';continue;}
    if((m=/MUTUAL FUND UNITS HELD AS ON (\d{2}-\d{2}-\d{4})/i.exec(t))){section='folios';key=FOLIOS;open(key);asOf||=iso(m[1]);block++;continue;}
    if(section==='folios'&&/^Grand Total\b/i.test(t)){
      const nums=line.items.filter(i=>DECIMAL.test(i.str.trim()));if(nums.length)open(FOLIOS).stated=fixed(nums[Math.min(1,nums.length-1)].str.trim(),2);
      section='none';continue;
    }
    if((m=/Portfolio Value\D*([\d,]+\.\d+)\s+as on/i.exec(t))){if(key&&key!==FOLIOS)open(key).stated=fixed(m[1],2);section='none';continue;}
    if(section!=='holdings'&&section!=='folios')continue;
    const isin=line.items.find(i=>ISIN.test(i.str.trim())&&(section==='folios'||i.x<60));
    if(!isin){for(const i of line.items)if(inNameColumn(section,i))loose.push({page:line.page,y:line.y,x:i.x,text:i.str.trim(),block});continue;}
    const after=line.items.filter(i=>i.x>isin.x).map(i=>i.str.trim()),base={key,isin:isin.str.trim(),page:line.page,y:line.y,block,
      parts:line.items.filter(i=>inNameColumn(section,i)).map(i=>({y:line.y,x:i.x,text:i.str.trim()}))};
    if(section==='holdings'){
      // Current, frozen, pledged, pledge set-up and free balances, then market price and value.
      const nums=after.filter(n=>NUMBER.test(n));
      if(nums.length<7){warnings.push(`Skipped a row for ${base.isin}: its columns didn’t read cleanly.`);continue;}
      const [current,,,,,price,value]=nums.slice(-7);
      rows.push({...base,account:key,name:'',quantity:fixed(current,3),price:fixed(price,4),value:fixed(value,2)});
    }else{
      // Folio, then closing units, NAV, amount invested and valuation (expense ratios and gains follow).
      const folio=after.find(n=>/^\d[\d/]*$/.test(n))||'',dec=after.filter(n=>DECIMAL.test(n));
      if(dec.length<4){warnings.push(`Skipped a folio row for ${base.isin}: its columns didn’t read cleanly.`);continue;}
      const [units,nav,invested,valuation]=dec;
      rows.push({...base,account:`Folio ••${folio.slice(-4)}`,name:'',quantity:fixed(units,3),price:fixed(nav,4),value:fixed(valuation,2),invested:fixed(invested,2)});
    }
  }
  if(!asOf)throw new Error('Couldn’t find the statement date in this CAS.');
  // Wrapped name lines belong to the nearest row of the same table on the same page.
  for(const f of loose){
    let best:Row|undefined;
    for(const r of rows)if(r.page===f.page&&r.block===f.block&&Math.abs(r.y-f.y)<=NEAR&&(!best||Math.abs(r.y-f.y)<Math.abs(best.y-f.y)))best=r;
    best?.parts.push({y:f.y,x:f.x,text:f.text});
  }
  const holdings=rows.map(r=>{
    const name=r.parts.sort((a,b)=>b.y-a.y||a.x-b.x).map(p=>p.text).join(' ').replace(/\s+/g,' ').trim();
    open(r.key).read+=r.value;
    const h:CasHolding={key:r.key,account:r.account,isin:r.isin,name:r.key===FOLIOS?name.replace(/^[A-Z0-9]{2,10} - /,''):name,quantity:r.quantity,price:r.price,value:r.value};
    if(r.invested!==undefined)h.invested=r.invested;
    return h;
  });
  const read=holdings.reduce((n,h)=>n+h.value,0);
  for(const a of accounts.values())if(a.stated!==null&&a.stated!==a.read)warnings.push(`${a.key}: the statement says ${currency(a.stated)}, PaiPai read ${currency(a.read)}.`);
  if(stated!==null&&stated!==read)warnings.push(`The statement’s total is ${currency(stated)}, PaiPai read ${currency(read)}.`);
  return {depository:'CDSL',asOf,holdings,accounts:[...accounts.values()],total:{stated,read},warnings};
}
