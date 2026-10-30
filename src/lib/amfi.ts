/** A mutual fund's latest NAV from AMFI's public NAVAll.txt. `nav` is in ten-thousandths of a rupee (4 decimals). */
export interface FundPrice {code:string;name:string;nav:number;date:string}

const MONTHS=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
function dateOf(text:string){
  const m=/^(\d{2})-([A-Za-z]{3})-(\d{4})$/.exec(text.trim()),month=m?MONTHS.indexOf(m[2].toLowerCase()):-1;
  return m&&month>=0?`${m[3]}-${String(month+1).padStart(2,'0')}-${m[1]}`:null;
}
function navOf(text:string){
  const m=/^(\d{1,9})(?:\.(\d{1,4}))?$/.exec(text.trim());
  return m?Number(m[1])*10000+Number((m[2]||'').padEnd(4,'0')):0;
}

/** Every priced scheme in the file, by scheme code. Columns are found by their header names: the file had 6 columns
 *  for years and has 8 now (Plan and Option were added). Category and AMC lines, and schemes without a price, are skipped.
 *  `isins`, when given, is filled with each ISIN's scheme code (growth/payout and reinvestment ISINs alike). */
export function parseNavAll(text:string,isins?:Map<string,string>):Map<string,FundPrice>{
  const lines=text.split(/\r?\n/),head=lines.findIndex(l=>l.startsWith('Scheme Code;'));
  if(head<0)throw new Error('This is not AMFI\'s NAV file.');
  const cols=lines[head].split(';').map(c=>c.trim().toLowerCase()),at=(name:string)=>cols.findIndex(c=>c.startsWith(name));
  const code=at('scheme code'),name=at('scheme name'),plan=at('plan'),option=at('option'),nav=at('net asset value'),date=at('date'),isinCols=[at('isin div payout'),at('isin div reinvestment')].filter(i=>i>=0);
  if([code,name,nav,date].some(i=>i<0))throw new Error('AMFI changed the NAV file\'s columns.');
  const out=new Map<string,FundPrice>();
  for(const line of lines.slice(head+1)){
    const f=line.split(';');if(f.length!==cols.length||!/^\d{1,8}$/.test(f[code].trim()))continue;
    const price=navOf(f[nav]),day=dateOf(f[date]);if(!price||!day)continue;
    const label=[f[name],plan>=0?f[plan]:'',option>=0?f[option]:''].map(s=>s.trim()).filter(Boolean).join(' · ');
    out.set(f[code].trim(),{code:f[code].trim(),name:label,nav:price,date:day});
    for(const i of isinCols){const isin=f[i].trim();if(isins&&/^IN[A-Z0-9]{10}$/.test(isin))isins.set(isin,f[code].trim());}
  }
  return out;
}

/** Schemes whose name contains every word typed, in file order (AMC by AMC). */
export function searchFunds(prices:Map<string,FundPrice>,query:string,limit=20):FundPrice[]{
  const words=query.toLowerCase().split(/\s+/).filter(Boolean),out:FundPrice[]=[];
  if(!words.length)return out;
  for(const p of prices.values()){const n=p.name.toLowerCase();if(words.every(w=>n.includes(w))){out.push(p);if(out.length>=limit)break;}}
  return out;
}
