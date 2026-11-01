import { expect, it } from 'vitest';
import { applyLocalChange, emptySnapshot } from '../src/lib/mobile-store';
import { mergeDoc } from '../src/lib/sync';
import { possibleDuplicates } from '../src/lib/duplicates';
import { recurringPayments } from '../src/lib/recurring';
import { aaRows } from '../src/imports/aa';
import { tx } from './fixtures/sync';

it('portfolio deletion survives a concurrent asset edit and permits a later explicit re-add',()=>{
  const add={action:'portfolio-fund',code:'123',name:'Test fund',units:'1',invested:'100'};
  const original=applyLocalChange(emptySnapshot(),add,10);
  const a=applyLocalChange(original,{action:'portfolio-fund-remove',code:'123'},20);
  const b=applyLocalChange(original,{action:'portfolio-asset',id:'cash',name:'Cash',kind:'cash',value:'500',asOf:'2026-10-30'},30);
  for(const newer of [true,false]){
    const merged=mergeDoc('portfolio',a.portfolio!,b.portfolio!,newer) as typeof a.portfolio;
    expect(merged?.funds).toEqual([]);expect(merged?.assets).toHaveLength(1);
  }
  const restored=applyLocalChange(a,add,40);
  expect((mergeDoc('portfolio',restored.portfolio!,b.portfolio!,true) as typeof restored.portfolio)?.funds).toHaveLength(1);
});
it('the same bank evidence on two offline devices is reviewable even through the same channel',()=>{
  const evidence={source:'sms',captureId:'0123456789abcdef',bankReference:'123456789012'};
  expect(possibleDuplicates([tx('device-a',45000,evidence),tx('device-b',45000,evidence)])).toHaveLength(1);
  expect(possibleDuplicates([tx('device-a',45000,evidence),tx('device-b',45000,{...evidence,bankReference:'999999999999'})])).toHaveLength(0);
});
it('hiding one of two subscriptions to a merchant keeps the other visible',()=>{
  const rows=[10000,50000].flatMap(amount=>['2026-08-01','2026-09-01','2026-10-01'].map(date=>tx(`${amount}-${date}`,amount,{date,description:'Subscription vendor'})));
  const found=recurringPayments(rows,'2026-10-30');expect(found).toHaveLength(2);expect(new Set(found.map(x=>x.key)).size).toBe(2);
  expect(recurringPayments(rows,'2026-10-30',[found[0].key])).toHaveLength(1);
});
it('AA imports reject ambiguous masked-account identity instead of silently colliding',()=>{
  const fip=()=>({accounts:[{data:{account:{type:'deposit',maskedAccNumber:'XX1234',transactions:{transaction:[{txnId:'001',type:'DEBIT',amount:'100',valueDate:'2026-10-30'}]}}}}]});
  expect(()=>aaRows({fips:[fip(),fip()]})).toThrow(/stable bank account identity/);
});
