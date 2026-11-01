import { describe, expect, it } from 'vitest';
import { convertMinor, decimalRatio, formatMinor, minorText, parseMinor } from '../src/lib/currency';
import { makeTransaction } from '../src/lib/validation';
import { emptySnapshot, validateSnapshot } from '../src/lib/mobile-store';
import { reportingView } from '../src/lib/reporting';
import { mergeDoc, validateRecord } from '../src/lib/sync';

const quote={from:'USD',to:'INR',requestedDate:'2026-10-29',rateDate:'2026-10-28',rate:'95.27',source:'frankfurter' as const};
describe('integer currency arithmetic',()=>{
  it('parses and rounds each currency at its own exponent',()=>{
    expect(parseMinor('12.34','USD')).toBe(1234);expect(parseMinor('1,234','JPY')).toBe(1234);expect(parseMinor('12.345','BHD')).toBe(12345);
    expect(()=>parseMinor('12.1','JPY')).toThrow();expect(()=>parseMinor('12.345','USD')).toThrow();
    expect(convertMinor(1200,'USD','INR','95.27')).toBe(114324);
    expect(convertMinor(1,'JPY','BHD','0.0025')).toBe(3); // half up to a fils
    expect(convertMinor(12345,'BHD','JPY','400')).toBe(4938);
    expect(decimalRatio('1e-7')).toEqual([1n,10000000n]);
    expect(minorText(12345,'BHD')).toBe('12.345');expect(formatMinor(1234,'JPY')).not.toContain('.00');
    expect(()=>convertMinor(1,'USD','INR','0')).toThrow();expect(()=>convertMinor(Number.MAX_SAFE_INTEGER,'USD','INR','999')).toThrow();
  });
  it('locks original evidence and validates it on save and backup restore',()=>{
    const s=emptySnapshot(),entry={action:'save',id:'fx',date:'2026-10-29',description:'Lunch',amount:'1143.24',kind:'expense',category:'Grocery',account:'Bank account',oneTime:false,fx:{currency:'USD',minor:1200,quote}};
    const t=makeTransaction(entry,s.categories);expect(t.amount).toBe(114324);expect(t.fx?.minor).toBe(1200);
    expect(()=>makeTransaction({...entry,amount:'100'},s.categories)).toThrow(/conversion/i);
    expect(validateSnapshot({...s,transactions:[t]}).transactions[0].fx).toEqual(t.fx);
    expect(validateRecord({kind:'tx',id:t.id,data:t,updatedAt:1,deleted:false}).data).toMatchObject({fx:t.fx});
  });
  it('reports in a selected currency without changing canonical entries or their original amount',()=>{
    const s=emptySnapshot();s.transactions=[makeTransaction({action:'save',id:'old',date:'2026-10-29',description:'Shop',amount:'100',kind:'expense',category:'Grocery',account:'Cash',oneTime:false},s.categories)];
    s.preferences={baseCurrency:'USD',recentCurrencies:['USD'],rates:{'INR:USD:2026-10-29':{...quote,from:'INR',to:'USD',rate:'0.0125',rateDate:'2026-10-29'}},budgetQuote:{...quote,from:'INR',to:'USD',rate:'0.0125',rateDate:'2026-10-29'}};
    const view=reportingView(s);expect(view.missing).toHaveLength(0);expect(view.snapshot.transactions[0].amount).toBe(125);expect(s.transactions[0].amount).toBe(10000);
    const missing=reportingView({...s,preferences:{...s.preferences,rates:{}}});expect(missing.missing).toEqual(['2026-10-29']);expect(missing.snapshot.transactions).toHaveLength(0);
    const remote={...s.preferences,recentCurrencies:['EUR'],rates:{}};
    expect(mergeDoc('preferences',s.preferences,remote,true)).toMatchObject({rates:s.preferences.rates});
  });
});

it('splits a three-decimal foreign purchase in its original minor units before conversion',()=>{
  const s=emptySnapshot(),t=makeTransaction({action:'save',id:'fils',date:'2026-10-29',description:'Shared',amount:'0.60',kind:'expense',category:'Grocery',account:'Cash',oneTime:false,splitWith:['Asha'],fx:{currency:'BHD',minor:3,quote:{from:'BHD',to:'INR',requestedDate:'2026-10-29',rateDate:'2026-10-29',rate:'200',source:'manual'}}},s.categories);
  expect(t.share).toBe(40);expect(t.amount-t.share).toBe(20); // 2 fils for you, 1 for Asha
});
