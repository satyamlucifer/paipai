import { createHmac } from 'node:crypto';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { cleanTags, isVpa, type CommunityHint } from '../lib/payees';
import type { DB } from './db';
import { communityConsent, payeeVotes, records, syncState } from './db/schema';
import { SyncError, spendTurn, type BeforeWrite, type Tx } from './sync';

/* The community payee directory: "most people who pay shop42@okicici file it under Tea & snacks".
 * Only users who opted in contribute, and only through their payments: one vote per user per UPI ID, taken from
 * their latest expense to it. A vote keeps the category, its group and cleaned tags under a keyed hash of the UPI ID.
 * A suggestion needs at least MIN_USERS agreeing users who are also a majority of everyone who voted, so one
 * person's private label for a friend's UPI ID never reaches anyone else. */
export const MIN_USERS=5;
export const payeeHash=(secret:string,vpa:string)=>createHmac('sha256',secret).update(`paipai-payee-v1:${vpa.toLowerCase()}`).digest('base64url');
const payeeOf=sql<string|null>`${records.data}->>'payeeId'`;

/** Recomputes the user's votes for these UPI IDs ('all': every UPI ID they have paid) from their latest expense to each. */
async function refreshVotes(tx:Tx,userId:string,vpas:string[]|'all',secret:string,now:number){
  const latest=await tx.selectDistinctOn([payeeOf],{vpa:payeeOf,data:records.data}).from(records)
    .where(and(eq(records.userId,userId),eq(records.kind,'tx'),eq(records.deleted,false),sql`${records.data}->>'kind' = 'expense'`,
      vpas==='all'?sql`${payeeOf} like '%@%'`:inArray(payeeOf,vpas)))
    .orderBy(payeeOf,desc(records.updatedAt));
  const votes=new Map<string,typeof payeeVotes.$inferInsert>();
  for(const r of latest){
    const t=r.data as {category?:string|null;group?:string|null;tags?:string[]};
    if(r.vpa&&isVpa(r.vpa)&&t.category&&t.group)votes.set(r.vpa,{payeeHash:payeeHash(secret,r.vpa),userId,category:t.category,categoryGroup:t.group,tags:cleanTags(t.tags||[]),updatedAt:now});
  }
  const gone=vpas==='all'?[]:vpas.filter(v=>!votes.has(v)).map(v=>payeeHash(secret,v));
  if(gone.length)await tx.delete(payeeVotes).where(and(eq(payeeVotes.userId,userId),inArray(payeeVotes.payeeHash,gone)));
  if(votes.size)await tx.insert(payeeVotes).values([...votes.values()]).onConflictDoUpdate({target:[payeeVotes.payeeHash,payeeVotes.userId],
    set:{category:sql`excluded.category`,categoryGroup:sql`excluded.category_group`,tags:sql`excluded.tags`,updatedAt:sql`excluded.updated_at`}});
}

/** For pushPull: if the user opted in, note the UPI IDs a push touches (its new copies and the ones it replaces), then refresh those votes. */
export function voteOnWrite(secret:string,now:number):BeforeWrite{
  return async(tx,userId,changes)=>{
    const txs=changes.filter(c=>c.kind==='tx');if(!txs.length)return;
    const [consent]=await tx.select().from(communityConsent).where(eq(communityConsent.userId,userId));if(!consent)return;
    const vpas=new Set<string>();
    for(const c of txs){const p=(c.data as {payeeId?:string}|null)?.payeeId;if(p&&isVpa(p))vpas.add(p);}
    for(const r of await tx.select({vpa:payeeOf}).from(records).where(and(eq(records.userId,userId),eq(records.kind,'tx'),inArray(records.id,txs.map(c=>c.id)))))
      if(r.vpa&&isVpa(r.vpa))vpas.add(r.vpa);
    if(vpas.size)return ()=>refreshVotes(tx,userId,[...vpas],secret,now);
  };
}

const shareSchema=z.object({share:z.boolean()});
/** Opting in shares your existing payments too; opting out deletes every vote you gave. Serialised with your syncs. */
export async function setSharing(db:DB,userId:string,input:unknown,secret:string,now=Date.now()){
  const body=shareSchema.safeParse(input);if(!body.success)throw new SyncError('Send {"share": true} or {"share": false}.',400);
  await db.transaction(async tx=>{
    await tx.insert(syncState).values({userId}).onConflictDoNothing();
    await tx.select().from(syncState).where(eq(syncState.userId,userId)).for('update');
    if(body.data.share){await tx.insert(communityConsent).values({userId,grantedAt:now}).onConflictDoNothing();await refreshVotes(tx,userId,'all',secret,now);}
    else{await tx.delete(payeeVotes).where(eq(payeeVotes.userId,userId));await tx.delete(communityConsent).where(eq(communityConsent.userId,userId));}
  });
  return {share:body.data.share};
}
export async function sharing(db:DB,userId:string){
  return {share:(await db.select().from(communityConsent).where(eq(communityConsent.userId,userId))).length>0};
}

type Vote={category:string;group:string;tags:string[]};
/** The suggestion a set of votes supports, if any: the top category with MIN_USERS votes and a majority, plus tags MIN_USERS people used. */
export function consensus(votes:Vote[]):CommunityHint|null{
  const cats=new Map<string,{v:Vote;n:number}>(),tags=new Map<string,number>();
  for(const v of votes){
    const k=v.category.toLowerCase(),c=cats.get(k);if(c)c.n++;else cats.set(k,{v,n:1});
    for(const t of new Set(v.tags))tags.set(t,(tags.get(t)||0)+1);
  }
  const top=[...cats.values()].sort((a,b)=>b.n-a.n)[0];
  if(!top||top.n<MIN_USERS||top.n*2<=votes.length)return null;
  const agreed=[...tags].filter(([,n])=>n>=MIN_USERS).sort(([a,x],[b,y])=>y-x||a.localeCompare(b)).slice(0,6).map(([t])=>t);
  return {category:top.v.category,group:top.v.group,tags:agreed,users:top.n};
}

const lookupSchema=z.object({payees:z.array(z.string().max(300)).min(1).max(50)});
/** Community suggestions for up to 50 UPI IDs. Answers only where people agree; never says who voted. */
export async function lookup(db:DB,userId:string,input:unknown,secret:string):Promise<{results:Record<string,CommunityHint>}>{
  const body=lookupSchema.safeParse(input);if(!body.success)throw new SyncError('Send up to 50 UPI IDs.',400);
  const vpas=[...new Set(body.data.payees.map(v=>v.trim().toLowerCase()))];
  if(!vpas.every(isVpa))throw new SyncError('That is not a UPI ID.',400);
  await spendTurn(db,userId);
  const byHash=new Map(vpas.map(v=>[payeeHash(secret,v),v])),votes=new Map<string,Vote[]>();
  // Fine while a UPI ID has thousands of votes, not millions; move the counting into SQL before then.
  for(const r of await db.select({h:payeeVotes.payeeHash,category:payeeVotes.category,group:payeeVotes.categoryGroup,tags:payeeVotes.tags}).from(payeeVotes).where(inArray(payeeVotes.payeeHash,[...byHash.keys()]))){
    const list=votes.get(r.h)||[];list.push(r);votes.set(r.h,list);
  }
  const results:Record<string,CommunityHint>={};
  for(const [h,list] of votes){const hint=consensus(list);if(hint)results[byHash.get(h)!]=hint;}
  return {results};
}
