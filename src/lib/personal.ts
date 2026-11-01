import { formatMinor, minorScale } from './currency';
import { z } from 'zod';
import { istToday, parseMoney, type Category, type Transaction } from './ledger';
import { confidentTop, rankCategories } from './categorize';
import defaults from './default-categories.json';

const money=z.number().int().min(0).max(100_000_000_000);
export const validDay=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s=>{const d=new Date(s+'T12:00:00Z');return !isNaN(+d)&&d.toISOString().slice(0,10)===s;});
const monthKey=z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const planSchema=z.object({income:money,goal:money,ceiling:money,rd:money,sip:money,start:monthKey,end:monthKey}).refine(p=>p.goal<=p.ceiling&&p.start<=p.end,'Check goal, ceiling and dates.');
export const personalSchema=z.object({
  plan:planSchema,
  monthBudgets:z.record(monthKey,z.record(z.string(),money)),
  habits:z.array(z.object({id:z.string().min(1),name:z.string().trim().min(1).max(80),target:z.number().int().min(1).max(100000),unit:z.string().max(20),archived:z.boolean().optional()})),
  habitLogs:z.record(validDay,z.record(z.string(),z.number().int().min(0).max(100000))),
  tasks:z.array(z.object({id:z.string().min(1),title:z.string().trim().min(1).max(160),date:validDay,done:z.boolean()})),
  /** Repeating-payment keys (payee~cadence) you said are not repeating. */
  notRecurring:z.array(z.string().min(1).max(300)).max(1000).optional(),
});
export type PersonalState=z.infer<typeof personalSchema>;
/** What a new install starts with. Restoring a backup or signing in brings your own categories instead. */
export const defaultCategories=():Category[]=>(defaults as string[][]).map(([name,group,kind])=>({name,group,kind,monthly_budget_paise:0,legacy_names:[]}));
const monthOf=(date:string,add=0)=>{const d=new Date(date.slice(0,7)+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+add);return d.toISOString().slice(0,7);};
/** A blank plan: nothing is budgeted until you fill it in. */
export const defaultPersonal=(today=istToday()):PersonalState=>({plan:{income:0,goal:0,ceiling:0,rd:0,sip:0,start:monthOf(today),end:monthOf(today,2)},monthBudgets:{},habits:[],habitLogs:{},tasks:[]});
/** Category budgets for a month. While a plan with an income is running, RD, SIP and the emergency fund follow the plan. */
export function effectiveCategories(categories:Category[],state:PersonalState,month:string){
  const planned=state.plan.income>0&&month>=state.plan.start&&month<=state.plan.end;
  const fromPlan=(c:Category)=>/^rd$/i.test(c.name)?state.plan.rd:/^sip$/i.test(c.name)?state.plan.sip:/^emergency fund$/i.test(c.name)?Math.max(0,state.plan.income-state.plan.ceiling-state.plan.rd-state.plan.sip):undefined;
  return categories.map(c=>({...c,monthly_budget_paise:state.monthBudgets[month]?.[c.name]??(planned?fromPlan(c):undefined)??c.monthly_budget_paise}));
}
export const personalActions=['plan','monthly-budget','category','habit','habit-log','task','task-delete','not-recurring','recurring-reset'];
export function updatePersonal(current:PersonalState,categories:Category[],input:unknown){
  const state=structuredClone(current),cats=structuredClone(categories);
  const raw=z.object({action:z.string()}).passthrough().parse(input);
  if(raw.action==='plan')state.plan=planSchema.parse(raw.plan);
  else if(raw.action==='monthly-budget'){
    const r=z.object({month:monthKey,category:z.string(),amount:z.string()}).parse(raw);
    if(!cats.some(c=>c.name===r.category))throw new Error('Category not found.');
    state.monthBudgets[r.month]={...state.monthBudgets[r.month],[r.category]:parseMoney(r.amount)};
  }else if(raw.action==='category'){
    const r=z.object({name:z.string().trim().min(1).max(100),group:z.enum(['Fixed living','Everyday','Family','Commitments','Income','Savings'])}).parse(raw);
    if(cats.some(c=>c.name.toLowerCase()===r.name.toLowerCase()))throw new Error('That category already exists.');
    cats.push({name:r.name,group:r.group,kind:r.group==='Income'?'income':r.group==='Savings'?'savings':'expense',monthly_budget_paise:0,legacy_names:[]});
  }else if(raw.action==='habit'){
    const habit=personalSchema.shape.habits.element.parse(raw.habit);
    const i=state.habits.findIndex(h=>h.id===habit.id);if(i<0)state.habits.push(habit);else state.habits[i]=habit;
  }else if(raw.action==='habit-log'){
    const r=z.object({id:z.string(),date:validDay,value:z.number().int().min(0).max(100000)}).parse(raw);
    if(!state.habits.some(h=>h.id===r.id))throw new Error('Habit not found.');
    if(r.date>istToday())throw new Error('Log habits for today or an earlier date.');
    state.habitLogs[r.date]={...state.habitLogs[r.date],[r.id]:r.value};
  }else if(raw.action==='task'){
    const task=personalSchema.shape.tasks.element.parse(raw.task);
    const i=state.tasks.findIndex(t=>t.id===task.id);if(i<0)state.tasks.push(task);else state.tasks[i]=task;
  }else if(raw.action==='task-delete')state.tasks=state.tasks.filter(t=>t.id!==z.string().parse(raw.id));
  else if(raw.action==='recurring-reset')state.notRecurring=[];
  else if(raw.action==='not-recurring')state.notRecurring=[...new Set([...(state.notRecurring||[]),z.object({key:z.string().min(1).max(300)}).parse(raw).key])];
  else throw new Error('Unknown action.');
  return {personal:personalSchema.parse(state),categories:cats};
}

export function spending(t:Transaction){return ['expense','refund'].includes(t.kind)?t.share*(t.kind==='refund'?-1:1):0;}
export function insights(transactions:Transaction[],month:string,state=defaultPersonal(),code='INR'){
  const rows=transactions.filter(t=>!t.deleted&&t.date.startsWith(month)&&(t.scope||'personal')==='personal');
  const spent=rows.reduce((s,t)=>s+spending(t),0); // Includes loan commitments, unlike the consumption chart.
  const income=rows.filter(t=>t.kind==='income').reduce((s,t)=>s+t.amount,0);
  const savings=rows.filter(t=>t.kind==='savings');
  const sumSavings=(pattern:RegExp)=>savings.filter(t=>pattern.test(t.category||'')).reduce((s,t)=>s+t.amount,0);
  const locations:Record<string,number>={},categories:Record<string,number>={};
  for(const t of rows){const n=spending(t);if(n){locations[t.location||'Unlabelled']=(locations[t.location||'Unlabelled']||0)+n;categories[t.category||'Unclassified']=(categories[t.category||'Unclassified']||0)+n;}}
  const small=rows.filter(t=>t.kind==='expense'&&t.share<=100*minorScale(code));
  const previousDate=new Date(month+'-01T12:00:00Z');previousDate.setUTCMonth(previousDate.getUTCMonth()-1);
  const previous=previousDate.toISOString().slice(0,7),today=istToday(),cutoff=month===today.slice(0,7)?Number(today.slice(8)):31;
  const comparable=(m:string)=>transactions.filter(t=>!t.deleted&&(t.scope||'personal')==='personal'&&t.date.startsWith(m)&&Number(t.date.slice(8))<=cutoff);
  const prior=comparable(previous),now=comparable(month),priorSpend=prior.reduce((s,t)=>s+spending(t),0),nowSpend=now.reduce((s,t)=>s+spending(t),0);
  return {rows,spent,income,rd:sumSavings(/^RD$/i),sip:sumSavings(/SIP|Mutual|Investment/i),emergency:sumSavings(/Emergency/i),saved:savings.reduce((s,t)=>s+t.amount,0),locations,categories,
    smallCount:small.length,smallTotal:small.reduce((s,t)=>s+t.share,0),daysLogged:new Set(rows.map(t=>t.date)).size,
    remaining:state.plan.ceiling-spent,plannedEmergency:Math.max(0,state.plan.income-state.plan.ceiling-state.plan.rd-state.plan.sip),
    comparison:prior.length&&now.length?`${formatMinor(nowSpend-priorSpend,code)} change vs ${previous}, days 1–${cutoff}. Recorded entries only; coverage may differ.`:'Log more months for a comparable-period trend.',
  };
}
export function suggestCategory(description:string,transactions:Transaction[],categories:Category[],kind:string):string|undefined{
  const key=description.toLowerCase().trim();if(key.length<2)return;
  const allowed=(c:Category)=>c.kind===(kind==='refund'?'expense':kind);
  const same=transactions.filter(t=>!t.deleted&&t.description.toLowerCase().trim()===key&&t.category&&categories.some(c=>c.name===t.category&&allowed(c)));
  const learned=[...new Set(same.map(t=>t.category!))];if(learned.length===1)return learned[0];if(learned.length>1)return;
  // No exact history: rank by the words you typed and what you chose for similar words before.
  return confidentTop(rankCategories(description,kind==='refund'?'expense':kind,categories,transactions));
}
