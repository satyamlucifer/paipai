import type { Transaction } from './ledger';

export interface DuplicatePair {key:string;a:Transaction;b:Transaction}
const DAY=864e5;
const inward=(t:Transaction)=>['income','refund','settle_up'].includes(t.kind);
/** How an entry arrived: from a bank SMS, from a statement row, or typed in. */
const channel=(t:Transaction)=>t.captureId?'sms':t.source==='statement'?'statement':'manual';
const same=(s:string)=>s.trim().toLowerCase().replace(/\s+/g,' ');

/** Entries that may be one payment recorded twice: same account, direction and amount, at most a day apart, arriving
 *  through different channels, or typed in twice on the same day with the same description. Two bank alerts or two
 *  statement rows are two payments. Different bank references or payees prove they differ, and pairs the user kept
 *  apart stay apart. */
export function possibleDuplicates(transactions:Transaction[]):DuplicatePair[]{
  const live=transactions.filter(t=>!t.deleted).sort((x,y)=>x.date.localeCompare(y.date)||x.id.localeCompare(y.id));
  const pairs:DuplicatePair[]=[];
  for(let i=0;i<live.length;i++)for(let j=i+1;j<live.length;j++){
    const a=live[i],b=live[j];
    if(Date.parse(b.date)-Date.parse(a.date)>DAY)break;
    if(a.id===b.id||a.amount!==b.amount||a.account!==b.account||inward(a)!==inward(b))continue;
    const from=channel(a);
    const sameEvidence=!!a.captureId&&a.captureId===b.captureId||!!a.bankReference&&a.bankReference===b.bankReference;
    if(!sameEvidence&&from===channel(b)&&!(from==='manual'&&a.date===b.date&&same(a.description)===same(b.description)))continue;
    if(a.bankReference&&b.bankReference&&a.bankReference!==b.bankReference)continue;
    if(a.payeeId&&b.payeeId&&a.payeeId!==b.payeeId)continue;
    if(a.keepSeparate?.includes(b.id)||b.keepSeparate?.includes(a.id))continue;
    pairs.push({key:`${a.id}|${b.id}`,a,b});
  }
  return pairs;
}

/** The entry to keep by default: the one you put more into (splits, typed by you, tags, a category). */
export function preferredKeep(a:Transaction,b:Transaction):Transaction{
  const score=(t:Transaction)=>(t.splitCount>1?8:0)+(channel(t)==='manual'?4:0)+(t.tags?.length?2:0)+(t.category?1:0);
  return score(b)>score(a)?b:a;
}
