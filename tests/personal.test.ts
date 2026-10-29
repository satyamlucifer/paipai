import { expect, it } from 'vitest';
import { defaultPersonal, effectiveCategories, insights, suggestCategory } from '../src/lib/personal';
import { applyLocalChange, parseBackup, type Snapshot } from '../src/lib/mobile-store';
import type { Category } from '../src/lib/ledger';
const cat=(name:string,group:string,kind:Category['kind'],budget=0):Category=>({name,group,kind,monthly_budget_paise:budget,legacy_names:[]});
const initial:Snapshot={transactions:[],categories:[cat('Grocery','Everyday','expense',400000),cat('Food / Home groceries','Everyday','expense'),cat('EMI','Commitments','expense'),
  cat('Salary','Income','income'),cat('SIP','Savings','savings')],candidates:[],analysis:{months:{}}};
const entry={action:'save',id:'one',date:'2026-11-03',description:'Vegetables',amount:'10.99',kind:'expense',category:'Grocery',account:'Cash',splitCount:1,oneTime:false,location:'Home',tags:['trip'],scope:'personal'};
it('keeps business and transfers out of personal challenge, but counts loan commitments and refunds',()=>{
 let d=applyLocalChange(initial,entry);
 d=applyLocalChange(d,{...entry,id:'business',scope:'business',amount:'500'});
 d=applyLocalChange(d,{...entry,id:'loan',category:'EMI',amount:'4057'});
 d=applyLocalChange(d,{...entry,id:'refund',kind:'refund',amount:'1'});
 d=applyLocalChange(d,{...entry,id:'salary',kind:'income',category:'Salary',amount:'140000',incomeStream:'Employer'});
 d=applyLocalChange(d,{...entry,id:'sip',kind:'savings',category:'SIP',amount:'40000'});
 d=applyLocalChange(d,{...entry,id:'bill',kind:'card_payment',category:null,destination:'Card',amount:'1000'});
 const s=insights(d.transactions,'2026-11');expect(s.spent).toBe(406699);expect(s.income).toBe(14000000);expect(s.sip).toBe(4000000);expect(s.locations.Home).toBe(406699);
 expect(parseBackup(JSON.stringify({...d,version:2})).transactions).toEqual(d.transactions);
});
it('a new install has a blank plan and no habits',()=>{
 expect(defaultPersonal('2026-10-29')).toEqual({plan:{income:0,goal:0,ceiling:0,rd:0,sip:0,start:'2026-10',end:'2026-12'},monthBudgets:{},habits:[],habitLogs:{},tasks:[]});
});
it('month budgets do not rewrite other months, and a running plan sets savings budgets',()=>{
 const d=applyLocalChange(initial,{action:'monthly-budget',month:'2026-11',category:'Grocery',amount:'3500.50'}),p=d.personal!;
 const grocery=(state:typeof p,month:string)=>effectiveCategories(d.categories,state,month).find(c=>c.name==='Grocery')?.monthly_budget_paise;
 expect(grocery(p,'2026-11')).toBe(350050);expect(grocery(p,'2026-10')).toBe(400000);expect(grocery(p,'2026-12')).toBe(400000);
 const planned={...p,plan:{...p.plan,income:10000000,ceiling:6000000,sip:2000000,start:'2026-11',end:'2026-12'}};
 expect(effectiveCategories(d.categories,planned,'2026-12').find(c=>c.name==='SIP')?.monthly_budget_paise).toBe(2000000);
 expect(effectiveCategories(d.categories,planned,'2027-01').find(c=>c.name==='SIP')?.monthly_budget_paise).toBe(0);
 expect(grocery(planned,'2026-12')).toBe(400000);
});
it('habits and tasks round-trip through backup and retain edits',()=>{
 let d=applyLocalChange(initial,{action:'habit',habit:{id:'steps',name:'Steps',target:8000,unit:'steps'}});
 d=applyLocalChange(d,{action:'habit-log',id:'steps',date:'2026-10-20',value:8200});
 d=applyLocalChange(d,{action:'task',task:{id:'t1',date:'2026-10-20',title:'Reconcile UPI',done:false}});
 d=applyLocalChange(d,{action:'task',task:{id:'t1',date:'2026-10-20',title:'Reconcile UPI',done:true}});
 expect(parseBackup(JSON.stringify({...d,version:2})).personal).toEqual(d.personal);
 expect(d.personal?.tasks).toHaveLength(1);expect(d.personal?.habitLogs['2026-10-20'].steps).toBe(8200);
 expect(()=>applyLocalChange(d,{action:'habit-log',id:'steps',date:'2099-01-01',value:1})).toThrow();
});
it('learns only unambiguous category choices',()=>{
 let d=applyLocalChange(initial,entry);expect(suggestCategory('Vegetables',d.transactions,d.categories,'expense')).toBe('Grocery');
 d=applyLocalChange(d,{...entry,id:'two',category:'Food / Home groceries'});
 expect(suggestCategory('Vegetables',d.transactions,d.categories,'expense')).toBeUndefined();
});
