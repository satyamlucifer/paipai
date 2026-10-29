import { z } from 'zod';
import type { FundPrice } from './amfi';

/* What you own besides your spending: mutual funds valued with AMFI's daily NAV, and other assets you value yourself.
 * Units are stored in thousandths, money in paise. */
export const ASSET_KINDS=['fd','epf','ppf','nps','gold','stocks','property','cash','other'] as const;
export type AssetKind=typeof ASSET_KINDS[number];
export const ASSET_LABELS:Record<AssetKind,string>={fd:'Fixed deposit',epf:'EPF',ppf:'PPF',nps:'NPS',gold:'Gold',stocks:'Stocks',property:'Property',cash:'Cash & savings',other:'Other'};
export interface Fund {code:string;name:string;units:number;invested:number}
export interface Asset {id:string;name:string;kind:AssetKind;value:number;asOf:string}
export interface Portfolio {funds:Fund[];assets:Asset[]}

const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/),paise=z.number().int().min(0).max(1e13);
export const portfolioSchema=z.object({
  funds:z.array(z.object({code:z.string().regex(/^\d{1,8}$/),name:z.string().min(1).max(200),units:z.number().int().min(1).max(1e13),invested:paise})).max(200),
  assets:z.array(z.object({id:z.string().min(1).max(60),name:z.string().trim().min(1).max(80),kind:z.enum(ASSET_KINDS),value:paise,asOf:date})).max(200),
});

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

/** Each fund's value and gain at the given prices, the totals, and how many funds have no price yet. */
export function portfolioTotals(p:Portfolio,prices:Record<string,FundPrice>){
  const funds=p.funds.map(f=>{const price=prices[f.code]||null,value=price?fundValue(f.units,price.nav):null;
    return {...f,price,value,gain:value===null||!f.invested?null:value-f.invested};});
  const fundsTotal=funds.reduce((n,f)=>n+(f.value??0),0),assetsTotal=p.assets.reduce((n,a)=>n+a.value,0);
  return {funds,fundsTotal,assetsTotal,total:fundsTotal+assetsTotal,invested:p.funds.reduce((n,f)=>n+f.invested,0),
    missing:funds.filter(f=>f.value===null).length,asOf:funds.flatMap(f=>f.price?[f.price.date]:[]).sort().at(-1)||null};
}
