import { describe, expect, it } from 'vitest';
import { applyLocalChange, parseBackup, validateSnapshot, type Snapshot } from '../src/lib/mobile-store';
import { summarize } from '../src/lib/ledger';
const initial:Snapshot={transactions:[],categories:[{name:'Grocery',group:'Everyday',kind:'expense',monthly_budget_paise:400000,legacy_names:[]}],candidates:[],analysis:{months:{}}};
const input={action:'save',id:'phone-test',date:'2026-10-24',description:'Shared staples',amount:'392.99',kind:'expense',category:'Grocery',account:'Bank account',splitWith:['Asha','Ravi','Meera'],oneTime:false};
describe('offline phone storage',()=>{
  it('saves exact shared amounts and remains idempotent on retry',()=>{
    const saved=applyLocalChange(initial,input);
    expect(initial.transactions).toHaveLength(0);
    expect(saved.transactions[0].share).toBe(9827);
    expect(summarize(saved.transactions,saved.categories,'2026-10').spent).toBe(9827);
    expect(applyLocalChange(saved,input).transactions).toHaveLength(1);
    expect(validateSnapshot(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  });
  it('edits, deletes and restores without losing other records',()=>{
    const saved=applyLocalChange(initial,input);
    const edited=applyLocalChange(saved,{...input,amount:'40',splitWith:[]});
    expect(edited.transactions[0].share).toBe(4000);
    const deleted=applyLocalChange(edited,{action:'delete',id:'phone-test'});
    expect(summarize(deleted.transactions,deleted.categories,'2026-10').spent).toBe(0);
    expect(applyLocalChange(deleted,{action:'restore',id:'phone-test'}).transactions[0].deleted).toBe(false);
  });
  it('rejects invalid writes and damaged snapshots without replacing good data',()=>{
    expect(()=>applyLocalChange(initial,{...input,amount:'1.999'})).toThrow();
    expect(()=>applyLocalChange(initial,{action:'delete',id:'missing'})).toThrow();
    expect(()=>validateSnapshot({transactions:[]})).toThrow();
    expect(()=>validateSnapshot({...initial,version:99})).toThrow();
    expect(initial.transactions).toHaveLength(0);
  });
  it('updates budgets and explicitly resolves held duplicates',()=>{
    const saved=applyLocalChange(initial,input);
    const held={...initial,candidates:[{transaction:saved.transactions[0],possibleMatch:'other',reason:'Check'}]};
    expect(applyLocalChange(held,{action:'candidate',id:'phone-test',decision:'separate'}).transactions).toHaveLength(1);
    expect(applyLocalChange(held,{action:'candidate',id:'phone-test',decision:'duplicate'}).transactions).toHaveLength(0);
    expect(applyLocalChange(initial,{action:'budget',category:'Grocery',amount:'4500'}).categories[0].monthly_budget_paise).toBe(450000);
  });
});
describe('backup import',()=>{
  it('accepts a computer JSON export and drops its export metadata',()=>{
    const saved=applyLocalChange(initial,input);
    const exported=JSON.stringify({version:1,exportedAt:'2026-10-24T08:00:00.000Z',...saved},null,2);
    expect(parseBackup(exported)).toEqual({version:1,...saved});
  });
  it('rejects files that are not usable Paisa backups',()=>{
    expect(()=>parseBackup('not json')).toThrow('not a PaiPai backup');
    expect(()=>parseBackup(JSON.stringify({...initial,version:99}))).toThrow('could not be read');
    expect(()=>parseBackup(JSON.stringify({transactions:[]}))).toThrow('could not be read');
    const saved=applyLocalChange(initial,input);
    expect(()=>parseBackup(JSON.stringify({...saved,transactions:[...saved.transactions,...saved.transactions]}))).toThrow('could not be read');
  });
});
