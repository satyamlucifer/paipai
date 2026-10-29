import { isPhoneApp } from './client-data';

const OWNER='paipai-data-owner';
export class AccountMismatch extends Error {
  constructor(){super('This device’s ledger belongs to another Google account. Sign in with that account, or export your records and clear this app’s data before switching accounts.');}
}
/** A ledger is bound to its first account. Per-account cursors alone do not isolate
 * the shared local ledger. Persist the binding before allowing any sync request. */
export function ensureDataOwner(accountId:string):void {
  const native=isPhoneApp()?window.PaisaNative:undefined;
  let owner=native?.dataOwner?.()||localStorage.getItem(OWNER);
  if(!owner){
    // Migrate existing installations, including those signed out before this fix.
    const cached=localStorage.getItem('paipai-account');
    const previous=cached?JSON.parse(cached)?.id:undefined;
    const ids=new Set<string>();
    if(previous)ids.add(previous);
    for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(key?.startsWith('paipai-sync:'))ids.add(key.slice('paipai-sync:'.length));}
    if(ids.size>1)throw new AccountMismatch();
    owner=[...ids][0]||accountId;
  }
  if(owner!==accountId)throw new AccountMismatch();
  if(native?.claimDataOwner){const result=JSON.parse(native.claimDataOwner(accountId));if(!result.ok)throw new AccountMismatch();}
  // Storage failures are deliberate errors: an unrecorded owner is unsafe to sync.
  localStorage.setItem(OWNER,accountId);
}
