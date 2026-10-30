import { describe, expect, it } from 'vitest';
import { fundPrices } from '../src/server/funds';

const NAV=['Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Plan;Option;Net Asset Value;Date',
  '122639;INF879O01027;-;Parag Parikh Flexi Cap Fund;Direct Plan;Growth;88.8018;28-Oct-2026',
  '135762;INF846K01WO1;-;Axis Children\'s Fund;Direct Plan;Growth Option;28.9693;28-Oct-2026'].join('\r\n');

function source(responses:(string|number)[]){
  const calls:string[]=[];
  const get=async(url:string)=>{calls.push(url);const r=responses.shift()??NAV;return typeof r==='number'?new Response('down',{status:r}):new Response(r);};
  return {calls,get:get as unknown as typeof fetch};
}

describe('fund prices endpoint',()=>{
  it('searches by name and looks up codes, fetching AMFI once while fresh',async()=>{
    const {calls,get}=source([]),funds=fundPrices(get);let now=1_800_000_000_000;
    const ask=async(q:string)=>{const r=await funds(new URL(`https://x/api/funds?${q}`),now);return {status:r.status,body:await r.json()};};
    expect(await ask('q=parag')).toEqual({status:200,body:{funds:[{code:'122639',name:'Parag Parikh Flexi Cap Fund · Direct Plan · Growth',nav:888018,date:'2026-10-28'}]}});
    expect((await ask('codes=135762,999,abc')).body.funds.map((f:{code:string})=>f.code)).toEqual(['135762']);
    expect((await ask('isins=INF846K01WO1,INE000A01011,junk')).body.funds.map((f:{code:string;isin:string})=>[f.isin,f.code])).toEqual([['INF846K01WO1','135762']]);
    expect(calls).toHaveLength(1);
    now+=7*36e5;await ask('codes=122639');
    expect(calls).toEqual(['https://portal.amfiindia.com/spages/NAVAll.txt','https://portal.amfiindia.com/spages/NAVAll.txt']);
  });
  it('says what is wrong instead of failing silently',async()=>{
    const funds=fundPrices(source([503]).get);
    expect((await funds(new URL('https://x/api/funds'),0)).status).toBe(400);
    const down=await funds(new URL('https://x/api/funds?q=parag'),0);
    expect(down.status).toBe(503);expect((await down.json()).error).toMatch(/unavailable/);
  });
});
