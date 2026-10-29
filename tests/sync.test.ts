import { defaultCategories, defaultPersonal } from '../src/lib/personal';
import { describe, expect, it } from 'vitest';
import { applyRemote, markSynced, mergeDoc, mergeRecord, pendingChanges, validateRecord, type SyncRecord, type SyncState } from '../src/lib/sync';
import { snap, tx } from './fixtures/sync';

const NOW=1_800_000_000_000,fresh:SyncState={cursor:0,hashes:{}};
const synced=(s:ReturnType<typeof snap>):SyncState=>({...markSynced(fresh,pendingChanges(s,fresh,NOW)),cursor:7});
const keys=(r:SyncRecord[])=>r.map(x=>`${x.kind}:${x.id}`).sort();
const record=(id:string,updatedAt:number,amount=10000,deleted=false):SyncRecord=>({kind:'tx',id,data:deleted?null:tx(id,amount),updatedAt,deleted});

describe('pendingChanges',()=>{
  it('sends everything you made on the first sync, then nothing until something changes',()=>{
    const s=snap(tx('a'));
    expect(keys(pendingChanges(s,fresh,NOW))).toEqual(['doc:categories','tx:a']); // Empty lists stay local.
    expect(pendingChanges(s,synced(s),NOW)).toEqual([]);
  });
  it('sends an edit with its own edit time, and a removed transaction as a deletion',()=>{
    const state=synced(snap(tx('a'),tx('b')));
    expect(pendingChanges(snap(tx('a',20000,{updatedAt:1234})),state,NOW)).toEqual([
      {kind:'tx',id:'a',data:tx('a',20000,{updatedAt:1234}),updatedAt:1234,deleted:false},
      {kind:'tx',id:'b',data:null,updatedAt:NOW,deleted:true}]);
  });
  it('ignores key order and missing optional fields, so data back from the server never looks edited',()=>{
    const state=synced(snap(tx('a',10000,{item:undefined})));
    const reordered=Object.fromEntries(Object.entries(tx('a')).reverse()) as ReturnType<typeof tx>;
    expect(pendingChanges(snap(reordered),state,NOW)).toEqual([]);
  });
});

describe('applyRemote',()=>{
  it('adds, replaces and removes from server records, then has nothing left to push',()=>{
    const local=snap(tx('a'),tx('b')),state=synced(local);
    const categories=[{name:'Chai',group:'Everyday',kind:'expense',monthly_budget_paise:50000,legacy_names:[]}];
    const out=applyRemote(local,state,[record('a',500,77700),record('b',500,0,true),record('c',500),{kind:'doc',id:'categories',data:categories,updatedAt:500,deleted:false}],NOW);
    expect(out.snapshot.transactions.map(t=>`${t.id}:${t.amount}`)).toEqual(['a:77700','c:10000']);
    expect(out.snapshot.categories).toEqual(categories);
    expect(pendingChanges(out.snapshot,out.state,NOW)).toEqual([]);
  });
});

// TODO(me): these tests describe mergeRecord in src/lib/sync.ts. They fail until you implement it.
describe('mergeRecord (TODO(me))',()=>{
  it('takes the server copy when it is newer',()=>{const remote=record('a',200,2);expect(mergeRecord(record('a',100,1),remote)).toBe(remote);});
  it('keeps the local copy when it is newer',()=>{const local=record('a',300,1);expect(mergeRecord(local,record('a',200,2))).toBe(local);});
  it('lets the server win a tie, so every device ends up with the same data',()=>{const remote=record('a',200,2);expect(mergeRecord(record('a',200,1),remote)).toBe(remote);});
  it('treats a newer deletion like any newer edit',()=>{const remote=record('a',300,0,true);expect(mergeRecord(record('a',200,1),remote)).toBe(remote);});
  it('brings an entry back when the local edit is newer than the deletion',()=>{const local=record('a',400,1);expect(mergeRecord(local,record('a',300,0,true))).toBe(local);});
  it('keeps a newer unsynced local edit when the server sends an older copy',()=>{
    const state=synced(snap(tx('a'))),edited=snap(tx('a',55500,{updatedAt:900}));
    const out=applyRemote(edited,state,[record('a',800,11100)],NOW);
    expect(out.snapshot.transactions[0].amount).toBe(55500);
    expect(keys(pendingChanges(out.snapshot,out.state,NOW))).toEqual(['tx:a']);
  });
});

describe('a fresh install and settings edited in two places',()=>{
  it('never offers the categories a new install ships with',()=>{
    expect(pendingChanges({version:2,transactions:[],categories:defaultCategories(),candidates:[],analysis:{months:{}}},fresh,NOW)).toEqual([]);
  });
  it('merges categories by name: nothing from either side is lost, and the newer side wins a clash',()=>{
    const cat=(name:string,budget:number)=>({name,group:'Everyday',kind:'expense' as const,monthly_budget_paise:budget,legacy_names:[]});
    const mine=snap();mine.categories=[cat('Grocery',100),cat('Chai',50)];
    const out=applyRemote(mine,synced(snap()),[{kind:'doc',id:'categories',data:[cat('Grocery',300),cat('Fuel',0)],updatedAt:NOW-1,deleted:false}],NOW);
    expect(out.snapshot.categories.map(c=>[c.name,c.monthly_budget_paise])).toEqual([['Grocery',100],['Fuel',0],['Chai',50]]);
    expect(keys(pendingChanges(out.snapshot,out.state,NOW))).toEqual(['doc:categories']); // The merge goes back up.
  });
  it('joins SMS decisions and habits from both sides',()=>{
    expect(mergeDoc('capture',{since:'2026-10-01',seen:['a','b'],accounts:{XX12:'Cash'}},{since:'2026-09-01',seen:['b','c'],accounts:{XX34:'Bank'}},false))
      .toEqual({since:'2026-09-01',seen:['a','b','c'],accounts:{XX12:'Cash',XX34:'Bank'}});
    const p=(habit:string,day:string)=>({...defaultPersonal('2026-10-29'),habits:[{id:habit,name:habit,target:1,unit:'x'}],habitLogs:{[day]:{[habit]:1}}});
    const merged=mergeDoc('personal',p('gym','2026-10-01'),p('steps','2026-10-02'),true) as ReturnType<typeof p>;
    expect(merged.habits.map(h=>h.id)).toEqual(['steps','gym']);expect(Object.keys(merged.habitLogs).sort()).toEqual(['2026-10-01','2026-10-02']);
  });
});

describe('validateRecord',()=>{
  it('accepts a valid transaction and drops fields the app does not know',()=>{
    expect(validateRecord({...record('a',1),data:{...tx('a'),secret:'x'}}).data).toEqual(tx('a'));
  });
  it('refuses broken data, a mismatched id and unknown documents',()=>{
    expect(()=>validateRecord({...record('a',1),data:{...tx('a'),amount:-5}})).toThrow();
    expect(()=>validateRecord({...record('a',1),data:tx('b')})).toThrow(/does not match/);
    expect(()=>validateRecord({kind:'doc',id:'settings',data:{},updatedAt:1,deleted:false})).toThrow(/Unknown document/);
  });
  it('keeps no data for a deletion',()=>{expect(validateRecord({...record('a',1),deleted:true}).data).toBeNull();});
});
