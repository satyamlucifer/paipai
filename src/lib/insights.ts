import { istToday, type Transaction } from './ledger';
import { spending } from './personal';

/** Bills that arrive once a month. Extrapolating them by day would exaggerate the pace. */
export const FIXED_GROUPS=new Set(['Fixed living','Commitments','Family']);
export const daysIn=(month:string)=>new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).getUTCDate();
const dayOf=(month:string,today:string)=>{const now=today.slice(0,7);return month===now?Number(today.slice(8,10)):month<now?daysIn(month):0;};

/** Ceiling progress for a month: what is left per day, and where everyday spending is heading. */
export function monthPace(rows:Transaction[],ceiling:number,month:string,today=istToday()){
  let fixed=0,flexible=0;
  for(const t of rows){const n=spending(t);if(FIXED_GROUPS.has(t.group||''))fixed+=n;else flexible+=n;}
  const total=daysIn(month),day=dayOf(month,today),now=today.slice(0,7),current=month===now,spent=fixed+flexible;
  const daysLeft=current?total-day+1:month>now?total:0;
  return {spent,fixed,flexible,day,total,daysLeft,remaining:ceiling-spent,
    perDay:daysLeft?Math.max(0,Math.floor((ceiling-spent)/daysLeft)):null,projected:current?fixed+Math.round(flexible/day*total):null};
}
/** Over once past the budget; warn only while an everyday category can still change course. */
export function budgetStatus(actual:number,budget:number,group:string,month:string,today=istToday()):{tone:'ok'|'warn'|'over'|'none';projected:number|null}{
  if(budget<=0)return {tone:'none',projected:null};
  if(group==='Savings')return {tone:'ok',projected:null};
  const projected=month===today.slice(0,7)&&!FIXED_GROUPS.has(group)?Math.round(actual/dayOf(month,today)*daysIn(month)):null;
  return {tone:actual>budget?'over':projected!==null&&(projected>budget||actual>=budget*0.85)?'warn':'ok',projected};
}
export function dayGroups(rows:Transaction[]){
  const groups:{date:string;spent:number;items:Transaction[]}[]=[];
  for(const t of [...rows].sort((a,b)=>b.date.localeCompare(a.date))){
    let g=groups.at(-1);if(!g||g.date!==t.date){g={date:t.date,spent:0,items:[]};groups.push(g);}
    g.items.push(t);g.spent+=spending(t);
  }
  return groups;
}
/** This month against the same days of the previous month, personal entries only. */
export function compareMonths(transactions:Transaction[],month:string,today=istToday()){
  const d=new Date(month+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()-1);
  const previous=d.toISOString().slice(0,7),cutoff=month===today.slice(0,7)?Number(today.slice(8,10)):31;
  const live=transactions.filter(t=>!t.deleted&&(t.scope||'personal')==='personal');
  const sum=(m:string)=>live.filter(t=>t.date.startsWith(m)&&Number(t.date.slice(8,10))<=cutoff).reduce((s,t)=>s+spending(t),0);
  return {previous,cutoff,now:sum(month),before:sum(previous),comparable:live.some(t=>t.date.startsWith(month))&&live.some(t=>t.date.startsWith(previous))};
}
export function topPayees(rows:Transaction[],limit=5){
  const payees=new Map<string,{name:string;total:number;count:number}>();
  for(const t of rows){const n=spending(t);if(n<=0)continue;const key=t.description.trim().toLowerCase(),p=payees.get(key)||{name:t.description.trim(),total:0,count:0};p.total+=n;p.count++;payees.set(key,p);}
  return [...payees.values()].sort((a,b)=>b.total-a.total).slice(0,limit);
}
export function dailySeries(rows:Transaction[],month:string){
  const days:number[]=Array(daysIn(month)).fill(0);
  for(const t of rows)if(!FIXED_GROUPS.has(t.group||''))days[Number(t.date.slice(8,10))-1]+=spending(t);
  return days;
}
/** How often each category was used recently, so the add sheet can offer your usual ones first. */
export function categoryUsage(transactions:Transaction[],today=istToday(),days=90){
  const from=new Date(today+'T12:00:00Z');from.setUTCDate(from.getUTCDate()-days);
  const cut=from.toISOString().slice(0,10),counts:Record<string,number>={};
  for(const t of transactions)if(!t.deleted&&t.category&&t.date>=cut)counts[t.category]=(counts[t.category]||0)+1;
  return counts;
}
/** Recorded everyday spending, Monday first. Date-only records use UTC noon so
 * local timezones cannot move an entry onto the previous weekday. */
export function weekdayPattern(rows:Transaction[]):number[]{
  const totals=Array<number>(7).fill(0);
  for(const t of rows){
    if(t.deleted||t.scope==='business'||FIXED_GROUPS.has(t.group||''))continue;
    const day=new Date(t.date+'T12:00:00Z').getUTCDay();
    if(Number.isFinite(day))totals[(day+6)%7]+=spending(t);
  }
  return totals;
}
