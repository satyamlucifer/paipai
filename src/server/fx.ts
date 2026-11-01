import { quoteSchema, currencyCode, validDate, today, type RateQuote } from '../lib/currency';

/** No transaction amounts, users, account names or identifiers are sent to providers. */
export function exchangeRates(get:typeof fetch=fetch){
  const cache=new Map<string,{quote:RateQuote;at:number}>(),pending=new Map<string,Promise<RateQuote>>();
  const load=async(from:string,to:string,date:string,current:boolean):Promise<RateQuote>=>{
    const deadline=Date.now()+25000;
    const request=async(url:string)=>{const remaining=deadline-Date.now();if(remaining<=0)throw new Error('Rate lookup timed out.');const res=await get(url,{signal:AbortSignal.timeout(Math.min(6000,remaining)),redirect:'error',next:{revalidate:current?900:86400}} as RequestInit);if(!res.ok)throw new Error('Rate unavailable.');return await res.json();};
    try{
      const data=await request(`https://api.frankfurter.dev/v2/rate/${from.toLowerCase()}/${to.toLowerCase()}?date=${date}`);
      return quoteSchema.parse({from:data.base,to:data.quote,requestedDate:date,rateDate:data.date,rate:String(data.rate),source:'frankfurter'});
    }catch{/* Unsupported or unavailable: try only dated snapshots, never latest. */}
    for(let days=0;days<7&&Date.now()<deadline;days++){
      const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-days);const requested=d.toISOString().slice(0,10);
      for(const host of [`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${requested}/v1`,`https://${requested}.currency-api.pages.dev/v1`]){
        try{
          const data=await request(`${host}/currencies/${from.toLowerCase()}.json`),rate=data[from.toLowerCase()]?.[to.toLowerCase()];
          if(data.date!==requested||rate===undefined)continue;
          return quoteSchema.parse({from,to,requestedDate:date,rateDate:data.date,rate:String(rate),source:'fawazahmed0'});
        }catch{/* Try the mirror or latest earlier snapshot. */}
      }
    }
    throw new Error('No historical rate is available. Enter the rate from your receipt or card statement.');
  };
  return async(url:URL,now=today()):Promise<Response>=>{
    const from=(url.searchParams.get('from')||'').toUpperCase(),to=(url.searchParams.get('to')||'INR').toUpperCase(),date=url.searchParams.get('date')||now;
    if(!currencyCode.safeParse(from).success||!currencyCode.safeParse(to).success||!validDate.safeParse(date).success||date>now||date<'1999-01-01')return Response.json({error:'Choose supported currencies and a date between 1999 and today.'},{status:400});
    if(from===to)return Response.json({from,to,rate:'1',requestedDate:date,rateDate:date,source:'identity'});
    const key=`${from}:${to}:${date}`;
    try{
      if(date===now&&cache.has(key)&&Date.now()-cache.get(key)!.at>15*60000)cache.delete(key);
      if(!cache.has(key)){
        if(!pending.has(key))pending.set(key,load(from,to,date,date===now).finally(()=>pending.delete(key)));
        const q=await pending.get(key)!;
        if(q.from!==from||q.to!==to)throw new Error('Unexpected currency pair.');
        if(cache.size>=1000)cache.delete(cache.keys().next().value!);cache.set(key,{quote:q,at:Date.now()});
      }
      return Response.json(cache.get(key)!.quote,{headers:{'Cache-Control':`private, max-age=${date===now?900:86400}`}});
    }catch{return Response.json({error:'Historical rates are unavailable. Try again or enter your actual exchange rate.'},{status:503});}
  };
}
