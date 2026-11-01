import { and, asc, eq, gt, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { validateRecord, type SyncRecord } from '../lib/sync';
import type { DB } from './db';
import { records, syncState } from './db/schema';

export class SyncError extends Error{constructor(message:string,readonly status:number){super(message);}}
const bodySchema=z.object({protocol:z.literal(2).optional(),cursor:z.number().int().min(0),changes:z.array(z.unknown()).max(500)});
const columns={kind:records.kind,id:records.id,data:records.data,updatedAt:records.updatedAt,deleted:records.deleted,seq:records.seq};
const strip=(r:{kind:string;id:string;data:unknown;updatedAt:number;deleted:boolean}):SyncRecord=>({kind:r.kind as SyncRecord['kind'],id:r.id,data:r.data,updatedAt:r.updatedAt,deleted:r.deleted});
const PER_MINUTE=30;
export type Tx=Parameters<Parameters<DB['transaction']>[0]>[0];
/** Runs inside a push's transaction before it is written; the function it returns runs after. */
export type BeforeWrite=(tx:Tx,userId:string,changes:SyncRecord[])=>Promise<(()=>Promise<void>)|void>;

/** Locks the user's sync_state row and counts one request against their per-minute allowance (syncs and lookups together). */
async function turn(tx:Tx,userId:string,now:number){
  await tx.insert(syncState).values({userId}).onConflictDoNothing();
  const [state]=await tx.select().from(syncState).where(eq(syncState.userId,userId)).for('update');
  const fresh=now-state.windowStart>=60_000,count=fresh?1:state.windowCount+1;
  if(count>PER_MINUTE)throw new SyncError('Too many requests. Try again in a minute.',429);
  return {state,window:{windowStart:fresh?now:state.windowStart,windowCount:count}};
}
export const spendTurn=(db:DB,userId:string,now=Date.now())=>db.transaction(async tx=>{
  const {window}=await turn(tx,userId,now);await tx.update(syncState).set(window).where(eq(syncState.userId,userId));
});

/**
 * One round trip: store the device's changes, then return everything newer than its cursor.
 * Per record, the later updatedAt wins (ties keep the server copy), and losing pushes come back in `rejected`.
 * Each user's pushes are serialised by locking their sync_state row, so seq values commit in order and a
 * cursor never skips a change.
 */
export async function pushPull(db:DB,userId:string,input:unknown,{pullLimit=500,now=Date.now(),beforeWrite}:{pullLimit?:number;now?:number;beforeWrite?:BeforeWrite}={}){
  const body=bodySchema.safeParse(input);
  if(!body.success)throw new SyncError('Invalid sync request.',400);
  const latest=new Map<string,SyncRecord>();
  for(const raw of body.data.changes){
    let c:SyncRecord;
    try{c=validateRecord(raw);}catch{throw new SyncError('Invalid sync data.',400);}
    const seen=latest.get(`${c.kind}:${c.id}`);
    if(!seen||c.updatedAt>seen.updatedAt)latest.set(`${c.kind}:${c.id}`,c);
  }
  const changes=[...latest.values()];
  const written=await db.transaction(async tx=>{
    const {state,window}=await turn(tx,userId,now);
  if(body.data.protocol!==2){
    const carriesNewData=changes.some(c=>!c.deleted&&(c.kind==='doc'&&c.id==='preferences'||c.kind==='tx'&&!!(c.data as {fx?:unknown})?.fx));
    const stored=await tx.select({id:records.id}).from(records).where(and(eq(records.userId,userId),eq(records.deleted,false),sql`((${records.kind} = 'doc' and ${records.id} = 'preferences') or (${records.kind} = 'tx' and ${records.data} ? 'fx'))`)).limit(1);
    if(carriesNewData||stored.length)throw new SyncError('Update PaiPai or reload the web app to sync currency and setup data safely.',409);
  }

    const after=await beforeWrite?.(tx,userId,changes);
    let seq=state.seq;
    const rows=changes.length?await tx.insert(records).values(changes.map(c=>({userId,kind:c.kind,id:c.id,data:c.data,updatedAt:c.updatedAt,deleted:c.deleted,seq:++seq})))
      .onConflictDoUpdate({target:[records.userId,records.kind,records.id],
        set:{data:sql`excluded.data`,updatedAt:sql`excluded.updated_at`,deleted:sql`excluded.deleted`,seq:sql`excluded.seq`},
        setWhere:sql`${records.updatedAt} < excluded.updated_at`})
      .returning({kind:records.kind,id:records.id}):[];
    await tx.update(syncState).set({seq,...window}).where(eq(syncState.userId,userId));
    await after?.();
    return new Set(rows.map(r=>`${r.kind}:${r.id}`));
  });
  const lost=changes.filter(c=>!written.has(`${c.kind}:${c.id}`));
  const rejected=lost.length?(await db.select(columns).from(records).where(and(eq(records.userId,userId),inArray(records.id,lost.map(c=>c.id)))))
    .filter(r=>lost.some(c=>c.kind===r.kind&&c.id===r.id)):[];
  const page=await db.select(columns).from(records).where(and(eq(records.userId,userId),gt(records.seq,body.data.cursor))).orderBy(asc(records.seq)).limit(pullLimit+1);
  const shown=page.slice(0,pullLimit);
  return {cursor:shown.at(-1)?.seq??body.data.cursor,more:page.length>pullLimit,changes:shown.map(strip),rejected:rejected.map(strip)};
}
