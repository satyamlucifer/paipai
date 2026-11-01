import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { beforeEach, describe, expect, it } from 'vitest';
import { APP_ORIGIN, createAuth } from '../src/server/auth';
import type { DB } from '../src/server/db';
import * as schema from '../src/server/db/schema';
import { createServer } from '../src/server/server';
import { tx } from './fixtures/sync';

// The real auth and sync stack on an in-memory Postgres. Only Google's signature check is swapped:
// the test verifier accepts a token whose signature part says "valid".
const base='http://localhost:3000';
const b64=(o:object)=>Buffer.from(JSON.stringify(o)).toString('base64url');
const idToken=(sub:string,sig='valid')=>[b64({alg:'RS256',kid:'test'}),b64({iss:'https://accounts.google.com',aud:'test-client',sub,email:`${sub}@example.com`,email_verified:true,name:`${sub} Kumar`}),sig].join('.');
const SECRET='test-secret-that-is-at-least-32-characters';
let app:ReturnType<typeof createServer>,db:DB;
beforeEach(async()=>{
  const pg=drizzle({client:new PGlite(),schema});await migrate(pg,{migrationsFolder:'drizzle'});db=pg as unknown as DB;
  const auth=createAuth({db,baseURL:base,secret:SECRET,google:{clientId:'test-client',clientSecret:'test-secret',verifyIdToken:async token=>token.endsWith('.valid')}});
  app=createServer({db,auth,secret:SECRET,pullLimit:3});
});
const req=(path:string,body?:unknown,headers:Record<string,string>={},method='POST')=>new Request(base+path,{method,headers:{'content-type':'application/json',origin:APP_ORIGIN,...headers},body:body===undefined?undefined:JSON.stringify(body)});
async function signIn(sub:string){const res=await app.auth(req('/api/auth/sign-in/social',{provider:'google',idToken:{token:idToken(sub)}}));expect(res.status).toBe(200);return res.headers.get('set-auth-token')!;}
async function sync(token:string,body:unknown){const res=await app.sync(req('/api/sync',body,{authorization:`Bearer ${token}`}));return {status:res.status,body:await res.json()};}
const rec=(id:string,updatedAt:number,amount=10000)=>({kind:'tx',id,data:tx(id,amount),updatedAt,deleted:false});
const amounts=(changes:{id:string;data:{amount:number}|null}[])=>changes.map(c=>`${c.id}:${c.data?.amount??'deleted'}`);

describe('Google sign-in',()=>{
  it('creates one account per Google user and returns a bearer token',async()=>{
    const first=await signIn('alice'),second=await signIn('alice');
    expect(first).toBeTruthy();expect(second).toBeTruthy();
    expect((await db.select().from(schema.user)).map(u=>u.email)).toEqual(['alice@example.com']);
    expect((await sync(second,{cursor:0,changes:[]})).status).toBe(200);
  });
  it('refuses a token Google would not verify',async()=>{
    const res=await app.auth(req('/api/auth/sign-in/social',{provider:'google',idToken:{token:idToken('mallory','forged')}}));
    expect(res.status).toBeGreaterThanOrEqual(400);expect(res.headers.get('set-auth-token')).toBeNull();
    expect(await db.select().from(schema.user)).toEqual([]);
  });
});

describe('sync',()=>{
  it('needs a session',async()=>{expect((await app.sync(req('/api/sync',{cursor:0,changes:[]}))).status).toBe(401);});
  it('pushes, then pulls everything newer than the cursor',async()=>{
    const t=await signIn('alice');
    const first=await sync(t,{cursor:0,changes:[rec('a',100),rec('b',100)]});
    expect(first.status).toBe(200);expect(amounts(first.body.changes)).toEqual(['a:10000','b:10000']);
    expect(await sync(t,{cursor:first.body.cursor,changes:[]})).toEqual({status:200,body:{cursor:first.body.cursor,more:false,changes:[],rejected:[]}});
  });
  it('keeps the later edit and sends the server copy back for an older push',async()=>{
    const t=await signIn('alice');
    await sync(t,{cursor:0,changes:[rec('a',200,111)]});
    const stale=await sync(t,{cursor:0,changes:[rec('a',100,222)]});
    expect(amounts(stale.body.rejected)).toEqual(['a:111']);expect(amounts(stale.body.changes)).toEqual(['a:111']);
  });
  it('never lets one user see or change another user’s records',async()=>{
    const alice=await signIn('alice'),bob=await signIn('bob');
    await sync(alice,{cursor:0,changes:[rec('a',100,111)]});
    expect(amounts((await sync(bob,{cursor:0,changes:[rec('a',999,999)]})).body.changes)).toEqual(['a:999']);
    expect(amounts((await sync(alice,{cursor:0,changes:[]})).body.changes)).toEqual(['a:111']);
  });
  it('syncs deletions as tombstones without keeping the data',async()=>{
    const t=await signIn('alice');
    await sync(t,{cursor:0,changes:[rec('a',100)]});
    const out=await sync(t,{cursor:0,changes:[{kind:'tx',id:'a',data:tx('a'),updatedAt:300,deleted:true}]});
    expect(out.body.changes).toEqual([{kind:'tx',id:'a',data:null,updatedAt:300,deleted:true}]);
  });
  it('refuses invalid records and saves nothing from that request',async()=>{
    const t=await signIn('alice');
    const bad=await sync(t,{cursor:0,changes:[rec('a',100),{kind:'tx',id:'b',data:{...tx('b'),amount:-5},updatedAt:100,deleted:false}]});
    expect(bad.status).toBe(400);expect((await sync(t,{cursor:0,changes:[]})).body.changes).toEqual([]);
  });
  it('pages through long histories',async()=>{
    const t=await signIn('alice');
    const first=await sync(t,{cursor:0,changes:['a','b','c','d','e'].map(id=>rec(id,100))});
    expect(first.body.changes).toHaveLength(3);expect(first.body.more).toBe(true);
    const rest=await sync(t,{cursor:first.body.cursor,changes:[]});
    expect(amounts(rest.body.changes)).toEqual(['d:10000','e:10000']);expect(rest.body.more).toBe(false);
  });
  it('limits each user to 30 syncs a minute',async()=>{
    const t=await signIn('alice');
    for(let i=0;i<30;i++)expect((await sync(t,{cursor:0,changes:[]})).status).toBe(200);
    expect((await sync(t,{cursor:0,changes:[]})).status).toBe(429);
  });
});

describe('account deletion',()=>{
  it('erases the user and every synced record, and the old token stops working',async()=>{
    const t=await signIn('alice');await sync(t,{cursor:0,changes:[rec('a',100)]});
    const res=await app.auth(req('/api/auth/delete-user',{},{authorization:`Bearer ${t}`}));
    expect(res.status).toBe(200);
    expect(await db.select().from(schema.user)).toEqual([]);expect(await db.select().from(schema.records)).toEqual([]);
    expect((await sync(t,{cursor:0,changes:[]})).status).toBe(401);
  });
});

describe('CORS',()=>{
  it('lets only the phone app’s origin call the API from another origin',async()=>{
    const ok=await app.sync(req('/api/sync',undefined,{'access-control-request-method':'POST'},'OPTIONS'));
    expect(ok.status).toBe(204);expect(ok.headers.get('access-control-allow-origin')).toBe(APP_ORIGIN);
    expect(ok.headers.get('access-control-allow-headers')).toContain('authorization');
    const evil=await app.sync(req('/api/sync',undefined,{origin:'https://evil.example','access-control-request-method':'POST'},'OPTIONS'));
    expect(evil.headers.get('access-control-allow-origin')).toBeNull();
    const signin=await app.auth(req('/api/auth/sign-in/social',{provider:'google',idToken:{token:idToken('alice')}}));
    expect(signin.headers.get('access-control-expose-headers')).toContain('set-auth-token');
  });
});

describe('community payee directory',()=>{
  const SHOP='shop42@okicici';
  const pay=(id:string,updatedAt:number,extra:Record<string,unknown>={})=>({kind:'tx',id,data:tx(id,2000,{payeeId:SHOP,category:'Tea & snacks',tags:['tea','cigarette'],...extra}),updatedAt,deleted:false});
  async function call(token:string|null,path:string,body?:unknown,method='POST'){
    const headers:Record<string,string>=token?{authorization:`Bearer ${token}`}:{};
    const res=await (path==='/api/community'?app.community:app.lookup)(req(path,body,headers,method));return {status:res.status,body:await res.json()};
  }
  const optIn=(t:string,share=true)=>call(t,'/api/community',{share});
  const ask=async(t:string,payees=[SHOP])=>(await call(t,'/api/community/lookup',{payees})).body.results;
  async function voter(name:string,change=pay('p1',1)){const t=await signIn(name);await optIn(t);await sync(t,{cursor:0,changes:[change]});return t;}

  it('shares nothing until you opt in',async()=>{
    const t=await signIn('alice');await sync(t,{cursor:0,changes:[pay('p1',1)]});
    expect(await db.select().from(schema.payeeVotes)).toEqual([]);
    expect((await call(t,'/api/community',undefined,'GET')).body).toEqual({share:false});
  });
  it('suggests a category once 5 people agree, and not before',async()=>{
    for(const n of ['u1','u2','u3','u4'])await voter(n);
    const asker=await signIn('newcomer');
    expect(await ask(asker)).toEqual({});
    await voter('u5');
    expect(await ask(asker)).toEqual({[SHOP]:{category:'Tea & snacks',group:'Everyday',tags:['cigarette','tea'],users:5}});
  });
  it('needs a clear majority, and shows only tags that 5 people use',async()=>{
    for(const n of ['a1','a2','a3','a4','a5'])await voter(n);
    for(const n of ['b1','b2','b3','b4','b5'])await voter(n,pay('p1',1,{category:'Grocery',tags:['tea']}));
    const asker=await signIn('newcomer');
    expect(await ask(asker)).toEqual({});
    await voter('a6',pay('p1',1,{tags:['paan']}));
    expect(await ask(asker)).toEqual({[SHOP]:{category:'Tea & snacks',group:'Everyday',tags:['tea','cigarette'],users:6}});
  });
  it('opting in shares your earlier payments; opting out erases your votes',async()=>{
    const t=await signIn('alice');await sync(t,{cursor:0,changes:[pay('p1',1)]});
    expect((await optIn(t)).body).toEqual({share:true});
    expect(await db.select({category:schema.payeeVotes.category}).from(schema.payeeVotes)).toEqual([{category:'Tea & snacks'}]);
    expect((await optIn(t,false)).body).toEqual({share:false});
    expect(await db.select().from(schema.payeeVotes)).toEqual([]);expect(await db.select().from(schema.communityConsent)).toEqual([]);
  });
  it('counts your latest payment only, drops it when deleted, and ignores money you receive',async()=>{
    const t=await voter('alice');
    await sync(t,{cursor:0,changes:[pay('p1',2,{category:'Grocery',tags:['kirana']})]});
    expect(await db.select({category:schema.payeeVotes.category,tags:schema.payeeVotes.tags}).from(schema.payeeVotes)).toEqual([{category:'Grocery',tags:['kirana']}]);
    await sync(t,{cursor:0,changes:[{kind:'tx',id:'p1',data:null,updatedAt:3,deleted:true}]});
    expect(await db.select().from(schema.payeeVotes)).toEqual([]);
    await sync(t,{cursor:0,changes:[pay('p2',4,{kind:'income',category:'Other income',group:'Income'})]});
    expect(await db.select().from(schema.payeeVotes)).toEqual([]);
  });
  it('stores a keyed hash of the UPI ID with no amount, name or note, and deleting the account removes it',async()=>{
    const t=await voter('alice',pay('p1',1,{description:'Raja Kumar',note:'my usual',tags:['tea','9876543210']}));
    const rows=await db.select().from(schema.payeeVotes);
    expect(rows).toHaveLength(1);expect(Object.keys(rows[0]).sort()).toEqual(['category','categoryGroup','payeeHash','tags','updatedAt','userId']);
    expect(JSON.stringify(rows)).not.toMatch(/shop42|okicici|Raja|usual|9876543210/);
    expect(rows[0].tags).toEqual(['tea']);
    await app.auth(req('/api/auth/delete-user',{},{authorization:`Bearer ${t}`}));
    expect(await db.select().from(schema.payeeVotes)).toEqual([]);
  });
  it('lookups need sign-in and valid UPI IDs',async()=>{
    expect((await call(null,'/api/community/lookup',{payees:[SHOP]})).status).toBe(401);
    const t=await signIn('alice');
    expect((await call(t,'/api/community/lookup',{payees:['not a upi id']})).status).toBe(400);
    expect((await call(t,'/api/community/lookup',{payees:Array.from({length:51},(_,i)=>`shop${i}@okicici`)})).status).toBe(400);
    expect((await call(t,'/api/community',{share:'yes'})).status).toBe(400);
  });
});

it('rejects a sync if browser cookies changed to a different account before the request',async()=>{
  const alice=await signIn('alice'),bob=await signIn('bob');
  const session=await app.auth(req('/api/auth/get-session',undefined,{authorization:`Bearer ${alice}`},'GET'));
  const {user}=await session.json();
  const response=await app.sync(req('/api/sync',{cursor:0,changes:[rec('private-alice-entry',1000)]},{authorization:`Bearer ${bob}`,'x-paipai-account':user.id}));
  expect(response.status).toBe(409);
  expect((await sync(bob,{cursor:0,changes:[]})).body.changes).toEqual([]);
});

it('protects new currency fields from an older client that would strip them on edit',async()=>{
  const token=await signIn('currency');
  const original={...tx('foreign',120000),fx:{currency:'USD',minor:1200,quote:{from:'USD',to:'INR',rate:'100',requestedDate:'2026-10-28',rateDate:'2026-10-28',source:'manual'}}};
  const first=await sync(token,{protocol:2,cursor:0,changes:[{kind:'tx',id:'foreign',data:original,updatedAt:100,deleted:false}]});expect(first.status).toBe(200);
  const old=await sync(token,{cursor:0,changes:[rec('foreign',200)]});expect(old.status).toBe(409);expect(old.body.error).toMatch(/Update PaiPai/);
  const current=await sync(token,{protocol:2,cursor:0,changes:[]});expect(current.body.changes[0].data.fx.minor).toBe(1200);
  const stranger=await signIn('another');expect((await sync(stranger,{cursor:0,changes:[]})).status).toBe(200);
});
