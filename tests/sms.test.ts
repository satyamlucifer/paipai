import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildInbox, entryFor, fromText, isReady, parseSms, senderInfo, textFingerprint, type RawSms } from '../src/capture/sms';
import { applyLocalChange, validateSnapshot, type Snapshot } from '../src/lib/mobile-store';

// These strings exercise generic tokens only (currency, verbs, masked numbers, refs).
// They are not any bank's format: real formats belong in tests/fixtures/sms (TODO(me)).
const categories=JSON.parse(readFileSync('tests/fixtures/categories.json','utf8')).categories;
const base=():Snapshot=>({version:2,transactions:[],categories,candidates:[],analysis:{months:{}},capture:{since:'2026-10-01',seen:[],accounts:{}}});
// People are whoever you have split with: here, one earlier dinner shared with Asha and Meera.
const withPeople=()=>applyLocalChange(base(),{action:'save',id:'shared',date:'2026-09-01',description:'Dinner',amount:'99',kind:'expense',category:'Online + Dine Out',account:'Cash',splitWith:['Asha','Meera'],oneTime:false});
let n=0;
const sms=(body:string,at='2026-10-28T10:00:00+05:30',address='AB-BANKXX'):RawSms=>({id:(++n).toString(16).padStart(16,'0'),address,body,date:Date.parse(at)});
const ok=(body:string)=>{const p=parseSms(body);if(!p.ok)throw new Error(p.reason);return p;};
const manual=(date:string)=>applyLocalChange(base(),{action:'save',id:'m1',date,description:'Dinner',amount:'450',kind:'expense',category:'Online + Dine Out',account:'ICICI Savings',splitCount:1,oneTime:false});

describe('parseSms tokens',()=>{
  it('reads the transaction amount, not a balance or limit',()=>{
    expect(ok('Avl Bal Rs 9,999.00. Rs.1,250.50 debited from A/c XX1234').amount).toBe(125050);
    expect(ok('INR 2,40,000 credited to A/c XX9876. Avl Lmt INR 50,000').amount).toBe(24000000);
    expect(ok('₹ 99 paid to SHOP').amount).toBe(9900);
  });
  it('treats “credit card” as an instrument and uses the first direction word',()=>{
    expect(ok('INR 500.00 spent on Credit Card XX4321 at SHOP').direction).toBe('debit');
    expect(ok('Rs 500 debited from A/c XX11 and credited to A/c XX22').direction).toBe('debit');
    expect(ok('A/c XX11 credited with Rs 500 by MEERA').direction).toBe('credit');
  });
  it('extracts masked account, reference and payee',()=>{
    expect(ok('Rs.450.00 debited from A/c XX1234 to VPA swiggy.stores@okbank on 28-Oct. UPI Ref 123456789012')).toMatchObject({masked:'XX1234',ref:'123456789012',payee:'Swiggy Stores'});
    expect(ok('Rs 80 debited to your A/c XX1 at TEA STALL.').payee).toBe('Tea Stall');
  });
  it('skips messages that are not completed payments',()=>{
    for(const [body,reason] of [['Your OTP for Rs 500 is 123456','One-time password'],['Rs 4,057 will be debited on 05-Nov for EMI','Reminder or future payment'],['Payment of Rs 300 failed','Failed or declined payment'],['RAVI has requested Rs 200','Payment request, not a payment'],['Get cashback up to Rs 500 on recharge','Offer or promotion'],['Hello, lunch at 2?','No amount'],['Rs 500 balance in wallet','No debit or credit word']])
      expect(parseSms(body)).toEqual({ok:false,reason});
    expect(ok('Rs 450 debited from A/c XX1234. Never share your OTP.').amount).toBe(45000);
  });
});

describe('SMS inbox',()=>{
  it('suggests ledger kinds that keep totals right',()=>{
    const {ready}=buildInbox([sms('Rs 2,000 debited from A/c XX1234 for UPI Lite top-up'),sms('INR 1,40,000 credited to A/c XX1234 - SALARY OCT'),sms('Rs 500 credited to A/c XX1234 by ASHA RAO'),
      sms('Rs 15,000 debited from A/c XX1234 for SIP in mutual fund'),sms('Payment of Rs 5,000 received towards your Credit Card XX4321'),sms('Rs 250 refund credited to A/c XX1234 from SHOPCO')],withPeople());
    const find=(amount:number)=>ready.find(s=>s.amount===amount);
    expect(find(200000)).toMatchObject({kind:'transfer',destination:'UPI Lite'});
    expect(find(14000000)).toMatchObject({kind:'income',category:'Salary'});
    expect(find(50000)).toMatchObject({kind:'settle_up',person:'Asha'});
    expect(find(1500000)).toMatchObject({kind:'savings',category:'SIP'});
    expect(find(500000)).toMatchObject({kind:'card_payment',destination:'Credit card'});
    expect(find(25000)).toMatchObject({kind:'refund',payee:'Shopco'});
  });
  it('never re-suggests handled SMS and merges two messages for one payment',()=>{
    const a=sms('Rs 700 debited from A/c XX1234. UPI Ref 999988887777','2026-10-28T10:00:00+05:30','AB-BANKA'),b=sms('Rs 700 credited to A/c XX5678. UPI Ref 999988887777','2026-10-28T10:01:00+05:30','AB-BANKB');
    const c=sms('Rs 40 paid to TEA','2026-10-28T11:00:00+05:30','AB-BANKA'),d=sms('Rs 40 paid to TEA','2026-10-28T11:02:00+05:30','AB-BANKA');
    const e=sms('Rs 900 debited from A/c XX1234','2026-10-29T09:00:00+05:30','AB-BANKA'),f=sms('Rs 900 credited to A/c XX5678','2026-10-29T09:05:00+05:30','AB-BANKB');
    const old=sms('Rs 55 paid to TEA','2026-09-30T09:00:00+05:30');
    const {ready}=buildInbox([a,b,c,d,e,f,old],{...base(),capture:{since:'2026-10-01',seen:[c.id],accounts:{}}});
    expect(ready.map(s=>s.ids)).toEqual([[f.id],[e.id],[d.id],[a.id,b.id]]);
    expect(ready.at(-1)?.kind).toBe('transfer'); // Unreferenced debit/credit alerts remain separate for review.
  });
  it('offers to link a manual entry with the same amount within a day',()=>{
    const {ready}=buildInbox([sms('Rs 450 debited from A/c XX1234 to SWIGGY','2026-10-28T10:00:00+05:30'),sms('Rs 450 debited from A/c XX1234 to SWIGGY','2026-10-31T10:00:00+05:30')],manual('2026-10-27'));
    expect(ready.map(s=>s.match?.id??null)).toEqual([null,'m1']);
  });
  it('adds and ignores suggestions, learns the account and survives a backup round trip',()=>{
    const s1=sms('Rs 450 debited from A/c XX1234 to SWIGGY'),s2=sms('Rs 60 debited from A/c XX1234 to ZOMATO','2026-10-28T12:00:00+05:30'),s3=sms('Rs 1,500 credited to A/c XX1234 by MEERA','2026-10-28T13:00:00+05:30');
    let data=withPeople();
    const first=buildInbox([s1,s2,s3],data).ready.find(s=>s.amount===45000)!;
    expect(first).toMatchObject({kind:'expense',category:'Online + Dine Out',account:'Unspecified payment account'});expect(isReady(first)).toBe(false);
    data=applyLocalChange(data,{action:'capture-accept',items:[{captureIds:first.ids,masked:first.masked,entry:{...entryFor(first,'t1'),account:'ICICI Savings'}}]});
    expect(data.transactions[0]).toMatchObject({id:'t1',source:'sms',captureId:s1.id,amount:45000,share:45000,account:'ICICI Savings',needsReview:false});
    expect(data.capture!.accounts).toEqual({XX1234:'ICICI Savings'});
    expect(buildInbox([s1,s2,s3],data).ready.map(s=>[s.amount,s.kind,isReady(s)])).toEqual([[150000,'settle_up',true],[6000,'expense',true]]);
    expect(()=>applyLocalChange(data,{action:'capture-accept',items:[{captureIds:[s1.id],entry:entryFor(first,'t2')}]})).toThrow(/already handled/);
    data=applyLocalChange(data,{action:'capture-dismiss',captureIds:[s3.id]});
    expect(buildInbox([s1,s2,s3],data).ready.map(s=>s.amount)).toEqual([6000]);
    expect(validateSnapshot(JSON.parse(JSON.stringify(data))).capture).toEqual({since:'2026-10-01',seen:[s1.id,s3.id],accounts:{XX1234:'ICICI Savings'}});
  });
  it('turns shared or pasted text into the same suggestion, with a stable fingerprint',()=>{
    const s=fromText('  Rs 450 debited from A/c XX1234 to SWIGGY  ',base(),Date.parse('2026-10-28T10:00:00+05:30'));
    expect(s).toMatchObject({amount:45000,payee:'Swiggy',kind:'expense',date:'2026-10-28',sender:'Shared SMS'});
    expect(s.ids[0]).toBe(textFingerprint('Rs 450 debited from A/c XX1234 to SWIGGY'));expect(s.ids[0]).toMatch(/^[0-9a-f]{16}$/);
    expect(fromText('hello there',base()).amount).toBe(0);
  });
  it('links an SMS to an existing manual entry once',()=>{
    const s=sms('Rs 450 debited from A/c XX1234 to SWIGGY');
    let data=manual('2026-10-28');
    expect(buildInbox([s],data).ready[0].match?.id).toBe('m1');
    data=applyLocalChange(data,{action:'capture-link',captureIds:[s.id],id:'m1'});
    expect(data.transactions[0].captureId).toBe(s.id);expect(buildInbox([s],data).ready).toEqual([]);
    expect(()=>applyLocalChange(data,{action:'capture-link',captureIds:['00000000000000ff'],id:'m1'})).toThrow(/already linked/);
  });
});

// Shapes confirmed by a masked analysis of the owner's 2,599 money SMS (29 Oct 2026). Names, amounts and numbers here are made up.
const ICICI_UPI='ICICI Bank Acct XX123 debited for Rs 450.00 on 28-Oct-26; SWIGGY LIMITED credited. UPI:429876543210. Call 18002662 for dispute. SMS BLOCK 123 to 9215676766';
const ICICI_CARD='INR 499.00 spent using ICICI Bank Card XX4321 on 28-Oct-26 on AMAZON PAY IN E COMMERC. Avl Limit: INR 1,23,456.78. If not you, call 1800 2662/SMS BLOCK 4321 to 9215676766';
const IDFC_UPI='Your A/c XX5678 debited by Rs. 260.00 on 28-10-2026; FRESH MART credited. RRN 123456789012. Available balance Rs. 10,000.00. Team IDFC FIRST Bank';
describe('real bank shapes',()=>{
  it.each([
    [ICICI_UPI,{amount:45000,direction:'debit',payee:'Swiggy Limited',masked:'XX123',ref:'429876543210'}],
    ['Dear Customer, Acct XX123 is credited with Rs 1,500.00 on 28-Oct-26 from RAVI SINGH. UPI:512345678901-ICICI Bank.',{amount:150000,direction:'credit',payee:'Ravi Singh'}],
    [ICICI_CARD,{amount:49900,direction:'debit',payee:'Amazon Pay In E Commerc',masked:'XX4321'}],
    ['Rs 199.00 debited from ICICI Bank Savings Account XX123 on 28-Oct-26 towards NETFLIX for UPI Mandate AutoPay. Ref No. 123456789012',{amount:19900,payee:'Netflix'}],
    ['Dear UPI user A/C X1234 debited by 450.0 on date 28Oct26 trf to RAMESH KUMAR Refno 123456789012 If not u? call 1800111109 for other services-18001234 -SBI',{amount:45000,direction:'debit',payee:'Ramesh Kumar',masked:'XX1234'}],
    ['Dear SBI User, your A/c X1234-credited by Rs.500 on 28Oct26 transfer from ASHA RAO Ref No 123456789012 -SBI',{amount:50000,direction:'credit',payee:'Asha Rao'}],
    [IDFC_UPI,{amount:26000,direction:'debit',payee:'Fresh Mart',masked:'XX5678'}],
    ['Spent INR 450.00\nAxis Bank Card no. XX4321\n28-10-26 10:20:30 IST\nBLINKIT\nAvl Limit: INR 50,000.00\nNot you? SMS BLOCK 4321 to 919951860002',{amount:45000,direction:'debit',payee:'Blinkit',masked:'XX4321'}],
    ['Rs. 450.00 spent on your SBI Credit Card ending with 4321 at SWIGGY on 28-10-26 via UPI (Ref No. 123456789012). Trxn. not done by you? Report at https://sbicard.com/Dispute',{amount:45000,payee:'Swiggy',masked:'XX4321'}],
    ['Payment of Rs 120 using Amazon Pay balance is successful at ZOMATO. Amazon Pay balance is Rs 880. If not u? call 18003009009 - SMS via Amazon',{amount:12000,direction:'debit',payee:'Zomato'}],
  ])('%s',(body,expected)=>expect(parseSms(body)).toMatchObject({ok:true,...expected}));
  it('skips requests and reminders even when they say “received” or “paid”, and refunds that have not arrived',()=>{
    expect(parseSms('Dear Customer, You have received a collect request from SHOPCO for Rs.100.00. Pay via BHIM SBI Pay - SBI')).toEqual({ok:false,reason:'Payment request, not a payment'});
    expect(parseSms('Payment of INR 5,000.00 for Axis Bank Credit Card no. XX4321 is due on 05-11-26 with minimum amount due of INR 500.00. Ignore if paid.')).toEqual({ok:false,reason:'Reminder or future payment'});
    expect(parseSms('Refund of Rs. 250 for order 123 will be credited to your account in 3 to 5 days').ok).toBe(false);
  });
  it('names the issuer from the sender ID, ignores non-bank senders and names a new account after the issuer and masked number',()=>{
    expect([senderInfo('JD-ICICIT-S'),senderInfo('AX-SBICRD-S'),senderInfo('VM-SBIUPI'),senderInfo('BZ-NSEIPO-S'),senderInfo('AB-BANKXX')]).toEqual([{issuer:'ICICI',type:'bank'},{issuer:'SBI Card',type:'card'},{issuer:'SBI',type:'bank'},null,{issuer:'',type:'bank'}]);
    const {ready}=buildInbox([sms(ICICI_UPI,'2026-10-28T09:00:00+05:30','JD-ICICIT-S'),sms(ICICI_CARD,'2026-10-28T11:00:00+05:30','JD-ICICIT-S'),sms(IDFC_UPI,'2026-10-28T13:00:00+05:30','AD-IDFCFB-S'),
      sms('Dear Investor, UPI mandate for Rs 999 received for IPO','2026-10-28T15:00:00+05:30','BZ-NSEIPO-S')],base());
    expect(ready.map(s=>[s.issuer,s.account])).toEqual([['IDFC FIRST','IDFC FIRST A/c ••5678'],['ICICI','ICICI Credit Card ••4321'],['ICICI','ICICI A/c ••123']]);
  });
});

// Regression: amount and arrival time are not transaction identity.
it('never merges equal-value purchases across senders or conflicting bank references',()=>{
  const a=sms('Rs 450 debited from A/c XX1234 to SHOP. UPI Ref 111122223333','2026-10-28T10:00:00+05:30','AB-BANKA');
  const b=sms('Rs 450 debited from A/c XX5678 to SHOP. UPI Ref 999988887777','2026-10-28T10:01:00+05:30','AB-BANKB');
  const c=sms('Rs 450 credited to A/c XX5678','2026-10-28T10:02:00+05:30','AB-BANKB');
  expect(buildInbox([a,b,c],base()).ready).toHaveLength(3);
});
