import { describe, expect, it } from 'vitest';
import { parseNavAll, searchFunds } from '../src/lib/amfi';
import { applyLocalChange, emptySnapshot, validateSnapshot } from '../src/lib/mobile-store';
import { fundValue, importStatement, parseUnits, portfolioTotals, type Holding, type Portfolio } from '../src/lib/portfolio';
import { mergeDoc } from '../src/lib/sync';

// Real lines from AMFI's public NAVAll.txt (portal.amfiindia.com/spages/NAVAll.txt, 29 Oct 2026): 8 columns, CRLF line
// endings, category and AMC lines between the data, and old segregated schemes with no plan and a 0 NAV.
const NAV=['Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Plan;Option;Net Asset Value;Date',' ',
  'Open Ended Schemes(Equity Scheme - Flexi Cap Fund)',' ',
  '122639;INF879O01027;-;Parag Parikh Flexi Cap Fund;Direct Plan;Growth;88.8018;28-Oct-2026',
  '135762;INF846K01WO1;-;Axis Children\'s Fund;Direct Plan;Growth Option;28.9693;28-Oct-2026',
  '148432;-;-;UTI - Credit Risk Fund (Segregated - 07072020);;;0;14-Jul-2020',''].join('\r\n');

describe('AMFI NAV file',()=>{
  it('reads scheme code, a readable name, the NAV to 4 decimals and the date',()=>{
    const prices=parseNavAll(NAV);
    expect(prices.get('122639')).toEqual({code:'122639',name:'Parag Parikh Flexi Cap Fund · Direct Plan · Growth',nav:888018,date:'2026-10-28'});
    expect(prices.get('135762')?.nav).toBe(289693);
    expect(prices.has('148432')).toBe(false); // no price to value a holding with
  });
  it('finds columns by name, so the older 6-column layout still reads',()=>{
    const old='Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Net Asset Value;Date\r\n122639;INF879O01027;-;Parag Parikh Flexi Cap Fund - Direct Plan - Growth;88.8018;28-Oct-2026';
    expect(parseNavAll(old).get('122639')).toEqual({code:'122639',name:'Parag Parikh Flexi Cap Fund - Direct Plan - Growth',nav:888018,date:'2026-10-28'});
    expect(()=>parseNavAll('<html>Document moved</html>')).toThrow(/AMFI/);
    const isins=new Map<string,string>();parseNavAll(NAV,isins);
    expect([...isins]).toEqual([['INF879O01027','122639'],['INF846K01WO1','135762']]);
  });
  it('searches by every word typed, in any case',()=>{
    const prices=parseNavAll(NAV);
    expect(searchFunds(prices,'parag FLEXI').map(f=>f.code)).toEqual(['122639']);
    expect(searchFunds(prices,'axis child direct').map(f=>f.code)).toEqual(['135762']);
    expect(searchFunds(prices,'  ')).toEqual([]);
  });
});

describe('valuing holdings',()=>{
  it('multiplies units by NAV exactly and rounds half up to the paisa',()=>{
    expect(fundValue(parseUnits('123.456'),888018)).toBe(1096312); // 123.456 × ₹88.8018 = ₹10,963.1150208
    expect(fundValue(parseUnits('0.001'),5000)).toBe(0);          // ₹0.0005
    expect(fundValue(parseUnits('0.001'),50000)).toBe(1);         // ₹0.005 rounds up
    expect(fundValue(parseUnits('9,99,99,999.999'),99999999)).toBe(99999998999000); // (10¹¹−1)×(10⁸−1)/10⁵, exact with no floating-point drift
  });
  it('reads units with up to 3 decimals and nothing else',()=>{
    expect(parseUnits(' 12.5 ')).toBe(12500);
    for(const bad of ['','0','-1','1.2345','abc','1e3'])expect(()=>parseUnits(bad)).toThrow();
  });
  it('totals funds with a price and assets, and says how many funds still need one',()=>{
    const t=portfolioTotals({funds:[{code:'122639',name:'PPFAS',units:123456,invested:1000000},{code:'999',name:'Unknown',units:1000,invested:0}],
      assets:[{id:'a',name:'SBI FD',kind:'fd',value:20000000,asOf:'2026-10-29'}]},{'122639':{code:'122639',name:'PPFAS',nav:888018,date:'2026-10-28'}});
    expect(t).toMatchObject({fundsTotal:1096312,assetsTotal:20000000,total:21096312,missing:1,asOf:'2026-10-28'});
    expect(t.funds[0]).toMatchObject({value:1096312,gain:96312});
    expect(t.funds[1]).toMatchObject({value:null,gain:null});
  });
});

describe('portfolio in the ledger',()=>{
  const fund={action:'portfolio-fund',code:'122639',name:'Parag Parikh Flexi Cap Fund · Direct Plan · Growth',units:'123.456',invested:'10,000'};
  it('adds, updates and removes funds and assets, and survives validation',()=>{
    let s=applyLocalChange(emptySnapshot(),fund);
    s=applyLocalChange(s,{...fund,units:'200'});
    s=applyLocalChange(s,{action:'portfolio-asset',id:'a1',name:'SBI FD',kind:'fd',value:'2,00,000',asOf:'2026-10-29'});
    expect(s.portfolio).toMatchObject({funds:[{code:'122639',name:fund.name,units:200000,invested:1000000}],assets:[{id:'a1',name:'SBI FD',kind:'fd',value:20000000,asOf:'2026-10-29'}]});
    expect(validateSnapshot(structuredClone(s)).portfolio).toEqual(s.portfolio);
    s=applyLocalChange(applyLocalChange(s,{action:'portfolio-fund-remove',code:'122639'}),{action:'portfolio-asset-remove',id:'a1'});
    expect(s.portfolio).toMatchObject({funds:[],assets:[]});
  });
  it('rejects holdings it cannot value or store',()=>{
    for(const bad of [{...fund,code:'abc'},{...fund,units:'1.2345'},{...fund,invested:'-5'}])expect(()=>applyLocalChange(emptySnapshot(),bad)).toThrow();
    expect(()=>applyLocalChange(emptySnapshot(),{action:'portfolio-asset',id:'a1',name:'Gold',kind:'crypto',value:'10',asOf:'2026-10-29'})).toThrow();
  });
  it('merges two devices by scheme code and asset id, newer side winning',()=>{
    const phone={funds:[{code:'1',name:'A',units:1000,invested:0},{code:'2',name:'B',units:2000,invested:0}],assets:[]};
    const web={funds:[{code:'2',name:'B',units:5000,invested:0}],assets:[{id:'x',name:'Gold',kind:'gold',value:100,asOf:'2026-10-01'}]};
    expect(mergeDoc('portfolio',phone,web,false)).toEqual({funds:[{code:'1',name:'A',units:1000,invested:0},{code:'2',name:'B',units:5000,invested:0}],assets:web.assets});
  });
});

describe('holdings from a CAS',()=>{
  const h=(key:string,isin:string,value:number,asOf='2026-09-30',extra:Partial<Holding>={}):Holding=>({key,account:key,isin,name:isin,quantity:10000,price:value/10*100,value,asOf,...extra});
  const before:Portfolio={funds:[{code:'122639',name:'Parag Parikh Flexi Cap Fund',units:1000,invested:0},{code:'135762',name:'Axis Children’s Fund',units:2000,invested:0}],assets:[],
    holdings:[h('ACME ••5678','INE000A01011',100000,'2026-08-31'),h('OMEGA ••4321','INE000B01019',5000,'2026-08-31'),h('ZED ••1111','INE000C01017',7000,'2026-08-31')],
    statements:[{key:'ACME ••5678',asOf:'2026-08-31'},{key:'OMEGA ••4321',asOf:'2026-08-31'},{key:'ZED ••1111',asOf:'2026-08-31'}]};
  const sept={asOf:'2026-09-30',keys:['ACME ••5678','OMEGA ••4321'],holdings:[h('ACME ••5678','INE000A01011',120000),h('ACME ••5678','INF879O01027',50000,'2026-09-30',{code:'122639'})],dropFunds:['122639']};

  it('replaces the accounts a statement lists, clears an emptied one, keeps the rest, and drops funds it now covers',()=>{
    const p=importStatement(before,sept);
    expect(p.holdings!.map(x=>[x.key,x.isin,x.value])).toEqual([['ZED ••1111','INE000C01017',7000],['ACME ••5678','INE000A01011',120000],['ACME ••5678','INF879O01027',50000]]);
    expect(p.statements).toEqual([{key:'ZED ••1111',asOf:'2026-08-31'},{key:'ACME ••5678',asOf:'2026-09-30'},{key:'OMEGA ••4321',asOf:'2026-09-30'}]);
    expect(p.funds.map(f=>f.code)).toEqual(['135762']);
  });
  it('never lets an older statement overwrite a newer one',()=>{
    const p=importStatement(before,sept),july={...sept,asOf:'2026-07-31',holdings:[h('ACME ••5678','INE000A01011',1,'2026-07-31')],dropFunds:['135762']};
    expect(importStatement(p,july)).toEqual(p);
  });
  it('values matched funds at the day’s NAV and everything else at the statement’s price',()=>{
    const p=importStatement(before,sept),nav={code:'122639',name:'Parag Parikh Flexi Cap Fund',nav:888018,date:'2026-10-28'};
    const t=portfolioTotals(p,{'122639':nav});
    expect(t.holdings.map(x=>[x.isin,x.current])).toEqual([['INE000C01017',7000],['INE000A01011',120000],['INF879O01027',88802]]); // 10 units × ₹88.8018
    expect([t.sharesTotal,t.casFundsTotal,t.total]).toEqual([127000,88802,127000+88802+fundValue(2000,0)]);
    expect(t.statementAsOf).toBe('2026-09-30');
    // A NAV older than the statement doesn't replace its value.
    expect(portfolioTotals(p,{'122639':{...nav,date:'2026-09-01'}}).casFundsTotal).toBe(50000);
  });
  it('syncs per account: the newer statement wins, also when it emptied the account',()=>{
    const phone=importStatement(before,sept),web=before;
    const merged=mergeDoc('portfolio',web,phone,false) as Portfolio;
    expect(merged.holdings!.map(x=>x.key)).toEqual(['ACME ••5678','ACME ••5678','ZED ••1111']);
    expect((mergeDoc('portfolio',phone,web,false) as Portfolio).holdings).toEqual(merged.holdings);
    expect(mergeDoc('portfolio',{funds:[],assets:[]},{funds:[],assets:[]},true)).toEqual({funds:[],assets:[]});
  });
  it('imports through the ledger, checked by its schema',()=>{
    const s=applyLocalChange({...emptySnapshot(),portfolio:before},{action:'portfolio-cas',...sept});
    expect(s.portfolio!.holdings).toHaveLength(3);
    expect(()=>applyLocalChange(s,{action:'portfolio-cas',...sept,holdings:[{...sept.holdings[0],isin:'not an isin'}]})).toThrow();
  });
});
