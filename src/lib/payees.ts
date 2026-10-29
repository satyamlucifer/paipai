import { confidentTop, rankCategories } from './categorize';
import type { Category, Kind, Transaction } from './ledger';

/* Learned payees. Your own past choice for a UPI ID or payee name always comes first; a community suggestion
 * (what other PaiPai users who opted in agree a UPI ID is) only fills in a payee you have never categorised. */
const VPA=/(?<![\w.@/-])([a-z0-9][a-z0-9._-]{1,255}@[a-z][a-z0-9]{1,63})(?![\w@/-]|\.[a-z0-9])/i;
export const isVpa=(id:string)=>VPA.test(id)&&VPA.exec(id)![1].length===id.length;
/** The first UPI ID in a message. An email address (a dot after the @ part) or a link is not one. */
export function vpaIn(text:string):string|null{
  const m=VPA.exec(text.replace(/\bhttps?:\/\/\S+/gi,' '));return m?m[1].toLowerCase():null;
}
/** The key that ties payments to the same payee: the UPI ID when known, else the name in lower case. */
export const payeeKey=(vpa:string|null,name:string)=>vpa?vpa.toLowerCase():name.toLowerCase().replace(/\s+/g,' ').trim();

export interface Remembered {description:string;category:string|null;tags:string[];item:string;kind:Kind}
/** What you chose the last time you saved or edited an entry for this payee. */
export function remembered(id:string,transactions:Transaction[]):Remembered|null{
  if(!id)return null;
  let best:Transaction|undefined;
  for(const t of transactions){
    if(t.deleted||t.payeeId!==id)continue;
    if(!best||(t.updatedAt||0)>(best.updatedAt||0)||(t.updatedAt||0)===(best.updatedAt||0)&&t.date>best.date)best=t;
  }
  return best?{description:best.description,category:best.category,tags:best.tags||[],item:best.item||'',kind:best.kind}:null;
}

/** Tags fit to share: short words about the place, never numbers, contacts or links. */
export function cleanTags(tags:string[]):string[]{
  const out=new Set<string>();
  for(const raw of tags){
    const t=raw.toLowerCase().replace(/\s+/g,' ').trim();
    if(t.length>=2&&t.length<=24&&/^[\p{L}\p{N} &'-]+$/u.test(t)&&!/\d{4,}/.test(t))out.add(t);
    if(out.size===6)break;
  }
  return [...out];
}

export interface CommunityHint {category:string;group:string;tags:string[];users:number}
/** The suggested category in your own list: the same name, else your category that best fits its words. */
export function hintCategory(hint:CommunityHint,categories:Category[],kind:string):string|null{
  const fits=categories.filter(c=>c.kind===(kind==='refund'?'expense':kind));
  const same=fits.find(c=>c.name.toLowerCase()===hint.category.toLowerCase());if(same)return same.name;
  return confidentTop(rankCategories(`${hint.category} ${hint.tags.join(' ')}`,kind,fits,[]))??null;
}
