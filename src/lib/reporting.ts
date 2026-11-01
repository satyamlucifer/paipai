import { convertMinor, foreignShare, invertRate, minorText, rateKey, today, type RateQuote } from './currency';
import { defaultPreferences, preferencesSchema, type Preferences } from './preferences';
import { recurringPayments } from './recurring';
import { defaultPersonal } from './personal';
import { splitAmount, type Transaction } from './ledger';
import type { Snapshot } from './mobile-store';

type Rates=Preferences['rates'];
export function missingReportingDates(s:Snapshot,code=s.preferences?.baseCurrency||'INR'){
  if(code==='INR')return [];
  return [...new Set(s.transactions.filter(t=>!(t.fx?.currency===code&&!t.fee)&&!s.preferences?.rates[rateKey('INR',code,t.date)]).map(t=>t.date))];
}
/** INR remains the canonical accounting unit. This pure view uses saved historical rates for reporting only. */
export function reportingView(s:Snapshot):{snapshot:Snapshot;missing:string[]}{
  const p=s.preferences||defaultPreferences(),code=p.baseCurrency;if(code==='INR')return {snapshot:s,missing:[]};
  const missing=missingReportingDates(s),convert=(n:number,q?:RateQuote)=>q?convertMinor(Math.abs(n),'INR',code,q.rate)*Math.sign(n):0;
  const transactions=s.transactions.flatMap(t=>{
    const q=p.rates[rateKey('INR',code,t.date)];if(!q&&(t.fx?.currency!==code||t.fee>0))return [];
    const amount=t.fx?.currency===code?t.fx.minor:convert(t.amount,q),share=t.fx?foreignShare(amount,t.fx.minor,t.splitCount):t.splitCount>1?splitAmount(amount,Array(t.splitCount).fill(1))[0]:amount;
    return [{...t,amount,share,fee:convert(t.fee,q)}];
  });
  const budget=(n:number)=>convert(n,p.budgetQuote),personal=structuredClone(s.personal||defaultPersonal());
  for(const key of ['income','goal','ceiling','rd','sip'] as const)personal.plan[key]=budget(personal.plan[key]);
  for(const b of Object.values(personal.monthBudgets))for(const key of Object.keys(b))b[key]=budget(b[key]);
  const analysis=structuredClone(s.analysis);
  for(const m of Object.values(analysis.months)){
    m.recorded_paise=budget(m.recorded_paise);m.consumption_paise=budget(m.consumption_paise);
    for(const values of [m.groups,m.categories])for(const key of Object.keys(values))values[key]=budget(values[key]);
  }
  return {missing,snapshot:{...s,transactions,personal,analysis,categories:s.categories.map(c=>({...c,monthly_budget_paise:budget(c.monthly_budget_paise)}))}};
}
/** Convert settings entered in the reporting currency back to the canonical ledger. */
export function canonicalPayload(input:unknown,s:Snapshot):unknown{
  const r=input as Record<string,unknown>,p=s.preferences;if(!p||p.baseCurrency==='INR')return input;
  const asINR=(amount:number)=>{if(!p.budgetQuote)throw new Error('Set up your reporting currency first.');return convertMinor(amount,p.baseCurrency,'INR',invertRate(p.budgetQuote.rate));};
  if(r.action==='plan'){
    const plan={...(r.plan as Record<string,unknown>)};for(const key of ['income','goal','ceiling','rd','sip'])plan[key]=asINR(Number(plan[key]));return {...r,plan};
  }
  // Transaction, SMS, statement and portfolio actions already operate in canonical INR.
  return input;
}
/** Fetch only missing currency/date pairs, with a small concurrency limit. Each quote is saved with the data. */
export async function prepareReporting(s:Snapshot,code:string,get:(from:string,to:string,date:string)=>Promise<RateQuote>,now=today(),refreshBudget=false):Promise<Preferences>{
  const p=preferencesSchema.parse({...defaultPreferences(),...s.preferences,baseCurrency:code}),rates:Rates={...p.rates};
  if(code==='INR')return {...p,budgetQuote:undefined};
  const dates=[...new Set([...missingReportingDates({...s,preferences:{...p,rates}},code),...(refreshBudget||!p.budgetQuote||p.budgetQuote.to!==code?[now]:[])])];
  let index=0;
  await Promise.all(Array.from({length:Math.min(4,dates.length)},async()=>{while(index<dates.length){const date=dates[index++],key=rateKey('INR',code,date);rates[key]??=await get('INR',code,date);}}));
  return {...p,rates,budgetQuote:refreshBudget||!p.budgetQuote||p.budgetQuote.to!==code?rates[rateKey('INR',code,now)]:p.budgetQuote};
}
export const originalText=(t:Transaction)=>t.fx?`${minorText(t.fx.minor,t.fx.currency)} ${t.fx.currency}`:'';

/** Restored backups can supply offline quotes even after the browser's rate cache was cleared. */
export function savedRate(s:Snapshot,from:string,to:string,date:string):RateQuote|undefined{
  const rates=s.preferences?.rates||{},direct=rates[rateKey(from,to,date)];if(direct)return direct;
  const reverse=rates[rateKey(to,from,date)];if(reverse)return {...reverse,from,to,rate:invertRate(reverse.rate)};
  return s.transactions.find(t=>t.fx?.quote.from===from&&t.fx.quote.to===to&&t.fx.quote.requestedDate===date)?.fx?.quote;
}

/** Detect repeats in original account amounts, then format their latest value for the selected report. */
export function reportingRecurring(s:Snapshot,date=today()){
  const list=recurringPayments(s.transactions,date,s.personal?.notRecurring);if(!s.preferences||s.preferences.baseCurrency==='INR')return list;
  const view=new Map(reportingView(s).snapshot.transactions.map(t=>[t.id,t]));
  return list.flatMap(r=>{const latest=view.get(r.ids.at(-1)!);if(!latest)return [];
    const n=BigInt(r.perMonth)*BigInt(latest.amount),d=BigInt(r.amount),perMonth=Number((n*2n+d)/(2n*d));
    return [{...r,amount:latest.amount,perMonth}];
  });
}
