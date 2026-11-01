import { expect, it } from 'vitest';
import { applyLocalChange, emptySnapshot, parseBackup } from '../src/lib/mobile-store';
import { prepareReporting, reportingView } from '../src/lib/reporting';
import { syncOnce, freshState } from '../src/lib/sync-client';
import { type SyncRecord } from '../src/lib/sync';

it('setup is optional, preserves existing plans when blank, and survives a backup',()=>{
  let s=applyLocalChange(emptySnapshot(),{action:'plan',plan:{income:14000000,goal:6000000,ceiling:7000000,rd:1500000,sip:4000000,start:'2026-10',end:'2027-01'}});
  s=applyLocalChange(s,{action:'onboarding',preferences:{baseCurrency:'INR',recentCurrencies:[],rates:{},displayName:'Alex'},income:'',ceiling:'',habits:['gym','steps']},123);
  expect(s.personal?.plan.ceiling).toBe(7000000);expect(s.personal?.habits).toHaveLength(2);expect(parseBackup(JSON.stringify(s)).preferences?.onboarding?.completedAt).toBe(123);
});
it('preparing a reporting currency requests only unique missing pair/date quotes and leaves data unchanged on failure',async()=>{
  const s=emptySnapshot();const before=JSON.stringify(s),calls:string[]=[];
  const p=await prepareReporting(s,'USD',async(from,to,date)=>{calls.push(`${from}:${to}:${date}`);return {from,to,rate:'0.01',requestedDate:date,rateDate:date,source:'frankfurter'};},'2026-10-30',true);
  expect(calls).toEqual(['INR:USD:2026-10-30']);expect(p.budgetQuote?.rate).toBe('0.01');expect(JSON.stringify(s)).toBe(before);
  await expect(prepareReporting(s,'USD',async()=>{throw new Error('offline');},'2026-10-30',true)).rejects.toThrow('offline');expect(JSON.stringify(s)).toBe(before);
});
it('the real sync client preserves original currency and reporting preferences together',async()=>{
  let s=applyLocalChange(emptySnapshot(),{action:'save',id:'foreign',date:'2026-10-30',description:'Grocery',amount:'1200',kind:'expense',category:'Grocery',account:'Cash',oneTime:false,fx:{currency:'USD',minor:1200,quote:{from:'USD',to:'INR',rate:'100',requestedDate:'2026-10-30',rateDate:'2026-10-30',source:'manual'}}});
  s.preferences=await prepareReporting(s,'USD',async(from,to,date)=>({from,to,rate:'0.01',requestedDate:date,rateDate:date,source:'frankfurter'}),'2026-10-30',true);
  let state=freshState();const stored:SyncRecord[]=[];
  await syncOnce({read:()=>s,write:v=>{s=v;},readState:()=>state,writeState:v=>{state=v;},send:async({changes})=>{stored.push(...changes);return {cursor:1,more:false,changes,rejected:[]};}},()=>1234);
  expect(stored.find(r=>r.kind==='tx')?.data).toMatchObject({fx:{currency:'USD',minor:1200}});expect(stored.some(r=>r.id==='preferences')).toBe(true);expect(reportingView(s).snapshot.transactions[0].amount).toBe(1200);
});

it('foreign recurring payments stay recognisable as exchange rates vary and reminders use the reporting currency',async()=>{
  const {reportingRecurring}=await import('../src/lib/reporting');const {reminderSummary}=await import('../src/lib/reminder');
  let s=emptySnapshot();
  for(const [date,rate] of [['2026-08-05','50'],['2026-09-05','75'],['2026-10-05','100']])s=applyLocalChange(s,{action:'save',id:date,date,description:'USD subscription',amount:String(10*Number(rate)),kind:'expense',category:'Grocery',account:'Card',oneTime:false,fx:{currency:'USD',minor:1000,quote:{from:'USD',to:'INR',rate,requestedDate:date,rateDate:date,source:'manual'}}});
  s.preferences=await prepareReporting(s,'USD',async(from,to,date)=>({from,to,rate:'0.01',requestedDate:date,rateDate:date,source:'frankfurter'}),'2026-10-30',true);
  expect(reportingRecurring(s,'2026-10-30')[0]).toMatchObject({amount:1000,perMonth:1000});expect(reminderSummary(s,'2026-10-30').upcoming[0].amount).toBe('$10');
});
