import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { beforeEach, describe, expect, it } from 'vitest';
import { APP_ORIGIN, createAuth } from '../src/server/auth';
import type { DB } from '../src/server/db';
import * as schema from '../src/server/db/schema';
import { createServer } from '../src/server/server';
import { applyLocalChange, emptySnapshot, type Snapshot } from '../src/lib/mobile-store';
import { freshState, pendingCount, repair, syncOnce, type SyncIO } from '../src/lib/sync-client';
import type { SyncState } from '../src/lib/sync';

// Two devices of one account syncing through the real server stack on an in-memory Postgres (pages of 3 records).
const SECRET='test-secret-that-is-at-least-32-characters',base='http://localhost:3000';
const b64=(o:object)=>Buffer.from(JSON.stringify(o)).toString('base64url');
const idToken=(sub:string)=>[b64({alg:'RS256',kid:'test'}),b64({iss:'https://accounts.google.com',aud:'test-client',sub,email:`${sub}@example.com`,email_verified:true,name:sub}),'valid'].join('.');
const req=(path:string,body:unknown,headers:Record<string,string>={})=>new Request(base+path,{method:'POST',headers:{'content-type':'application/json',origin:APP_ORIGIN,...headers},body:JSON.stringify(body)});
let app:ReturnType<typeof createServer>,db:DB,clock=1_000;
beforeEach(async()=>{
  const pg=drizzle({client:new PGlite(),schema});await migrate(pg,{migrationsFolder:'drizzle'});db=pg as unknown as DB;
  app=createServer({db,secret:SECRET,pullLimit:3,auth:createAuth({db,baseURL:base,secret:SECRET,google:{clientId:'test-client',clientSecret:'x',verifyIdToken:async t=>t.endsWith('.valid')}})});
  clock=1_000;
});
async function device(initial:Snapshot){
  const res=await app.auth(req('/api/auth/sign-in/social',{provider:'google',idToken:{token:idToken('alice')}})),token=res.headers.get('set-auth-token')!;
  let snapshot=structuredClone(initial),state:SyncState=freshState(),during:(()=>void)|undefined;
  const io:SyncIO={
    send:async body=>{const r=await app.sync(req('/api/sync',body,{authorization:`Bearer ${token}`}));if(r.status!==200)throw new Error(`sync ${r.status}`);during?.();during=undefined;return r.json();},
    read:()=>structuredClone(snapshot),write:s=>{snapshot=structuredClone(s);},readState:()=>state,writeState:s=>{state=s;},
  };
  return {io,get data(){return snapshot;},
    change(input:Record<string,unknown>){snapshot=applyLocalChange(snapshot,input,++clock);},
    whileSending(edit:()=>void){during=edit;},
    sync:()=>syncOnce(io,()=>++clock)};
}
const save=(id:string,extra:Record<string,unknown>={})=>({action:'save',id,date:'2026-10-20',description:id,amount:'100',kind:'expense',category:'Grocery',account:'Cash',oneTime:false,...extra});
const view=(s:Snapshot)=>s.transactions.filter(t=>!t.deleted).map(t=>`${t.id}:${t.amount}`).sort();
const budget=(s:Snapshot,name:string)=>s.categories.find(c=>c.name===name)?.monthly_budget_paise;

describe('two devices, one account',()=>{
  it('a new browser learns the phone’s data and never offers its own defaults',async()=>{
    const phone=await device(emptySnapshot());
    phone.change({action:'category',name:'Chai',group:'Everyday'});phone.change({action:'budget',category:'Grocery',amount:'5000'});
    phone.change(save('a'));phone.change(save('b',{category:'Chai'}));
    await phone.sync();
    const web=await device(emptySnapshot());
    expect(await web.sync()).toMatchObject({pushed:0});
    expect(view(web.data)).toEqual(['a:10000','b:10000']);
    expect(budget(web.data,'Grocery')).toBe(500000);expect(web.data.categories.some(c=>c.name==='Chai')).toBe(true);
    expect(pendingCount(web.io)).toBe(0);
  });
  it('entries added on both devices while offline end up on both',async()=>{
    const phone=await device(emptySnapshot()),web=await device(emptySnapshot());
    phone.change(save('p1'));web.change(save('w1'));web.change(save('w2'));
    await phone.sync();await web.sync();await phone.sync();
    expect(view(phone.data)).toEqual(['p1:10000','w1:10000','w2:10000']);expect(view(web.data)).toEqual(view(phone.data));
  });
  it('the later edit of the same entry wins on both devices',async()=>{
    const phone=await device(emptySnapshot()),web=await device(emptySnapshot());
    phone.change(save('a'));await phone.sync();await web.sync();
    phone.change(save('a',{amount:'111'}));web.change(save('a',{amount:'222'})); // The browser's edit is later.
    await phone.sync();await web.sync();await phone.sync();
    expect(view(phone.data)).toEqual(['a:22200']);expect(view(web.data)).toEqual(['a:22200']);
  });
  it('a deletion beats an older edit, and a newer edit brings the entry back',async()=>{
    const phone=await device(emptySnapshot()),web=await device(emptySnapshot());
    phone.change(save('a'));phone.change(save('b'));await phone.sync();await web.sync();
    web.change(save('a',{amount:'5'}));phone.change({action:'delete',id:'a'}); // Deleted after the browser's edit.
    phone.change({action:'delete',id:'b'});web.change(save('b',{amount:'7'}));  // Edited after the phone's deletion.
    await phone.sync();await web.sync();await phone.sync();
    expect(view(phone.data)).toEqual(['b:700']);expect(view(web.data)).toEqual(['b:700']);
  });
  it('category changes made on both devices are merged, not replaced',async()=>{
    const phone=await device(emptySnapshot()),web=await device(emptySnapshot());
    phone.change({action:'budget',category:'Fuel',amount:'1'});await phone.sync();await web.sync();
    phone.change({action:'category',name:'Chai',group:'Everyday'});web.change({action:'budget',category:'Grocery',amount:'4000'});
    await phone.sync();await web.sync();await phone.sync();
    for(const d of [phone,web]){expect(d.data.categories.some(c=>c.name==='Chai')).toBe(true);expect(budget(d.data,'Grocery')).toBe(400000);}
  });
  it('a long history arrives in pages',async()=>{
    const phone=await device(emptySnapshot());for(let i=0;i<10;i++)phone.change(save(`t${i}`));
    await phone.sync();
    const web=await device(emptySnapshot());await web.sync();
    expect(view(web.data)).toHaveLength(10);
  });
  it('an edit made while a sync is in flight is kept and sent next time',async()=>{
    const phone=await device(emptySnapshot()),web=await device(emptySnapshot());
    phone.change(save('a'));
    phone.whileSending(()=>phone.change(save('late')));
    await phone.sync();
    expect(view(phone.data)).toEqual(['a:10000','late:10000']);
    await phone.sync();await web.sync();
    expect(view(web.data)).toEqual(['a:10000','late:10000']);
  });
});

describe('repair after merging',()=>{
  it('restores a category an entry uses and drops a held duplicate that was already added',()=>{
    const s=applyLocalChange(emptySnapshot(),save('a'),1);
    const broken={...s,categories:s.categories.filter(c=>c.name!=='Grocery'),candidates:[{transaction:s.transactions[0],possibleMatch:'x',reason:'y'}]};
    const fixed=repair(broken,2);
    expect(fixed.categories.find(c=>c.name==='Grocery')).toMatchObject({group:'Everyday',kind:'expense'});
    expect(fixed.candidates).toEqual([]);
  });
});

describe('a server older than the app',()=>{
  it('keeps fields the server drops, and offers them again on the next sync',async()=>{
    const holding={key:'ACME ••5678',account:'ACME ••5678',isin:'INE000A01011',name:'ALPHA INDUSTRIES LIMITED',quantity:10000,price:12345000,value:1234500,asOf:'2026-09-30'};
    let snapshot=applyLocalChange(emptySnapshot(),{action:'portfolio-cas',asOf:'2026-09-30',keys:['ACME ••5678'],holdings:[holding],dropFunds:[]}),state=freshState(),seq=0;
    // It knows a portfolio only as funds and assets, so it stores, and sends back, a copy without the holdings.
    const io:SyncIO={
      send:async body=>{const changes=body.changes.map(c=>c.kind==='doc'&&c.id==='portfolio'?{...c,data:{funds:[],assets:[]}}:c);seq+=changes.length;return {cursor:seq,more:false,changes,rejected:[]};},
      read:()=>structuredClone(snapshot),write:s=>{snapshot=structuredClone(s);},readState:()=>state,writeState:s=>{state=s;},
    };
    await syncOnce(io);
    expect(snapshot.portfolio?.holdings).toEqual([holding]);
    expect(pendingCount(io)).toBe(1);
  });
});
