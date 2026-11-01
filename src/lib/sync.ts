import { convertMinor, foreignShare } from './currency';
import { z } from 'zod';
import { textFingerprint, type CaptureState } from '../capture/sms';
import { extendedTransactionSchema, snapshotSchema, type Snapshot } from './mobile-store';
import { defaultCategories, type PersonalState } from './personal';
import { mergePortfolio, type Portfolio } from './portfolio';

/** What travels between a device and the server: one transaction, or one whole settings document. */
export type SyncRecord={kind:'tx'|'doc';id:string;data:unknown;updatedAt:number;deleted:boolean};
/** Per-device bookkeeping: the server cursor and a fingerprint of each record as last synced. It lives outside
 *  the snapshot, so backups and exports never carry it. */
export type SyncState={cursor:number;hashes:Record<string,string>};

export const DOCS=['categories','personal','capture','candidates','analysis','imports','portfolio','preferences'] as const;
type Doc=typeof DOCS[number];
type Local=Omit<SyncRecord,'updatedAt'|'deleted'>;
const docSchemas:Record<Doc,z.ZodType>={preferences:snapshotSchema.shape.preferences.unwrap(),imports:snapshotSchema.shape.imports.unwrap(),portfolio:snapshotSchema.shape.portfolio.unwrap(),categories:snapshotSchema.shape.categories,personal:snapshotSchema.shape.personal.unwrap(),
  capture:snapshotSchema.shape.capture.unwrap(),candidates:snapshotSchema.shape.candidates,analysis:snapshotSchema.shape.analysis};
const recordSchema=z.object({kind:z.enum(['tx','doc']),id:z.string().min(1).max(100),data:z.unknown(),updatedAt:z.number().int().min(0),deleted:z.boolean()});
const keyOf=(r:{kind:string;id:string})=>`${r.kind}:${r.id}`;

/** JSON with sorted keys and no undefined fields, so equal data always hashes the same (Postgres reorders JSON keys). */
function stable(v:unknown):string{
  if(Array.isArray(v))return `[${v.map(stable).join(',')}]`;
  if(v&&typeof v==='object')return `{${Object.entries(v).filter(([,x])=>x!==undefined).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,x])=>`${JSON.stringify(k)}:${stable(x)}`).join(',')}}`;
  return JSON.stringify(v)??'null';
}
export const hashOf=(data:unknown)=>textFingerprint(stable(data));

function recordsOf(s:Snapshot){
  const out=new Map<string,Local>();
  for(const t of s.transactions)out.set(`tx:${t.id}`,{kind:'tx',id:t.id,data:t});
  for(const d of DOCS)if(s[d]!==undefined)out.set(`doc:${d}`,{kind:'doc',id:d,data:s[d]});
  return out;
}

/** A settings document exactly as a new install ships it. Never offered to the server, so an empty phone or browser
 *  can't put generic defaults in front of an account's real ones. */
const untouched=(id:string,data:unknown)=>id==='categories'?hashOf(data)===hashOf(defaultCategories()):
  id==='candidates'?Array.isArray(data)&&!data.length:id==='analysis'?!Object.keys((data as {months?:object}).months||{}).length:false;

/** This device's version of a record if it changed since the last sync. A transaction carries its own edit time.
 *  A record this device has never synced counts as oldest (0): it can't replace what the account already holds. */
function localChange(k:string,mine:Local|undefined,state:SyncState,now:number):SyncRecord|undefined{
  const last=state.hashes[k];
  if(!mine){if(!last)return undefined;const i=k.indexOf(':');return {kind:k.slice(0,i) as SyncRecord['kind'],id:k.slice(i+1),data:null,updatedAt:now,deleted:true};}
  if(last===hashOf(mine.data)||!last&&mine.kind==='doc'&&untouched(mine.id,mine.data))return undefined;
  const own=mine.kind==='tx'?(mine.data as {updatedAt?:number}).updatedAt:undefined;
  return {...mine,updatedAt:own||(last?now:0),deleted:false};
}

/** Records to push: added, edited, or gone since the last sync (gone ones as deletions). */
export function pendingChanges(s:Snapshot,state:SyncState,now:number):SyncRecord[]{
  const current=recordsOf(s);
  return [...new Set([...current.keys(),...Object.keys(state.hashes)])].flatMap(k=>localChange(k,current.get(k),state,now)??[]);
}

/** Remembers what the server now holds, so those records aren't pushed again. */
export function markSynced(state:SyncState,synced:SyncRecord[]):SyncState{
  const hashes={...state.hashes};
  for(const r of synced){if(r.deleted)delete hashes[keyOf(r)];else hashes[keyOf(r)]=hashOf(r.data);}
  return {...state,hashes};
}

/** Applies records pulled from the server. Where this device has an unpushed change to the same record, settings
 *  documents are merged (nothing on either side is lost) and everything else goes to mergeRecord. Whatever this device
 *  keeps or merged stays pending for the next push. */
export function applyRemote(s:Snapshot,state:SyncState,remote:SyncRecord[],now:number):{snapshot:Snapshot;state:SyncState}{
  const current=recordsOf(s),txs=new Map(s.transactions.map(t=>[t.id,t])),docs:Partial<Record<Doc,unknown>>={},applied:SyncRecord[]=[];
  for(const r of remote){
    const local=localChange(keyOf(r),current.get(keyOf(r)),state,now);
    if(local&&r.kind==='doc'&&!local.deleted&&!r.deleted&&MERGED.has(r.id)){docs[r.id as Doc]=mergeDoc(r.id as Doc,local.data,r.data,local.updatedAt>r.updatedAt);applied.push(r);continue;}
    if(local&&mergeRecord(local,r)!==r)continue;
    if(r.kind==='tx'){if(r.deleted)txs.delete(r.id);else txs.set(r.id,r.data as Snapshot['transactions'][number]);}
    else docs[r.id as Doc]=r.deleted?undefined:r.data;
    applied.push(r);
  }
  return {snapshot:{...s,...docs,transactions:[...txs.values()]} as Snapshot,state:markSynced(state,applied)};
}

/** Later edits win; equal timestamps use the server copy so devices converge. */
export function mergeRecord(local:SyncRecord,remote:SyncRecord):SyncRecord{
  return local.updatedAt>remote.updatedAt?local:remote;
}

const MERGED=new Set(['categories','capture','candidates','personal','imports','portfolio','preferences']);
const unionBy=<T>(older:T[],newer:T[],key:(x:T)=>string)=>{const m=new Map(older.map(x=>[key(x),x]));for(const x of newer)m.set(key(x),x);return [...m.values()];};
/** Combines two versions of a settings document. Items are joined by name or id, and where both sides have the same
 *  item the newer side's version wins. The plan and the SMS start date come from the newer side. */
export function mergeDoc(id:Doc,local:unknown,remote:unknown,localNewer:boolean):unknown{
  const [older,newer]=localNewer?[remote,local]:[local,remote];
  if(id==='categories')return unionBy(older as Snapshot['categories'],newer as Snapshot['categories'],c=>c.name.toLowerCase());
  if(id==='candidates')return unionBy(older as Snapshot['candidates'],newer as Snapshot['candidates'],c=>c.transaction.id);
  if(id==='preferences'){const o=older as NonNullable<Snapshot['preferences']>,n=newer as NonNullable<Snapshot['preferences']>;return {...n,onboarding:n.onboarding||o.onboarding,rates:{...n.rates,...o.rates},recentCurrencies:[...new Set([...n.recentCurrencies,...o.recentCurrencies])].slice(0,12)};}
  if(id==='portfolio')return mergePortfolio(older as Portfolio,newer as Portfolio);
  if(id==='imports')return {seen:[...new Set([...(older as {seen:string[]}).seen,...(newer as {seen:string[]}).seen])]};
  if(id==='capture'){const o=older as CaptureState,n=newer as CaptureState;return {since:n.since,seen:[...new Set([...o.seen,...n.seen])],accounts:{...o.accounts,...n.accounts}};}
  if(id==='personal'){
    const o=older as PersonalState,n=newer as PersonalState,months={...o.monthBudgets},logs={...o.habitLogs};
    for(const [m,b] of Object.entries(n.monthBudgets))months[m]={...months[m],...b};
    for(const [d,l] of Object.entries(n.habitLogs))logs[d]={...logs[d],...l};
    return {...n,monthBudgets:months,habitLogs:logs,habits:unionBy(o.habits,n.habits,h=>h.id),tasks:unionBy(o.tasks,n.tasks,t=>t.id),
      ...(o.notRecurring||n.notRecurring?{notRecurring:[...new Set([...(o.notRecurring||[]),...(n.notRecurring||[])])]}:{})};
  }
  return newer;
}

/** Checks a record with the app's own schemas. Unknown fields are dropped, and deletions keep no data. */
export function validateRecord(input:unknown):SyncRecord{
  const r=recordSchema.parse(input);
  if(r.deleted)return {...r,data:null};
  if(r.kind==='tx'){const t=extendedTransactionSchema.parse(r.data);if(t.id!==r.id)throw new Error('Record id does not match the transaction.');if(t.fx&&(t.fx.quote.from!==t.fx.currency||t.fx.quote.to!=='INR'||t.fx.quote.requestedDate!==t.date||convertMinor(t.fx.minor,t.fx.currency,'INR',t.fx.quote.rate)!==t.amount||foreignShare(t.amount,t.fx.minor,t.splitCount)!==t.share))throw new Error('Invalid original currency or conversion.');return {...r,data:t};}
  if(!(DOCS as readonly string[]).includes(r.id))throw new Error(`Unknown document ${r.id}.`);
  return {...r,data:docSchemas[r.id as Doc].parse(r.data)};
}
