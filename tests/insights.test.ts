import { describe, expect, it } from 'vitest';
import { budgetStatus, compareMonths, dailySeries, dayGroups, monthPace, topPayees } from '../src/lib/insights';
import type { Transaction } from '../src/lib/ledger';

let n=0;
const tx=(p:Partial<Transaction>&{date:string;amount:number}):Transaction=>({id:`t${++n}`,description:'Item',kind:'expense',category:'Grocery',group:'Everyday',share:p.amount,splitCount:1,oneTime:false,needsReview:false,
  account:'ICICI Savings',destination:'',person:null,note:'',source:'manual',confidence:'Confirmed',lateNight:false,fee:0,paidVia:'',reviewReasons:[],...p});

describe('month pace',()=>{
  const rows=[tx({date:'2026-10-01',amount:2100000,category:'Rent + Electricity + Maid + Cook',group:'Fixed living'}),tx({date:'2026-10-05',amount:300000})];
  it('extrapolates only everyday spending and spreads what is left over the remaining days',()=>{
    expect(monthPace(rows,7000000,'2026-10','2026-10-10')).toMatchObject({spent:2400000,fixed:2100000,flexible:300000,day:10,total:31,daysLeft:22,remaining:4600000,perDay:209090,projected:3030000});
  });
  it('has no projection for finished months and spreads the ceiling over a future month',()=>{
    expect(monthPace(rows,7000000,'2026-10','2026-11-02')).toMatchObject({daysLeft:0,perDay:null,projected:null});
    expect(monthPace([],7000000,'2026-12','2026-11-02')).toMatchObject({daysLeft:31,perDay:225806,projected:null});
  });
});
describe('budget status',()=>{
  it('warns when everyday spending is on pace to pass its budget',()=>{
    expect(budgetStatus(100000,200000,'Everyday','2026-10','2026-10-10')).toEqual({tone:'warn',projected:310000});
    expect(budgetStatus(50000,200000,'Everyday','2026-10','2026-10-10')).toEqual({tone:'ok',projected:155000});
    expect(budgetStatus(210000,200000,'Everyday','2026-10','2026-10-10')).toMatchObject({tone:'over'});
  });
  it('never extrapolates fixed bills, finished months or categories without a budget',()=>{
    expect(budgetStatus(2100000,2100000,'Fixed living','2026-10','2026-10-02')).toEqual({tone:'ok',projected:null});
    expect(budgetStatus(190000,200000,'Everyday','2026-09','2026-10-02')).toEqual({tone:'ok',projected:null});
    expect(budgetStatus(5000,0,'Everyday','2026-10','2026-10-10')).toEqual({tone:'none',projected:null});
  });
});
describe('activity and comparisons',()=>{
  it('groups by day using your share, with refunds reducing the total',()=>{
    const g=dayGroups([tx({date:'2026-10-02',amount:40000,share:10000,splitCount:4}),tx({date:'2026-10-03',amount:5000}),tx({date:'2026-10-03',amount:2000,kind:'refund'}),tx({date:'2026-10-03',amount:900000,kind:'income',category:'Salary',group:'Income'})]);
    expect(g.map(d=>[d.date,d.spent,d.items.length])).toEqual([['2026-10-03',3000,3],['2026-10-02',10000,1]]);
  });
  it('compares the same days of the previous month',()=>{
    const all=[tx({date:'2026-09-05',amount:10000}),tx({date:'2026-09-20',amount:99999}),tx({date:'2026-10-04',amount:7000})];
    expect(compareMonths(all,'2026-10','2026-10-10')).toEqual({previous:'2026-09',cutoff:10,now:7000,before:10000,comparable:true});
  });
  it('ranks payees and charts everyday spending without fixed bills',()=>{
    expect(topPayees([tx({date:'2026-10-01',amount:5000,description:'Swiggy'}),tx({date:'2026-10-02',amount:7000,description:'swiggy '}),tx({date:'2026-10-02',amount:9000,description:'Rent'})])).toEqual([{name:'Swiggy',total:12000,count:2},{name:'Rent',total:9000,count:1}]);
    const d=dailySeries([tx({date:'2026-10-01',amount:2100000,group:'Fixed living'}),tx({date:'2026-10-03',amount:4500})],'2026-10');
    expect([d.length,d[0],d[2]]).toEqual([31,0,4500]);
  });
});
