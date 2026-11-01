import { describe, expect, it } from 'vitest';
import { postingsFor, type Transaction } from '../src/lib/ledger';
import { applyLocalChange, emptySnapshot } from '../src/lib/mobile-store';
import { defaultPersonal } from '../src/lib/personal';
import { mergeDoc } from '../src/lib/sync';
import { dueThisMonth, recurringPayments } from '../src/lib/recurring';
import { makeTransaction } from '../src/lib/validation';

const base=emptySnapshot();
function pay(id:string,date:string,amount:string,over:Record<string,unknown>={},extra:Partial<Transaction>={}):Transaction{
  const t=makeTransaction({action:'save',id,date,description:'Netflix',amount,kind:'expense',category:'Entertainment',account:'Bank account',oneTime:false,...over},base.categories);
  postingsFor(t);return {...t,...extra};
}
const netflix=[pay('n1','2026-08-05','649.00'),pay('n2','2026-09-05','649.00'),pay('n3','2026-10-05','649.00')];

describe('repeating payments',()=>{
  it('finds a monthly subscription and when it is due next',()=>{
    expect(recurringPayments(netflix,'2026-10-30')).toEqual([{key:'series:monthly:n1',name:'Netflix',category:'Entertainment',cadence:'monthly',
      amount:64900,perMonth:64900,count:3,last:'2026-10-05',next:'2026-11-05',status:'later',ids:['n1','n2','n3']}]);
    const nov=recurringPayments(netflix,'2026-11-02');
    expect(nov[0].status).toBe('due');
    expect(dueThisMonth(nov).map(r=>r.name)).toEqual(['Netflix']);
    expect(dueThisMonth(recurringPayments(netflix,'2026-10-30'))).toEqual([]);
  });
  it('follows 28-day recharge plans by days, not calendar months',()=>{
    const r=recurringPayments(['2026-08-01','2026-08-29','2026-09-26','2026-10-24'].map((d,i)=>pay(`r${i}`,d,'299.00',{description:'Airtel',category:'Mobile recharge'})),'2026-10-30');
    expect(r.map(x=>[x.cadence,x.next,x.perMonth,x.count])).toEqual([['monthly','2026-11-21',32503,4]]); // ₹299 × 30.44 ÷ 28
  });
  it('keeps the day of the month, clamped to shorter months',()=>{
    const rent=['2026-07-31','2026-08-31','2026-09-30','2026-10-31'].map((d,i)=>pay(`h${i}`,d,'15000.00',{description:'Landlord',category:'Rent & house help'}));
    expect(recurringPayments(rent,'2026-11-01').map(x=>[x.next,x.status])).toEqual([['2026-11-30','due']]);
  });
  it('needs three payments at a steady interval, counting only the latest steady run',()=>{
    expect(recurringPayments(netflix.slice(1),'2026-10-30')).toEqual([]);
    expect(recurringPayments([pay('a','2026-08-01','649.00'),pay('b','2026-08-20','649.00'),pay('c','2026-10-03','649.00')],'2026-10-30')).toEqual([]);
    const r=recurringPayments([pay('n0','2026-06-05','649.00'),...netflix],'2026-10-30');
    expect(r.map(x=>[x.count,x.ids])).toEqual([[3,['n1','n2','n3']]]);
  });
  it('only groups payments of about the same amount',()=>{
    const bills=[['2026-08-10','1200.00'],['2026-09-10','1800.00'],['2026-10-10','900.00']].map(([d,a],i)=>pay(`e${i}`,d,a,{description:'BESCOM',category:'Electricity'}));
    expect(recurringPayments(bills,'2026-10-30')).toEqual([]);
    const raised=recurringPayments([netflix[0],netflix[1],pay('n3','2026-10-05','699.00')],'2026-10-30');
    expect(raised.map(x=>x.amount)).toEqual([69900]);
    const google=['08','09','10'].flatMap(m=>[pay(`g${m}`,`2026-${m}-12`,'130.00',{description:'Google'}),pay(`y${m}`,`2026-${m}-20`,'650.00',{description:'Google'})]);
    expect(recurringPayments(google,'2026-10-30').map(x=>x.amount)).toEqual([13000,65000]);
  });
  it('ignores daily purchases, income, transfers and deleted entries, and counts SIPs',()=>{
    const chai=Array.from({length:30},(_,i)=>pay(`c${i}`,`2026-10-${String(i+1).padStart(2,'0')}`,'20.00',{description:'Tea stall',category:'Tea & snacks'}));
    const months=['2026-08-01','2026-09-01','2026-10-01'];
    const salary=months.map((d,i)=>pay(`s${i}`,d,'80000.00',{description:'Acme payroll',kind:'income',category:'Salary'}));
    const transfer=months.map((d,i)=>pay(`t${i}`,d,'5000.00',{description:'Own savings account',kind:'transfer',category:null,destination:'Cash'}));
    const gone=netflix.map(t=>({...t,deleted:true}));
    expect(recurringPayments([...chai,...salary,...transfer,...gone],'2026-10-30')).toEqual([]);
    const sip=months.map((d,i)=>pay(`p${i}`,d,'5000.00',{description:'Groww SIP',kind:'savings',category:'SIP'}));
    expect(recurringPayments(sip,'2026-10-30').map(x=>[x.name,x.next])).toEqual([['Groww SIP','2026-11-01']]);
  });
  it('shows a missed payment as late for a while, then treats it as stopped',()=>{
    const old=[pay('a','2026-07-05','649.00'),pay('b','2026-08-05','649.00'),pay('c','2026-09-05','649.00')];
    const late=recurringPayments(old,'2026-10-12');
    expect(late.map(x=>[x.next,x.status])).toEqual([['2026-10-05','late']]);
    expect(dueThisMonth(late)).toHaveLength(1);
    expect(recurringPayments(old,'2026-10-20')).toEqual([]);
  });
  it('groups by payee ID before the description and counts a same-day pair once',()=>{
    const ts=[pay('n1','2026-08-05','649.00',{description:'NETFLIX.COM'},{payeeId:'netflix@ybl'}),pay('n2','2026-09-05','649.00',{},{payeeId:'netflix@ybl'}),
      pay('n3','2026-10-05','649.00',{},{payeeId:'netflix@ybl'}),pay('n4','2026-10-05','649.00',{},{payeeId:'netflix@ybl'})];
    expect(recurringPayments(ts,'2026-10-30').map(x=>[x.key,x.name,x.count,x.ids.length])).toEqual([['series:monthly:n1','Netflix',3,4]]);
  });
  it('leaves out series you marked as not repeating',()=>{
    expect(recurringPayments(netflix,'2026-10-30',['netflix~monthly'])).toEqual([]);
  });
  it('works out a monthly equivalent for weekly, quarterly and yearly payments',()=>{
    const weekly=['2026-10-04','2026-10-11','2026-10-18','2026-10-25'].map((d,i)=>pay(`w${i}`,d,'100.00',{description:'Car wash',category:'Vehicle service'}));
    expect(recurringPayments(weekly,'2026-10-30').map(x=>[x.cadence,x.next,x.perMonth])).toEqual([['weekly','2026-11-01',43482]]);
    const plan=['2026-01-10','2026-04-04','2026-06-27'].map((d,i)=>pay(`q${i}`,d,'719.00',{description:'Jio',category:'Mobile recharge'}));
    expect(recurringPayments(plan,'2026-09-01').map(x=>[x.cadence,x.next,x.perMonth])).toEqual([['quarterly','2026-09-19',26053]]);
    const premium=['2026-01-15','2026-04-15','2026-07-15'].map((d,i)=>pay(`i${i}`,d,'3000.00',{description:'LIC',category:'Insurance'}));
    expect(recurringPayments(premium,'2026-09-01').map(x=>[x.cadence,x.next,x.perMonth])).toEqual([['quarterly','2026-10-15',100000]]);
    const yearly=['2024-03-01','2025-03-01','2026-03-01'].map((d,i)=>pay(`y${i}`,d,'1499.00',{description:'Prime',category:'Entertainment'}));
    expect(recurringPayments(yearly,'2026-10-30').map(x=>[x.cadence,x.next,x.perMonth])).toEqual([['yearly','2027-03-01',12492]]);
  });
  it('remembers "not repeating" and keeps it through sync from either device',()=>{
    const once=applyLocalChange(base,{action:'not-recurring',key:'netflix~monthly'});
    expect(applyLocalChange(once,{action:'not-recurring',key:'netflix~monthly'}).personal?.notRecurring).toEqual(['netflix~monthly']);
    const phone={...defaultPersonal('2026-10-30'),notRecurring:['netflix~monthly']},web={...defaultPersonal('2026-10-30'),notRecurring:['jio~quarterly']};
    expect((mergeDoc('personal',phone,web,true) as {notRecurring:string[]}).notRecurring.sort()).toEqual(['jio~quarterly','netflix~monthly']);
    expect(mergeDoc('personal',defaultPersonal('2026-10-30'),defaultPersonal('2026-10-30'),true)).not.toHaveProperty('notRecurring');
  });
});
