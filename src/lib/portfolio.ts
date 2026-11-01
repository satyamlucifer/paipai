import { z } from 'zod';
import type { FundPrice } from './amfi';

/* What you own besides your spending: mutual funds valued with AMFI's daily NAV, and other assets you value yourself.
 * Units are stored in thousandths, money in paise. */
export const ASSET_KINDS=['fd','epf','ppf','nps','gold','stocks','property','cash','other'] as const;
export type AssetKind=typeof ASSET_KINDS[number];
export const ASSET_LABELS:Record<AssetKind,string>={fd:'Fixed deposit',epf:'EPF',ppf:'PPF',nps:'NPS',gold:'Gold',stocks:'Stocks',property:'Property',cash:'Cash & savings',other:'Other'};
export interface Fund {code:string;name:string;units:number;invested:number;updatedAt?:number}
export interface Asset {id:string;name:string;kind:AssetKind;value:number;asOf:string;updatedAt?:number}
/** A holding read from a CDSL statement (CAS, src/imports/cas.ts): shares, ETFs, bonds and mutual funds, with quantity in
 *  thousandths, price in ten-thousandths of a rupee and value/invested in paise, as the statement gives them. `code` is the
 *  AMFI scheme when the ISIN is a fund AMFI prices, so it can be valued at the day's NAV instead. */
export interface Holding {key:string;account:string;isin:string;name:string;quantity:number;price:number;value:number;invested?:number;asOf:string;code?:string}
/** The statement date each account was last imported from, kept also for accounts that came back empty. */
export interface Statement {key:string;asOf:string}
export interface Portfolio {funds:Fund[];assets:Asset[];holdings?:Holding[];statements?:Statement[];removed?:{funds:Record<string,number>;assets:Record<string,number>}}

const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/),paise=z.number().int().min(0).max(1e13),key=z.string().min(1).max(120);
export const holdingSchema=z.object({key,account:z.string().min(1).max(120),isin:z.string().regex(/^IN[A-Z0-9]{10}$/),name:z.string().max(300),
  quantity:z.number().int().min(0).max(1e15),price:z.number().int().min(0).max(1e13),value:paise,invested:paise.optional(),asOf:date,code:z.string().regex(/^\d{1,8}$/).optional()});
export const portfolioSchema=z.object({
  funds:z.array(z.object({code:z.string().regex(/^\d{1,8}$/),name:z.string().min(1).max(200),units:z.number().int().min(1).max(1e13),invested:paise,updatedAt:z.number().int().min(0).optional()})).max(200),
  assets:z.array(z.object({id:z.string().min(1).max(60),name:z.string().trim().min(1).max(80),kind:z.enum(ASSET_KINDS),value:paise,asOf:date,updatedAt:z.number().int().min(0).optional()})).max(200),
  removed:z.object({funds:z.record(z.string(),z.number().int().min(0)),assets:z.record(z.string(),z.number().int().min(0))}).optional(),
  holdings:z.array(holdingSchema).max(2000).optional(),statements:z.array(z.object({key,asOf:date})).max(200).optional(),
});

/** A CAS import: each account it lists is replaced (an emptied one cleared) unless PaiPai already holds a newer statement
 *  for it, and funds you added by hand that it now covers (`dropFunds`) are removed. */
export function importStatement(p:Portfolio,s:{asOf:string;keys:string[];holdings:Holding[];dropFunds:string[]}):Portfolio{
  const dates=new Map((p.statements||[]).map(x=>[x.key,x.asOf])),take=new Set(s.keys.filter(k=>(dates.get(k)??'')<=s.asOf));
  if(!take.size)return p;
  return {...p,funds:p.funds.filter(f=>!s.dropFunds.includes(f.code)),holdings:[...(p.holdings||[]).filter(h=>!take.has(h.key)),...s.holdings.filter(h=>take.has(h.key))],
    statements:[...(p.statements||[]).filter(x=>!take.has(x.key)),...[...take].map(key=>({key,asOf:s.asOf}))]};
}

/** Two devices' imports: per account the newer statement wins (the later-edited copy on a tie), also when it emptied the account. */
export function mergeStatements(older:Portfolio,newer:Portfolio):Required<Pick<Portfolio,'holdings'|'statements'>>{
  const dates=new Map<string,{asOf:string;from:Portfolio}>();
  for(const side of [older,newer])for(const s of side.statements||[]){const d=dates.get(s.key);if(!d||s.asOf>=d.asOf)dates.set(s.key,{asOf:s.asOf,from:side});}
  const keys=[...dates.keys()].sort();
  return {holdings:keys.flatMap(k=>(dates.get(k)!.from.holdings||[]).filter(h=>h.key===k)),statements:keys.map(k=>({key:k,asOf:dates.get(k)!.asOf}))};
}

/** Units carry 3 decimals and NAVs 4, so units × NAV is exact in BigInt; the result is rounded half up to the paisa. */
export function fundValue(units:number,nav:number):number{
  return Number((BigInt(units)*BigInt(nav)+50000n)/100000n);
}

/** Units as typed (Indian or plain grouping, up to 3 decimals) in thousandths. */
export function parseUnits(text:string):number{
  const m=/^(\d{1,10})(?:\.(\d{1,3}))?$/.exec(text.trim().replaceAll(',',''));
  if(!m)throw new Error('Enter units with up to 3 decimals, like 123.456.');
  const units=Number(m[1])*1000+Number((m[2]||'').padEnd(3,'0'));
  if(!units)throw new Error('Units must be more than zero.');
  return units;
}

/** Each fund's value and gain at the given prices, the totals, and how many funds have no price yet. A CAS holding matched to
 *  an AMFI scheme is valued at the day's NAV once that NAV is at least as recent as the statement; the rest at the statement's value. */
export function portfolioTotals(p:Portfolio,prices:Record<string,FundPrice>){
  const holdings=(p.holdings||[]).map(h=>{const price=h.code&&prices[h.code]?.date>=h.asOf?prices[h.code]:null;return {...h,price,current:price?fundValue(h.quantity,price.nav):h.value};});
  const casFundsTotal=holdings.reduce((n,h)=>n+(h.isin.startsWith('INF')?h.current:0),0),sharesTotal=holdings.reduce((n,h)=>n+(h.isin.startsWith('INF')?0:h.current),0);
  const funds=p.funds.map(f=>{const price=prices[f.code]||null,value=price?fundValue(f.units,price.nav):null;
    return {...f,price,value,gain:value===null||!f.invested?null:value-f.invested};});
  const fundsTotal=funds.reduce((n,f)=>n+(f.value??0),0),assetsTotal=p.assets.reduce((n,a)=>n+a.value,0);
  return {funds,fundsTotal,assetsTotal,holdings,casFundsTotal,sharesTotal,statementAsOf:(p.statements||[]).map(s=>s.asOf).sort().at(-1)||null,
    total:fundsTotal+assetsTotal+casFundsTotal+sharesTotal,invested:p.funds.reduce((n,f)=>n+f.invested,0),
    missing:funds.filter(f=>f.value===null).length,asOf:funds.flatMap(f=>f.price?[f.price.date]:[]).sort().at(0)||null};
}

/** Deletions survive concurrent edits on another device; a later explicit add can restore an item. */
export function mergePortfolio(older:Portfolio,newer:Portfolio):Portfolio{
  const mergeRemoved=(a:Record<string,number>={},b:Record<string,number>={})=>Object.fromEntries([...new Set([...Object.keys(a),...Object.keys(b)])].map(k=>[k,Math.max(a[k]??0,b[k]??0)]));
  const removed={funds:mergeRemoved(older.removed?.funds,newer.removed?.funds),assets:mergeRemoved(older.removed?.assets,newer.removed?.assets)};
  const items=<T extends {updatedAt?:number}>(a:T[],b:T[],key:(t:T)=>string,deleted:Record<string,number>)=>{
    const map=new Map(a.map(t=>[key(t),t]));for(const t of b){const prev=map.get(key(t));if(!prev||(t.updatedAt||0)>=(prev.updatedAt||0))map.set(key(t),t);}
    return [...map.values()].filter(t=>deleted[key(t)]===undefined||(t.updatedAt||0)>deleted[key(t)]);
  };
  return {funds:items(older.funds,newer.funds,f=>f.code,removed.funds),assets:items(older.assets,newer.assets,a=>a.id,removed.assets),
    ...(older.removed||newer.removed?{removed}:{}),...(older.statements||newer.statements?mergeStatements(older,newer):{})};
}
