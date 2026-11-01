import { expect, it } from 'vitest';
import { exchangeRates } from '../src/server/fx';
import { cachedRate, rememberRate } from '../src/lib/fx-client';
it('retains the effective earlier date and caches historical responses',async()=>{
  let calls=0;const fx=exchangeRates(async()=>{calls++;return Response.json({date:'2026-10-23',base:'USD',quote:'INR',rate:95.27});});
  const url=new URL('https://test/api/fx?from=USD&to=INR&date=2026-10-25');
  expect(await (await fx(url,'2026-10-30')).json()).toMatchObject({rate:'95.27',rateDate:'2026-10-23',requestedDate:'2026-10-25'});
  await fx(url,'2026-10-30');expect(calls).toBe(1);
});
it('falls back to the dated snapshot and refuses future-dated rates',async()=>{
  const urls:string[]=[];const fx=exchangeRates(async input=>{const url=String(input);urls.push(url);if(url.includes('frankfurter'))return new Response('',{status:404});return Response.json({date:'2026-10-29',aed:{inr:26.1}});});
  const url=new URL('https://test/api/fx?from=AED&to=INR&date=2026-10-29');
  expect(await (await fx(url,'2026-10-30')).json()).toMatchObject({source:'fawazahmed0',rate:'26.1'});expect(urls).toHaveLength(2);
  expect((await fx(new URL('https://test/api/fx?from=AED&to=INR&date=2026-11-01'),'2026-10-30')).status).toBe(400);
});
it('never substitutes a latest quote or a future snapshot for missing historical data',async()=>{
  const fx=exchangeRates(async()=>Response.json({date:'2026-10-30',base:'USD',quote:'INR',rate:95.27,usd:{inr:95.27}}));
  expect((await fx(new URL('https://test/api/fx?from=USD&to=INR&date=2026-10-01'),'2026-10-30')).status).toBe(503);
});
it('keeps an exact pair/date quote usable offline',()=>{
  const store=new Map<string,string>();const storage={getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>{store.set(k,v);}};
  const q={from:'USD',to:'INR',rate:'95.27',rateDate:'2026-10-28',requestedDate:'2026-10-29',source:'manual' as const};
  rememberRate(q,storage);expect(cachedRate('USD','INR','2026-10-29',storage)).toEqual(q);expect(cachedRate('USD','INR','2026-10-28',storage)).toBeNull();
});
