import type { Category } from './ledger';
import { validateSnapshot, type Snapshot } from './mobile-store';
import { applyRemote, hashOf, markSynced, pendingChanges, type SyncRecord, type SyncState } from './sync';

export interface SyncResponse {cursor:number;more:boolean;changes:SyncRecord[];rejected:SyncRecord[]}
/** Where a device keeps its data and how it reaches the server. Reads and writes are synchronous (the phone bridge
 *  is), so each step below reads, merges and saves without another change slipping in between. */
export interface SyncIO {
  send(body:{protocol?:2;cursor:number;changes:SyncRecord[]}):Promise<SyncResponse>;
  read():Snapshot;write(s:Snapshot):void;
  readState():SyncState;writeState(s:SyncState):void;
}
export const freshState=():SyncState=>({cursor:0,hashes:{}});
const BATCH=500,MAX_ROUNDS=200;
const keyOf=(r:{kind:string;id:string})=>`${r.kind}:${r.id}`;

/**
 * One full sync. It downloads until it has caught up with the account, and only then uploads what this device changed,
 * so a new phone or browser learns the account's data before it offers anything of its own. Every response is merged
 * into the latest local data: an entry you edit while a request is in flight is kept, and goes up in the next round.
 */
export async function syncOnce(io:SyncIO,now:()=>number=Date.now):Promise<{pulled:number;pushed:number}>{
  let pulled=0,pushed=0,caughtUp=false;const held=new Set<string>();
  for(let round=0;;round++){
    if(round>=MAX_ROUNDS)throw new Error('Sync did not finish. Try again.');
    const state=io.readState(),pending=caughtUp?pendingChanges(io.read(),state,now()).filter(c=>!held.has(keyOf(c))).slice(0,BATCH):[];
    if(caughtUp&&!pending.length)return {pulled,pushed};
    const r=await io.send({protocol:2,cursor:state.cursor,changes:pending});
    // A server older than this app drops fields it doesn't know yet, so its copy of what was just sent comes back smaller.
    // Keep this device's copy and offer it again on a later sync, instead of letting the smaller copy overwrite it.
    const sent=new Map(pending.map(c=>[keyOf(c),c]));
    for(const c of r.changes){const p=sent.get(keyOf(c));if(p&&!p.deleted&&!c.deleted&&p.updatedAt===c.updatedAt&&hashOf(p.data)!==hashOf(c.data))held.add(keyOf(c));}
    const lost=new Set(r.rejected.map(keyOf)),stored=pending.filter(c=>!lost.has(keyOf(c))&&!held.has(keyOf(c)));
    const out=applyRemote(io.read(),markSynced(io.readState(),stored),[...r.rejected,...r.changes.filter(c=>!held.has(keyOf(c)))],now());
    io.write(validateSnapshot(repair(out.snapshot,now())));io.writeState({...out.state,cursor:r.cursor});
    pulled+=r.changes.length;pushed+=stored.length;caughtUp=!r.more;
  }
}
export const pendingCount=(io:Pick<SyncIO,'read'|'readState'>,now=Date.now())=>pendingChanges(io.read(),io.readState(),now).length;

/** Keeps data merged from several devices consistent before it is saved: every category an entry uses exists, with the
 *  entry's group, and a held duplicate that another device already added is dropped. A fixed entry counts as edited now. */
export function repair(s:Snapshot,now:number):Snapshot{
  const cats=new Map(s.categories.map(c=>[c.name,c])),added:Category[]=[];
  const transactions=s.transactions.map(t=>{
    if(!t.category)return t;
    const c=cats.get(t.category),kind=t.kind==='refund'?'expense':t.kind;
    if(!c){const n={name:t.category,group:t.group||'Everyday',kind,monthly_budget_paise:0,legacy_names:[]};cats.set(n.name,n);added.push(n);return t;}
    return c.group!==t.group&&c.kind===kind?{...t,group:c.group,updatedAt:now}:t;
  });
  const ids=new Set(transactions.map(t=>t.id));
  return {...s,categories:[...s.categories,...added],transactions,candidates:s.candidates.filter(c=>!ids.has(c.transaction.id))};
}
