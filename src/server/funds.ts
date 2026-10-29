import { parseNavAll, searchFunds, type FundPrice } from '../lib/amfi';

// AMFI publishes every scheme's NAV once a day in one public file (~1.5 MB). Each server instance keeps it 6 hours.
const SOURCE='https://portal.amfiindia.com/spages/NAVAll.txt',FRESH=6*36e5;

/** GET /api/funds?q=<name words> or ?codes=<scheme codes>: public prices, no account needed. */
export function fundPrices(get:typeof fetch=fetch){
  let cache:{at:number;prices:Map<string,FundPrice>}|undefined,loading:Promise<Map<string,FundPrice>>|undefined;
  const prices=(now:number)=>{
    if(cache&&now-cache.at<FRESH)return Promise.resolve(cache.prices);
    loading??=(async()=>{
      const r=await get(SOURCE,{cache:'no-store',redirect:'follow',signal:AbortSignal.timeout(20000)});
      if(!r.ok)throw new Error(`AMFI answered ${r.status}`);
      const p=parseNavAll(await r.text());cache={at:now,prices:p};return p;
    })().finally(()=>{loading=undefined;});
    return loading;
  };
  return async(url:URL,now=Date.now()):Promise<Response>=>{
    const q=(url.searchParams.get('q')||'').trim().slice(0,80),codes=(url.searchParams.get('codes')||'').split(',').map(c=>c.trim()).filter(c=>/^\d{1,8}$/.test(c)).slice(0,200);
    if(!q&&!codes.length)return Response.json({error:'Ask with q (words from a fund name) or codes (AMFI scheme codes).'},{status:400});
    try{const p=await prices(now);return Response.json({funds:q?searchFunds(p,q):codes.flatMap(c=>p.get(c)??[])});}
    catch{return Response.json({error:'Fund prices are unavailable right now. Try again in a little while.'},{status:503});}
  };
}
