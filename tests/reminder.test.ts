import { describe, expect, it } from 'vitest';
import { postingsFor, type Transaction } from '../src/lib/ledger';
import { emptySnapshot, type Snapshot } from '../src/lib/mobile-store';
import { defaultPersonal } from '../src/lib/personal';
import { reminderSummary } from '../src/lib/reminder';
import { makeTransaction } from '../src/lib/validation';

const base=emptySnapshot();
function pay(id:string,date:string,over:Record<string,unknown>={},extra:Partial<Transaction>={}):Transaction{
  const t=makeTransaction({action:'save',id,date,description:'Netflix',amount:'649.00',kind:'expense',category:'Entertainment',account:'Bank account',oneTime:false,...over},base.categories);
  postingsFor(t);return {...t,...extra};
}
const snap=(transactions:Transaction[],more:Partial<Snapshot>={}):Snapshot=>({...base,transactions,...more});
const netflix=[pay('n1','2026-08-31'),pay('n2','2026-09-30'),pay('n3','2026-10-31')];

describe('evening reminder summary',()=>{
  it('records the latest day with an entry, ignoring deleted and future-dated ones',()=>{
    const s=snap([pay('a','2026-10-28'),pay('b','2026-10-30',{},{deleted:true}),pay('c','2026-11-05')]);
    expect(reminderSummary(s,'2026-10-30')).toEqual({lastEntry:'2026-10-28',toCheck:0,upcoming:[]});
    expect(reminderSummary(snap([]),'2026-10-30').lastEntry).toBe('');
  });
  it('counts entries to check, uncategorised spending and waiting suggestions',()=>{
    const flagged=pay('f','2026-10-29',{},{needsReview:true,reviewReasons:['Amount looks unusual']});
    const loose={...pay('u','2026-10-29'),category:null,group:null};
    const gone={...flagged,id:'g',deleted:true};
    const s=snap([flagged,loose,gone],{candidates:[{transaction:pay('c','2026-10-29'),possibleMatch:'',reason:'From a statement'}]});
    expect(reminderSummary(s,'2026-10-30').toCheck).toBe(3);
  });
  it('lists repeating payments due in the next week, with the amount written out',()=>{
    expect(reminderSummary(snap(netflix),'2026-11-25').upcoming).toEqual([{name:'Netflix',amount:'₹649',date:'2026-11-30'}]);
    expect(reminderSummary(snap(netflix),'2026-11-01').upcoming).toEqual([]);
    const hidden=snap(netflix,{personal:{...defaultPersonal('2026-10-30'),notRecurring:['netflix~monthly']}});
    expect(reminderSummary(hidden,'2026-11-25').upcoming).toEqual([]);
  });
});
