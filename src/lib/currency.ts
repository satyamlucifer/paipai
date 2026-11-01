import { z } from 'zod';

import currencyCodes from './currency-codes.json';

// Keep validation and precision consistent across the server and older Android WebViews.
export const CURRENCIES=currencyCodes;
const codes=new Set(CURRENCIES);
export const currencyCode=z.string().refine(c=>codes.has(c),'Choose a supported currency.');
export const validDate=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s=>{const d=new Date(s+'T12:00:00Z');return !isNaN(+d)&&d.toISOString().slice(0,10)===s;},'Choose a real date.');
const digits=new Map<string,number>();
export function minorDigits(code:string){currencyCode.parse(code);if(!digits.has(code))digits.set(code,['BIF','CLP','DJF','GNF','ISK','JPY','KMF','KRW','PYG','RWF','UGX','UYI','VND','VUV','XAF','XOF','XPF'].includes(code)?0:['BHD','IQD','JOD','KWD','LYD','OMR','TND'].includes(code)?3:['CLF','UYW'].includes(code)?4:2);return digits.get(code)!;}
export const minorScale=(code:string)=>10**minorDigits(code);
const names=typeof Intl.DisplayNames==='function'?new Intl.DisplayNames(['en'],{type:'currency'}):null;
export const currencyName=(code:string)=>names?.of(code)||code;
const symbols=new Map<string,string>();
export function currencySymbol(code:string){if(!symbols.has(code))symbols.set(code,new Intl.NumberFormat('en-IN',{style:'currency',currency:code,currencyDisplay:'narrowSymbol'}).formatToParts(0).find(p=>p.type==='currency')?.value||code);return symbols.get(code)!;}
const safe=(n:bigint)=>{if(n>BigInt(Number.MAX_SAFE_INTEGER)||n<0n)throw new Error('Converted amount is too large.');return Number(n);};
/** Positive decimal rates become exact fractions; scientific notation from provider JSON is supported. */
export function decimalRatio(input:string):[bigint,bigint]{
  const m=/^(\d{1,20})(?:\.(\d{1,24}))?(?:e([+-]?\d{1,2}))?$/i.exec(input.trim());
  if(!m)throw new Error('Enter a positive exchange rate, with up to 24 decimal places.');
  const power=Number(m[3]||0)-(m[2]?.length||0);if(Math.abs(power)>40)throw new Error('Exchange rate is out of range.');
  const n=BigInt(m[1]+(m[2]||''));if(!n)throw new Error('Exchange rate must be greater than zero.');
  return power>=0?[n*10n**BigInt(power),1n]:[n,10n**BigInt(-power)];
}
export const rateText=z.string().max(64).refine(s=>{try{decimalRatio(s);return true;}catch{return false;}},'Enter a positive exchange rate.');
export const quoteSchema=z.object({from:currencyCode,to:currencyCode,rate:rateText,requestedDate:validDate,rateDate:validDate,source:z.enum(['frankfurter','fawazahmed0','manual','identity'])}).refine(q=>q.rateDate<=q.requestedDate,'The rate date cannot be later than the payment date.');
export type RateQuote=z.infer<typeof quoteSchema>;
export const fxSchema=z.object({currency:currencyCode,minor:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),quote:quoteSchema});
export type FxAmount=z.infer<typeof fxSchema>;
/** All conversion and half-up rounding happens in integers, including the currencies' different minor units. */
export function convertMinor(amount:number,from:string,to:string,rate:string):number{
  if(!Number.isSafeInteger(amount)||amount<0)throw new Error('Invalid currency amount.');
  const [n,d]=decimalRatio(rate),num=BigInt(amount)*n*BigInt(minorScale(to)),den=d*BigInt(minorScale(from));
  return safe((num*2n+den)/(2n*den));
}
export function invertRate(rate:string):string{
  const [n,d]=decimalRatio(rate),scale=10n**24n,value=(d*scale+n/2n)/n;
  if(!value)throw new Error('Exchange rate is out of range.');
  return `${value/scale}.${(value%scale).toString().padStart(24,'0')}`.replace(/0+$/,'').replace(/\.$/,'');
}
export function parseMinor(input:string,code:string):number{
  const text=input.trim(),places=minorDigits(code),m=/^(\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.(\d+))?$/.exec(text);
  if(!m||(m[2]?.length||0)>places)throw new Error(`Enter a positive ${code} amount with ${places?`up to ${places} decimals`:'no decimals'}.`);
  return safe(BigInt(m[1].replaceAll(',',''))*BigInt(minorScale(code))+BigInt((m[2]||'').padEnd(places,'0')||'0'));
}
export function minorText(n:number,code:string):string{
  if(!Number.isSafeInteger(n))throw new Error('Invalid amount.');
  const sign=n<0?'-':'',v=BigInt(Math.abs(n)),scale=BigInt(minorScale(code)),places=minorDigits(code);
  return sign+(v/scale).toString()+(places?'.'+(v%scale).toString().padStart(places,'0'):'');
}
const formatters=new Map<string,Intl.NumberFormat>();
export function formatMinor(n:number,code='INR',compact=false){
  const places=minorDigits(code),fraction=n%minorScale(code)!==0;
  const minimum=compact&&!fraction?0:places,key=`${code}:${minimum}`;
  if(!formatters.has(key))formatters.set(key,new Intl.NumberFormat('en-IN',{style:'currency',currency:code,currencyDisplay:'narrowSymbol',minimumFractionDigits:minimum,maximumFractionDigits:places}));
  return formatters.get(key)!.format(n/minorScale(code));
}
export const rateKey=(from:string,to:string,date:string)=>`${from}:${to}:${date}`;
export const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());

/** Equal splits are allocated in original minor units; conversion rounding stays with the payer. */
export function foreignShare(converted:number,originalMinor:number,count:number):number{
  if(!Number.isSafeInteger(converted)||converted<0||!Number.isSafeInteger(originalMinor)||originalMinor<=0||!Number.isInteger(count)||count<1)throw new Error('Invalid currency split.');
  const other=BigInt(Math.floor(originalMinor/count));
  return converted-Number(BigInt(count-1)*(BigInt(converted)*other/BigInt(originalMinor)));
}
