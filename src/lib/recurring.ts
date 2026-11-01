import type { Transaction } from './ledger';

export type Cadence='weekly'|'monthly'|'quarterly'|'yearly';
/** A payment that repeats: same payee, about the same amount, at a steady interval. Amounts in paise. */
export interface Recurring {
  /** Payee and cadence. Hiding a series stores this key, so a hidden series stays hidden as new payments arrive. */
  key:string; name:string; category:string|null; cadence:Cadence;
  /** The latest payment, and what it costs in an average month. */
  amount:number; perMonth:number;
  /** Payments in the latest steady run (a same-day pair counts once), and the entries behind them. */
  count:number; last:string; next:string; ids:string[];
  /** late: the next payment's date has passed without one; due: it falls later this month; later: next month or after. */
  status:'late'|'due'|'later';
}

// Gap between payments in days, and how late a payment may be before the series counts as stopped.
const CADENCES:{cadence:Cadence;min:number;max:number;grace:number;months:number}[]=[
  {cadence:'weekly',min:6,max:8,grace:3,months:0},{cadence:'monthly',min:26,max:35,grace:10,months:1},
  {cadence:'quarterly',min:80,max:100,grace:20,months:3},{cadence:'yearly',min:350,max:380,grace:45,months:12}];
const OUTFLOWS=new Set(['expense','savings']),MIN_PAYMENTS=3,SAME_AMOUNT=1.1,AVERAGE_MONTH=30.4375;

const dayNumber=(d:string)=>Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8,10))/864e5;
const isoDay=(n:number)=>new Date(n*864e5).toISOString().slice(0,10);
/** The same day of the month `n` months later, or that month's last day when it is shorter. */
function addMonths(d:string,n:number){
  const y=+d.slice(0,4),m=+d.slice(5,7)-1+n,last=new Date(Date.UTC(y,m+1,0)).getUTCDate();
  return isoDay(Date.UTC(y,m,Math.min(+d.slice(8,10),last))/864e5);
}
const median=(xs:number[])=>{const s=[...xs].sort((a,b)=>a-b),h=s.length>>1;return s.length%2?s[h]:(s[h-1]+s[h])/2;};
const payeeOf=(t:Transaction)=>t.payeeId||t.description.toLowerCase().replace(/[^\p{L}]+/gu,' ').trim();

/** Splits one payee's payments into groups of about the same amount (the largest at most 10% above the smallest). */
function byAmount(ts:Transaction[]){
  const groups:Transaction[][]=[];
  for(const t of [...ts].sort((a,b)=>(a.fx?.minor??a.amount)-(b.fx?.minor??b.amount))){
    const g=groups.at(-1);
    if(g&&(t.fx?.minor??t.amount)<=(g[0].fx?.minor??g[0].amount)*SAME_AMOUNT)g.push(t);else groups.push([t]);
  }
  return groups;
}

function series(ts:Transaction[],today:string):Omit<Recurring,'key'>&{cadence:Cadence}|null{
  const sorted=[...ts].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id)),dates=[...new Set(sorted.map(t=>t.date))];
  if(dates.length<MIN_PAYMENTS)return null;
  for(const c of CADENCES){
    // Walk back from the latest payment while the gaps stay steady.
    let i=dates.length-1;
    while(i>0){const gap=dayNumber(dates[i])-dayNumber(dates[i-1]);if(gap<c.min||gap>c.max)break;i--;}
    const run=dates.slice(i);
    if(run.length<MIN_PAYMENTS)continue;
    const gaps=run.slice(1).map((d,k)=>dayNumber(d)-dayNumber(run[k])),last=run[run.length-1];
    // 28-day and 84-day phone plans move by days; rent, subscriptions and premiums keep their day of the month.
    const days=c.cadence==='weekly'||c.cadence==='monthly'&&gaps.every(g=>g<=29)||c.cadence==='quarterly'&&median(gaps)<=87?Math.round(median(gaps)):0;
    const next=days?isoDay(dayNumber(last)+days):addMonths(last,c.months),late=dayNumber(today)-dayNumber(next);
    if(late>c.grace)return null;
    const inRun=sorted.filter(t=>t.date>=run[0]),latest=inRun[inRun.length-1];
    return {name:latest.description,category:latest.category,cadence:c.cadence,amount:latest.amount,
      perMonth:Math.round(days?latest.amount*AVERAGE_MONTH/days:latest.amount/c.months),count:run.length,last,next,
      status:late>0?'late':next.slice(0,7)===today.slice(0,7)?'due':'later',ids:inRun.map(t=>t.id)};
  }
  return null;
}

/** Payments that repeat (subscriptions, rent, SIPs, recharges), soonest next payment first. Income and transfers are left out. */
export function recurringPayments(transactions:Transaction[],today:string,hidden:readonly string[]=[]):Recurring[]{
  const byPayee=new Map<string,Transaction[]>();
  for(const t of transactions){
    if(t.deleted||!OUTFLOWS.has(t.kind)||t.amount<=0||t.date>today)continue;
    const payee=payeeOf(t);if(!payee)continue;const p=JSON.stringify([t.scope||'personal',t.account,t.kind,payee,t.fx?.currency||'INR']);
    const list=byPayee.get(p);if(list)list.push(t);else byPayee.set(p,[t]);
  }
  const out:Recurring[]=[];
  for(const ts of byPayee.values())for(const group of byAmount(ts)){
    const s=series(group,today);if(!s)continue;
    const anchor=[...group].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id))[0].id,key=`series:${s.cadence}:${anchor}`;
    const legacy=`${payeeOf(group[0])}~${s.cadence}`;
    if(!hidden.includes(key)&&!hidden.includes(legacy))out.push({key,...s});
  }
  return out.sort((a,b)=>a.next.localeCompare(b.next)||a.name.localeCompare(b.name));
}

/** What still has to be paid this month, including payments that look late. */
export const dueThisMonth=(list:Recurring[])=>list.filter(r=>r.status!=='later');
