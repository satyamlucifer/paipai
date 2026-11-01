import type { FxAmount } from './currency';
export type Kind = 'expense' | 'income' | 'savings' | 'transfer' | 'deposit' | 'card_payment' | 'settle_up' | 'refund';
export interface Category {name: string; group: string; monthly_budget_paise: number; kind: string; legacy_names: string[]}
export interface Transaction {
  id: string; date: string; description: string; kind: Kind; category: string | null; group: string | null;
  amount: number; share: number; splitCount: number; oneTime: boolean; needsReview: boolean;
  account: string; destination: string; person: string | null; note: string; source: string;
  confidence: string; lateNight: boolean; fee: number; paidVia: string; deleted?: boolean;
  reviewReasons: string[];
  item?:string; updatedAt?:number; location?:string; tags?:string[]; scope?:'personal'|'business'; incomeStream?:string; essential?:boolean; captureId?:string;
  /** Who shares a split entry with you, one name per other share (splitCount-1 names). */
  splitWith?:string[];
  /** Stable key for the other side of an SMS payment: its UPI ID when the message has one, else its name in lower case. */
  payeeId?:string;
  /** Bank reference retained as evidence; never sufficient alone to merge payments. */
  bankReference?:string;
  /** Entries the user said are different payments, so they are never offered as duplicates again. */
  keepSeparate?:string[];
  /** Original payment and locked conversion into the canonical INR ledger. */
  fx?:FxAmount;
}
export interface Posting {account: string; amount: number; category?: string; group?: string}
export const defaultAccounts = ['Bank account','Cash','UPI Lite','Credit card','Unspecified payment account'];
/** Everyone you have split with or settled up with, in order of first appearance. */
export function peopleOf(transactions: Transaction[]): string[] {
  const names = new Set<string>();
  for (const t of [...transactions].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id))) {
    if (t.deleted) continue;
    for (const name of [t.person,...(t.splitWith||[])]) if (name) names.add(name);
  }
  return [...names];
}
export const currency = (n: number, decimals = 2) => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:decimals,maximumFractionDigits:decimals}).format(n/100);
export const istToday = () => new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Kolkata', year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());

export function parseMoney(input: string): number {
  const text = input.trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{1,2})?$/.test(text)) throw new Error('Enter a positive rupee amount with at most two decimal places.');
  const [whole, fraction=''] = text.replaceAll(',','').split('.');
  const amount = BigInt(whole)*100n + BigInt(fraction.padEnd(2,'0'));
  if (amount > 100_000_000_000n) throw new Error('Amount is too large.');
  return Number(amount);
}

export function splitAmount(total: number, weights: number[], payer=0): number[] {
  if (!Number.isSafeInteger(total) || total < 0 || !weights.length || !weights.every(w=>Number.isSafeInteger(w)&&w>0) || payer<0 || payer>=weights.length) throw new Error('Invalid split.');
  const sum = weights.reduce((n,w)=>n+BigInt(w),0n);
  const parts = weights.map(w=>Number(BigInt(total)*BigInt(w)/sum));
  parts[payer] += total-parts.reduce((n,w)=>n+w,0);
  return parts;
}

export function postingsFor(t: Transaction): Posting[] {
  const money = (account:string,amount:number):Posting=>({account,amount});
  const source = 'account:'+t.account;
  if (t.kind==='income') return [money(source,t.amount),money('income:'+(t.category||'Unverified receipt'),-t.amount)];
  if (t.kind==='settle_up') return [money(source,t.amount),money('person:'+(t.person||'Unassigned'),-t.amount)];
  if (t.kind==='transfer' || t.kind==='card_payment') return [money(source,-t.amount),money('account:'+t.destination,t.amount)];
  if (t.kind==='savings') return [money(source,-t.amount),{account:'savings:'+t.category,amount:t.amount,category:t.category||'(unclassified)',group:'Savings'}];
  const sign = t.kind==='refund'?-1:1;
  const entries:Posting[] = [money(source,-sign*t.amount)];
  if (t.kind==='deposit') entries.push(money('asset:Deposit',t.share));
  else entries.push({account:'expense:'+(t.category||'(unclassified)'),amount:sign*t.share,category:t.category||'(unclassified)',group:t.group||'Unclassified'});
  if (t.splitCount>1) {
    const remainder = t.amount-t.share;
    const parts = splitAmount(remainder,Array(t.splitCount-1).fill(1));
    parts.forEach((part,i)=>entries.push(money('person:'+(t.splitWith?.[i]||`Person ${i+2}`),sign*part)));
  }
  if (entries.reduce((n,p)=>n+p.amount,0)!==0) throw new Error('Unbalanced transaction. Check the split.');
  return entries;
}

export function summarize(transactions: Transaction[], categories: Category[], month: string) {
  const ts = transactions.filter(t=>!t.deleted && (t.scope||'personal')==='personal' && t.date.startsWith(month));
  let spent=0,oneTime=0,everyday=0,familyRecurring=0,unclassified=0,commitments=0,savings=0;
  let fronted=0,received=0,depositShare=0,cardSpend=0,emi=0;
  const categoryTotals:Record<string,number>={};
  const groups:Record<string,number>={};
  const daily:Record<string,number>={};
  const people:Record<string,number>={};
  for (const t of ts) {
    const entries = postingsFor(t);
    for (const p of entries) {
      if (p.category) {categoryTotals[p.category]=(categoryTotals[p.category]||0)+p.amount;groups[p.group!]=(groups[p.group!]||0)+p.amount;}
      if (p.account.startsWith('person:')) {
        const name=p.account.slice(7); people[name]=(people[name]||0)+p.amount;
        if(t.kind==='settle_up') received-=p.amount;else fronted+=p.amount;
      }
      if (p.account==='asset:Deposit') depositShare+=p.amount;
    }
    const personal = entries.filter(p=>p.account.startsWith('expense:')).reduce((n,p)=>n+p.amount,0);
    if (t.kind==='expense'||t.kind==='refund') {
      if (t.group==='Commitments') commitments+=personal;
      else {
        spent+=personal; daily[t.date]=(daily[t.date]||0)+personal;
        if(t.oneTime) oneTime+=personal;
        if(t.group==='Everyday'&&!t.oneTime) everyday+=personal;
        if(t.group==='Family'&&!t.oneTime) familyRecurring+=personal;
        if(!t.category) unclassified+=personal;
      }
      const signedAmount=t.kind==='refund'?-t.amount:t.amount;
      if (t.paidVia.toLowerCase().includes('emi')) emi+=signedAmount;
      else if (/credit card|^card/i.test(t.paidVia)) cardSpend+=signedAmount;
    }
    if(t.kind==='savings') savings+=t.amount;
  }
  const budgets=categories.filter(c=>c.group!=='Income').map(c=>({...c,actual:categoryTotals[c.name]||0}));
  return {spent,oneTime,everyday,familyRecurring,unclassified,commitments,savings,categoryTotals,groups,daily,budgets,
    count:ts.length,reviewCount:ts.filter(t=>t.needsReview).length,
    shared:{fronted,received,net:fronted-received,depositShare,people},
    cardSpend,emi,
    fees:ts.reduce((n,t)=>n+t.fee,0),lateNight:ts.filter(t=>t.lateNight&&t.kind==='expense').reduce((n,t)=>n+t.share,0),
    lastDate:ts.map(t=>t.date).sort().at(-1)||null};
}
