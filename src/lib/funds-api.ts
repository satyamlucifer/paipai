import type { FundPrice } from './amfi';
import { apiBase } from './account';

const CACHE='paipai-navs';
/** The last prices this device saw, so the portfolio still shows values (with their date) when offline. */
export function savedPrices():Record<string,FundPrice>{try{return JSON.parse(localStorage.getItem(CACHE)||'{}');}catch{return {};}}

/** Funds whose name has every word in `q`, or the day's prices for scheme `codes` (src/server/funds.ts). */
export async function fetchFunds(ask:{q:string}|{codes:string[]}):Promise<FundPrice[]>{
  const r=await fetch(`${apiBase()}/api/funds?${'q' in ask?`q=${encodeURIComponent(ask.q)}`:`codes=${ask.codes.join(',')}`}`);
  const body=await r.json().catch(()=>({})) as {funds?:FundPrice[];error?:string};
  if(!r.ok||!body.funds)throw new Error(body.error||'Fund prices are unavailable right now.');
  if('codes' in ask)try{localStorage.setItem(CACHE,JSON.stringify({...savedPrices(),...Object.fromEntries(body.funds.map(f=>[f.code,f]))}));}catch{}
  return body.funds;
}
