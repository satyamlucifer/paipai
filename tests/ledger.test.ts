import { describe, expect, it } from 'vitest';
import { parseMoney, peopleOf, postingsFor, splitAmount, summarize, type Category, type Transaction } from '../src/lib/ledger';
import { applyLocalChange, validateSnapshot, type Snapshot } from '../src/lib/mobile-store';
import { defaultCategories } from '../src/lib/personal';

const categories:Category[]=defaultCategories();
const t=(id:string,amount:number,extra:Partial<Transaction>={}):Transaction=>({id,date:'2026-10-10',description:id,kind:'expense',category:'Grocery',group:'Everyday',amount,share:amount,splitCount:1,oneTime:false,
  needsReview:false,account:'Cash',destination:'',person:null,note:'',source:'manual',confidence:'Confirmed',lateNight:false,fee:0,paidVia:'Cash',reviewReasons:[],...extra});
const snap=(...transactions:Transaction[]):Snapshot=>({version:2,transactions,categories,candidates:[],analysis:{months:{}}});
const entry={action:'save',date:'2026-10-10',description:'Dinner',amount:'300',kind:'expense',category:'Restaurants & delivery',account:'Cash',splitCount:1,oneTime:false};

describe('exact money and accounting',()=>{
  it('parses decimal rupees without floating point multiplication',()=>{
    expect(parseMoney('1,70,000.29')).toBe(17000029);
    expect(parseMoney('0.01')).toBe(1);
    for(const v of ['-1','1.001','1e3','Infinity','','NaN','1,2'])expect(()=>parseMoney(v)).toThrow();
  });
  it('assigns leftover paise to the payer and conserves the full amount',()=>{
    expect(splitAmount(39299,[1,1,1,1])).toEqual([9827,9824,9824,9824]);
    expect(splitAmount(10,[1,2,3])).toEqual([2,3,5]);
    expect(()=>splitAmount(10,[0,0])).toThrow();
  });
  it('does not turn transfers, bills or settle-ups into spending',()=>{
    const rows=[t('tr',5000,{kind:'transfer',category:null,group:null,destination:'UPI Lite'}),t('bill',5000,{kind:'card_payment',category:null,group:null,destination:'Credit card'}),
      t('back',5000,{kind:'settle_up',category:null,group:null,person:'Asha'})];
    for(const r of rows)expect(postingsFor(r).reduce((n,p)=>n+p.amount,0)).toBe(0);
    expect(summarize(rows,categories,'2026-10').spent).toBe(0);
  });
  it('applies refunds to the original category and excludes deleted transactions',()=>{
    const original=t('buy',10000),refund=t('refund',2000,{kind:'refund'});
    expect(summarize([original,refund],categories,'2026-10').spent).toBe(8000);
    expect(summarize([{...original,deleted:true}],categories,'2026-10').spent).toBe(0);
  });
});

describe('splits name the people who share them',()=>{
  it('counts only your share and books the rest to each person',()=>{
    const d=applyLocalChange(snap(),{...entry,id:'dinner',splitWith:['Asha','Ravi']});
    const s=d.transactions[0];
    expect(s).toMatchObject({splitCount:3,share:10000,splitWith:['Asha','Ravi']});
    expect(postingsFor(s).filter(p=>p.account.startsWith('person:'))).toEqual([{account:'person:Asha',amount:10000},{account:'person:Ravi',amount:10000}]);
    const sum=summarize(d.transactions,categories,'2026-10');
    expect(sum.spent).toBe(10000);expect(sum.shared).toMatchObject({fronted:20000,people:{Asha:10000,Ravi:10000}});
  });
  it('settling up reduces what that person owes',()=>{
    let d=applyLocalChange(snap(),{...entry,id:'dinner',splitWith:['Asha']});
    d=applyLocalChange(d,{...entry,id:'back',kind:'settle_up',category:null,person:'Asha',amount:'150'});
    expect(summarize(d.transactions,categories,'2026-10').shared).toMatchObject({fronted:15000,received:15000,net:0,people:{Asha:0}});
    expect(peopleOf(d.transactions)).toEqual(['Asha']);
  });
  it('a shared deposit is an asset, not spending',()=>{
    const d=applyLocalChange(snap(),{...entry,id:'dep',kind:'deposit',category:null,amount:'40000',splitWith:['Asha']});
    expect(postingsFor(d.transactions[0])).toContainEqual({account:'asset:Deposit',amount:2000000});
    expect(summarize(d.transactions,categories,'2026-10')).toMatchObject({spent:0,shared:{depositShare:2000000}});
  });
  it('refuses a split without names, the same person twice, or a settle-up from nobody',()=>{
    expect(()=>applyLocalChange(snap(),{...entry,id:'x',splitCount:4})).toThrow('Choose who you split with.');
    expect(()=>applyLocalChange(snap(),{...entry,id:'x',splitWith:['Asha','asha']})).toThrow('only once');
    expect(()=>applyLocalChange(snap(),{...entry,id:'x',kind:'settle_up',category:null})).toThrow('Choose the person who paid you.');
  });
  it('an edit that sends only the share count keeps the names it had',()=>{
    let d=applyLocalChange(snap(),{...entry,id:'dinner',splitWith:['Asha','Ravi']});
    d=applyLocalChange(d,{...entry,id:'dinner',amount:'600',splitCount:3});
    expect(d.transactions[0]).toMatchObject({splitWith:['Asha','Ravi'],share:20000});
  });
  it('names older unnamed splits after the people you settled up with, in order of first appearance',()=>{
    const old=snap(t('back1',100,{kind:'settle_up',category:null,group:null,person:'Ravi',date:'2026-09-01'}),t('back2',100,{kind:'settle_up',category:null,group:null,person:'Asha',date:'2026-09-02'}),
      t('rent',40000,{share:10000,splitCount:4}));
    const s=validateSnapshot(JSON.parse(JSON.stringify(old)));
    expect(s.transactions.find(x=>x.id==='rent')!.splitWith).toEqual(['Ravi','Asha','Person 4']);
    expect(postingsFor(s.transactions.find(x=>x.id==='rent')!).reduce((n,p)=>n+p.amount,0)).toBe(0);
  });
});
