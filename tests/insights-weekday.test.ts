import { expect, it } from 'vitest';
import { weekdayPattern } from '../src/lib/insights';
import type { Transaction } from '../src/lib/ledger';

// Date-only weekday grouping must remain stable across device timezones.
const tx=(date:string,amount:number,p:Partial<Transaction>={}):Transaction=>({id:date+amount,date,amount,description:'Item',kind:'expense',category:'Grocery',group:'Everyday',share:amount,splitCount:1,oneTime:false,needsReview:false,
  account:'ICICI Savings',destination:'',person:null,note:'',source:'manual',confidence:'Confirmed',lateNight:false,fee:0,paidVia:'',reviewReasons:[],...p});
it('totals everyday spending per weekday, Monday first',()=>{
  // 26 Oct 2026 is a Monday and 1 Nov 2026 a Sunday. Refunds subtract; rent (a fixed group) is left out.
  expect(weekdayPattern([tx('2026-10-26',1000),tx('2026-10-27',500),tx('2026-10-26',300,{kind:'refund'}),tx('2026-11-01',700),tx('2026-10-28',2100000,{group:'Fixed living'})])).toEqual([700,500,0,0,0,0,700]);
});

it('ignores deleted, business and transfer rows',()=>{
  expect(weekdayPattern([tx('2026-10-26',1000,{deleted:true}),tx('2026-10-26',1000,{scope:'business'}),tx('2026-10-26',1000,{kind:'transfer'})])).toEqual([0,0,0,0,0,0,0]);
});
