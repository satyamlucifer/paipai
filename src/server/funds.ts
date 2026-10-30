import { parseNavAll, searchFunds, type FundPrice } from '../lib/amfi';

// AMFI publishes every scheme's NAV once a day in one public file (~1.5 MB). Each server instance keeps it 6 hours.
const SOURCE='https://portal.amfiindia.com/spages/NAVAll.txt',FRESH=6*36e5;

/** GET /api/funds?q=<name words>, ?codes=<scheme codes> or ?isins=<ISINs, as in a CAS>: public prices, no account needed. */
export function fundPrices(get:typeof fetch=fetch){
  type Prices={prices:Map<string,FundPrice>;isins:Map<string,string>};
  let cache:{at:number}&Prices|undefined,loading:Promise<Prices>|undefined;
  const prices=(now:number)=>{
    if(cache&&now-cache.at<FRESH)return Promise.resolve(cache);
    loading??=(async()=>{
      const r=await get(SOURCE,{cache:'no-store',redirect:'follow',signal:AbortSignal.timeout(20000)});
      if(!r.ok)throw new Error(`AMFI answered ${r.status}`);
      const isins=new Map<string,string>(),prices=parseNavAll(await r.text(),isins);cache={at:now,prices,isins};return cache;
    })().finally(()=>{loading=undefined;});
    return loading;
  };
  return async(url:URL,now=Date.now()):Promise<Response>=>{
    const q=(url.searchParams.get('q')||'').trim().slice(0,80),list=(name:string,re:RegExp)=>(url.searchParams.get(name)||'').split(',').map(c=>c.trim()).filter(c=>re.test(c)).slice(0,200);
    const codes=list('codes',/^\d{1,8}$/),isins=list('isins',/^IN[A-Z0-9]{10}$/);
    if(!q&&!codes.length&&!isins.length)return Response.json({error:'Ask with q (words from a fund name), codes (AMFI scheme codes) or isins.'},{status:400});
    try{
      const p=await prices(now);
      return Response.json({funds:q?searchFunds(p.prices,q):codes.length?codes.flatMap(c=>p.prices.get(c)??[]):isins.flatMap(i=>{const f=p.prices.get(p.isins.get(i)||'');return f?[{...f,isin:i}]:[];})});
    }
    catch{return Response.json({error:'Fund prices are unavailable right now. Try again in a little while.'},{status:503});}
  };
}
