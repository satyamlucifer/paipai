import { describe, expect, it } from 'vitest';
import { aaRows } from '../src/imports/aa';
import { statementMatches, suggestedDecision } from '../src/imports/statement';
import { applyLocalChange, emptySnapshot } from '../src/lib/mobile-store';

// Shaped like Setu's GET /sessions/:id response for a deposit account (fips → accounts → data → account), with the
// ReBIT transaction fields Setu documents. Values are made up; check against Setu FIP mock data in the sandbox.
const txn=(over:Record<string,unknown>={})=>({txnId:'T1',type:'DEBIT',mode:'UPI',amount:'450.00',currentBalance:'1000.00',transactionTimestamp:'2026-10-27T20:00:00+00:00',valueDate:'2026-10-27',narration:'Grocery store',reference:'412345678901',...over});
const session=(transactions:unknown[],account:Record<string,unknown>={})=>({status:'COMPLETED',fips:[{fipID:'setu-fip',accounts:[{linkRefNumber:'L1',maskedAccNumber:'XXXXXXXX1234',FIstatus:'READY',
  data:{account:{type:'deposit',maskedAccNumber:'XXXXXXXX1234',linkedAccRef:'ACC-REF-1',version:'1.1',profile:{},summary:{},transactions:{startDate:'2026-10-01',endDate:'2026-10-29',transaction:transactions},...account}}}]}]});

describe('Account Aggregator transactions',()=>{
  it('become statement rows in rupees and paise, on the Indian date, with the bank reference',()=>{
    const [row]=aaRows(session([txn()]));
    expect(row).toMatchObject({date:'2026-10-28',description:'Grocery store',amount:45000,direction:'debit',account:'Bank ••1234',reference:'412345678901'});
    expect(aaRows(session([txn({type:'CREDIT',amount:'1,20,000.5',transactionTimestamp:undefined,valueDate:'2026-10-01',narration:'  '})]))[0])
      .toMatchObject({date:'2026-10-01',amount:12000050,direction:'credit',description:'Bank transaction'});
  });
  it('keeps the same key for the same bank transaction, so fetching again never imports it twice',()=>{
    const once=aaRows(session([txn(),txn({txnId:'T2'})])),again=aaRows(session([txn({txnId:'T2'}),txn()]));
    expect(new Set(once.map(r=>r.key))).toEqual(new Set(again.map(r=>r.key)));
    expect(once[0].key).not.toBe(once[1].key);
    expect(aaRows(session([txn()],{linkedAccRef:'ACC-REF-2'}))[0].key).not.toBe(once.find(r=>r.line===1)!.key);
  });
  it('names the account the way you call it, and skips accounts that are not bank deposits',()=>{
    expect(aaRows(session([txn()]),masked=>masked.endsWith('1234')?'HDFC savings':'')[0].account).toBe('HDFC savings');
    expect(aaRows(session([txn()],{type:'mutual_funds'}))).toEqual([]);
  });
  it('rejects a transaction it cannot read, naming which one',()=>{
    expect(()=>aaRows(session([txn(),txn({txnId:'T9',amount:'abc'})]))).toThrow(/T9/);
    expect(()=>aaRows({fips:'nope'})).toThrow(/Account Aggregator/);
  });
  it('links to the SMS entry with the same reference instead of counting the payment twice',()=>{
    const data=applyLocalChange(emptySnapshot(),{action:'save',id:'sms-1',date:'2026-10-28',description:'Grocery store',amount:'450',kind:'expense',category:'Grocery',account:'Bank ••1234',oneTime:false,bankReference:'412345678901'});
    const [row]=aaRows(session([txn()]));
    expect(suggestedDecision(row,statementMatches(row,data))).toEqual({decision:'link',matchId:'sms-1'});
  });
});
