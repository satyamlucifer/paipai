import { describe, expect, it } from 'vitest';
import { textFingerprint } from '../src/capture/sms';
import { possibleDuplicates, preferredKeep } from '../src/lib/duplicates';
import { postingsFor, type Transaction } from '../src/lib/ledger';
import { applyLocalChange, emptySnapshot, validateSnapshot } from '../src/lib/mobile-store';
import { makeTransaction } from '../src/lib/validation';

const base=emptySnapshot();
function entry(id:string,over:Record<string,unknown>={},extra:Partial<Transaction>={}):Transaction{
  const t=makeTransaction({action:'save',id,date:'2026-10-28',description:'Tea stall',amount:'40.00',kind:'expense',category:'Grocery',account:'Bank account',oneTime:false,...over},base.categories);
  postingsFor(t);return {...t,...extra};
}
const sms=(id:string,over:Record<string,unknown>={},extra:Partial<Transaction>={})=>entry(id,over,{source:'sms',captureId:textFingerprint(id),...extra});
const snap=(...ts:Transaction[])=>validateSnapshot({...base,transactions:ts});
const keys=(ts:Transaction[])=>possibleDuplicates(ts).map(p=>p.key);

describe('possible duplicates',()=>{
  it('flags one payment recorded through two channels, up to a day apart',()=>{
    expect(keys([entry('m1'),sms('s1',{date:'2026-10-29'})])).toEqual(['m1|s1']);
    expect(keys([sms('s1'),entry('st1',{},{source:'statement'})])).toEqual(['s1|st1']);
  });
  it('flags a manual entry saved twice, but not two manual purchases that differ',()=>{
    expect(keys([entry('a'),entry('b',{description:' tea STALL '})])).toEqual(['a|b']);
    expect(keys([entry('a'),entry('b',{description:'Bakery'})])).toEqual([]);
    expect(keys([entry('a'),entry('b',{date:'2026-10-29'})])).toEqual([]);
  });
  it('never flags separate bank alerts, statement rows, other payees or other references',()=>{
    expect(keys([sms('s1'),sms('s2')])).toEqual([]);
    expect(keys([entry('a',{},{source:'statement'}),entry('b',{},{source:'statement'})])).toEqual([]);
    expect(keys([entry('m1',{payeeId:'raja@okbank'}),sms('s1',{payeeId:'ravi@okbank'})])).toEqual([]);
    expect(keys([entry('m1',{bankReference:'412345678901'}),sms('s1',{bankReference:'412345678902'})])).toEqual([]);
  });
  it('needs the same account, direction and amount, within a day, and both entries live',()=>{
    for(const other of [sms('s1',{account:'Cash'}),sms('s1',{amount:'40.01'}),sms('s1',{kind:'income',category:'Salary'}),sms('s1',{date:'2026-10-30'}),sms('s1',{},{deleted:true})])
      expect(keys([entry('m1'),other])).toEqual([]);
  });
  it('suggests keeping the entry you put more into',()=>{
    const split=entry('m1',{splitWith:['Asha']}),plain=sms('s1');
    expect(preferredKeep(plain,split).id).toBe('m1');
    expect(preferredKeep(sms('s1'),entry('m2',{tags:['chai']})).id).toBe('m2');
  });
});

describe('merging and keeping apart',()=>{
  const now=1_800_000_000_000;
  it('keeps your entry, adds the bank details and moves the other to Recently deleted',()=>{
    const data=snap(entry('m1',{splitWith:['Asha'],tags:['chai']}),sms('s1',{bankReference:'412345678901',payeeId:'raja@okbank',tags:['tea']}));
    const out=applyLocalChange(data,{action:'merge-duplicate',keep:'m1',drop:'s1'},now);
    const kept=out.transactions.find(t=>t.id==='m1')!,dropped=out.transactions.find(t=>t.id==='s1')!;
    expect(kept).toMatchObject({bankReference:'412345678901',payeeId:'raja@okbank',captureId:textFingerprint('s1'),share:2000,updatedAt:now});
    expect(kept.tags).toEqual(['chai','tea']);
    expect(dropped).toMatchObject({deleted:true,updatedAt:now});
    expect(possibleDuplicates(out.transactions)).toEqual([]);
    expect(applyLocalChange(out,{action:'restore',id:'s1'},now+1).transactions.find(t=>t.id==='s1')!.deleted).toBe(false);
  });
  it('refuses to merge entries that are not the same payment',()=>{
    const data=snap(entry('m1'),sms('s1',{amount:'45.00'}));
    expect(()=>applyLocalChange(data,{action:'merge-duplicate',keep:'m1',drop:'s1'},now)).toThrow(/same payment/);
    expect(()=>applyLocalChange(data,{action:'merge-duplicate',keep:'m1',drop:'m1'},now)).toThrow();
  });
  it('remembers "keep both" on both entries, also after editing one',()=>{
    const out=applyLocalChange(snap(entry('m1'),sms('s1')),{action:'keep-separate',ids:['m1','s1']},now);
    expect(possibleDuplicates(out.transactions)).toEqual([]);
    expect(out.transactions.every(t=>t.updatedAt===now)).toBe(true);
    const edited=applyLocalChange(out,{action:'save',id:'m1',date:'2026-10-28',description:'Tea stall',amount:'40.00',kind:'expense',category:'Grocery',account:'Bank account',oneTime:false,note:'evening'},now+1);
    expect(possibleDuplicates(edited.transactions)).toEqual([]);
  });
});
