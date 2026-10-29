import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AccountMismatch, ensureDataOwner } from '../src/lib/account-owner';

class MemoryStorage {
  values=new Map<string,string>();
  get length(){return this.values.size;}
  key(i:number){return [...this.values.keys()][i]??null;}
  getItem(k:string){return this.values.get(k)??null;}
  setItem(k:string,v:string){this.values.set(k,v);}
  removeItem(k:string){this.values.delete(k);}
}
let storage:MemoryStorage;
beforeEach(()=>{storage=new MemoryStorage();vi.stubGlobal('localStorage',storage);vi.stubGlobal('window',{});});
afterEach(()=>vi.unstubAllGlobals());
it('binds the local ledger once and refuses a different account after sign-out',()=>{
  ensureDataOwner('alice');storage.setItem('paipai-account','null');
  expect(()=>ensureDataOwner('bob')).toThrow(AccountMismatch);
  expect(storage.getItem('paipai-data-owner')).toBe('alice');
  expect(()=>ensureDataOwner('alice')).not.toThrow();
});
it('migrates the previous owner from sync metadata without transferring the ledger',()=>{
  storage.setItem('paipai-sync:alice','{"cursor":5,"hashes":{}}');
  expect(()=>ensureDataOwner('bob')).toThrow(AccountMismatch);
  ensureDataOwner('alice');expect(storage.getItem('paipai-data-owner')).toBe('alice');
});
it('refuses ambiguous legacy ownership and fails closed when ownership cannot be stored',()=>{
  storage.setItem('paipai-sync:alice','{}');storage.setItem('paipai-sync:bob','{}');
  expect(()=>ensureDataOwner('alice')).toThrow(AccountMismatch);
  storage.values.clear();storage.setItem=()=>{throw new Error('Storage blocked');};
  expect(()=>ensureDataOwner('alice')).toThrow('Storage blocked');
});
it('keeps the native binding even if the WebView cache is reset',()=>{
  vi.stubGlobal('window',{PaisaNative:{dataOwner:()=> 'alice'}});
  expect(()=>ensureDataOwner('bob')).toThrow(AccountMismatch);
});
