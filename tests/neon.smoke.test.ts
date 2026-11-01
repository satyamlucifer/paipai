import { eq } from 'drizzle-orm';
import type { Pool } from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { APP_ORIGIN, createAuth } from '../src/server/auth';
import { postgresDb, type DB } from '../src/server/db';
import * as schema from '../src/server/db/schema';
import { createServer } from '../src/server/server';
import { tx } from './fixtures/sync';

// `npm run smoke:db`: the real server stack against the database in .env.local (Neon), over the same pooled
// node-postgres connection production uses. Only Google's signature check is stubbed. The one user it creates
// is deleted at the end, with everything it wrote. Skipped in the normal test run.
const run=!!process.env.NEON_SMOKE;
if(run)process.loadEnvFile('.env.local'); // Next skips .env.local when NODE_ENV is test.
const base='http://localhost:3000',sub=`smoke-${Date.now()}`,email=`${sub}@example.com`;
const b64=(o:object)=>Buffer.from(JSON.stringify(o)).toString('base64url');
const idToken=[b64({alg:'RS256',kid:'test'}),b64({iss:'https://accounts.google.com',aud:'smoke-client',sub,email,email_verified:true,name:'Smoke Test'}),'valid'].join('.');
const req=(path:string,body:unknown,headers:Record<string,string>={})=>new Request(base+path,{method:'POST',headers:{'content-type':'application/json',origin:APP_ORIGIN,...headers},body:JSON.stringify(body)});

describe.skipIf(!run)('Neon smoke test',()=>{
  let db:DB,app:ReturnType<typeof createServer>;
  if(run){
    db=postgresDb(process.env.DATABASE_URL!);
    app=createServer({db,secret:'smoke-secret-at-least-32-characters-long',auth:createAuth({db,baseURL:base,secret:'smoke-secret-at-least-32-characters-long',
      google:{clientId:'smoke-client',clientSecret:'unused',verifyIdToken:async token=>token.endsWith('.valid')}})});
  }
  afterAll(async()=>{
    if(!run)return;
    await db.delete(schema.user).where(eq(schema.user.email,email)); // In case a step failed before account deletion.
    await (db as unknown as {$client:Pool}).$client.end();
  });

  it('signs in, syncs with last-writer-wins, shares a payee vote, then deletes the account and all its rows',async()=>{
    const signIn=await app.auth(req('/api/auth/sign-in/social',{provider:'google',idToken:{token:idToken}}));
    expect(signIn.status).toBe(200);
    const auth={authorization:`Bearer ${signIn.headers.get('set-auth-token')}`};
    const sync=async(body:Record<string,unknown>)=>{const r=await app.sync(req('/api/sync',{...body,protocol:2},auth));expect(r.status).toBe(200);return r.json();};
    const first=await sync({cursor:0,changes:[{kind:'tx',id:'a',data:tx('a',2000,{fx:{currency:'USD',minor:20,quote:{from:'USD',to:'INR',rate:'100',requestedDate:'2026-10-28',rateDate:'2026-10-28',source:'manual'}},payeeId:'shop42@okicici',category:'Tea & snacks',tags:['tea']}),updatedAt:2,deleted:false},
      {kind:'tx',id:'b',data:tx('b',5000),updatedAt:2,deleted:false}]});
    expect(first.changes.find((c:{id:string})=>c.id==='a').data.fx).toMatchObject({currency:'USD',minor:20,quote:{rate:'100'}});
    expect(first.changes.map((c:{id:string})=>c.id).sort()).toEqual(['a','b']);
    const stale=await sync({cursor:first.cursor,changes:[{kind:'tx',id:'b',data:tx('b',1),updatedAt:1,deleted:false}]});
    expect(stale.rejected.map((c:{data:{amount:number}})=>c.data.amount)).toEqual([5000]);
    expect((await app.community(req('/api/community',{share:true},auth))).status).toBe(200);
    const userId=(await db.select({id:schema.user.id}).from(schema.user).where(eq(schema.user.email,email)))[0].id;
    expect(await db.select({category:schema.payeeVotes.category}).from(schema.payeeVotes).where(eq(schema.payeeVotes.userId,userId))).toEqual([{category:'Tea & snacks'}]);
    expect(await (await app.lookup(req('/api/community/lookup',{payees:['shop42@okicici']},auth))).json()).toEqual({results:{}}); // One vote is not enough.
    expect((await app.auth(req('/api/auth/delete-user',{},auth))).status).toBe(200);
    for(const table of [schema.records,schema.payeeVotes,schema.communityConsent,schema.syncState,schema.session,schema.account])
      expect(await db.select().from(table).where(eq(table.userId,userId))).toEqual([]);
    expect(await db.select().from(schema.user).where(eq(schema.user.id,userId))).toEqual([]);
  },60_000);
});
