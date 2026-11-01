import { quoteSchema, rateKey, today, type RateQuote } from './currency';
type Storage=Pick<globalThis.Storage,'getItem'|'setItem'>;
const KEY='paipai-fx-cache-v1';
const browserStorage=():Storage|undefined=>{try{return typeof localStorage==='undefined'?undefined:localStorage;}catch{return;}};
function read(storage?:Storage):Record<string,unknown>{try{return JSON.parse(storage?.getItem(KEY)||'{}');}catch{return {};}}
export function cachedRate(from:string,to:string,date:string,storage=browserStorage()):RateQuote|null{
  const value=read(storage)[rateKey(from,to,date)] as {cachedAt?:number}|undefined;
  const r=quoteSchema.safeParse(value);
  if(date===today()&&Date.now()-(value?.cachedAt||0)>15*60000)return null;
  return r.success&&r.data.from===from&&r.data.to===to&&r.data.requestedDate===date?r.data:null;
}
export function rememberRate(quote:RateQuote,storage=browserStorage()){
  const q=quoteSchema.parse(quote),cache=read(storage),key=rateKey(q.from,q.to,q.requestedDate);delete cache[key];cache[key]={...q,cachedAt:Date.now()};
  try{storage?.setItem(KEY,JSON.stringify(Object.fromEntries(Object.entries(cache).slice(-2000))));}catch{/* The saved transaction still keeps its own rate. */}
}
const running=new Map<string,Promise<RateQuote>>();
export async function getRate(from:string,to:string,date:string):Promise<RateQuote>{
  if(from===to)return {from,to,requestedDate:date,rateDate:date,rate:'1',source:'identity'};
  const cached=cachedRate(from,to,date);if(cached)return cached;
  const key=rateKey(from,to,date);
  if(!running.has(key))running.set(key,(async()=>{
    const base=typeof window!=='undefined'&&window.PaisaNative?(window.PaisaNative.apiOrigin?.()||'https://paipai-web.vercel.app'):'';
    const r=await fetch(`${base}/api/fx?from=${from}&to=${to}&date=${date}`,{signal:AbortSignal.timeout(55000),credentials:'omit'});
    const value=await r.json();if(!r.ok)throw new Error(value.error||'Rates are unavailable. Enter your actual rate to save offline.');
    const q=quoteSchema.parse(value);if(q.from!==from||q.to!==to||q.requestedDate!==date)throw new Error('The rate response does not match this payment.');rememberRate(q);return q;
  })().finally(()=>running.delete(key)));
  return running.get(key)!;
}
