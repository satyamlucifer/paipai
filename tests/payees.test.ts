import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildInbox, entryFor, isReady, type RawSms } from '../src/capture/sms';
import { applyLocalChange, type Snapshot } from '../src/lib/mobile-store';
import { cleanTags, hintCategory, payeeKey, remembered, vpaIn } from '../src/lib/payees';
import { defaultCategories } from '../src/lib/personal';

// Generic tokens only (amount, verb, masked number, "to <payee>"), not any bank's format.
const base=():Snapshot=>({version:2,transactions:[],categories:defaultCategories(),candidates:[],analysis:{months:{}}});
let n=0;
const sms=(body:string,at='2026-10-28T10:00:00+05:30'):RawSms=>({id:(++n).toString(16).padStart(16,'0'),address:'AB-BANKXX',body,date:Date.parse(at)});
const accept=(d:Snapshot,s:ReturnType<typeof buildInbox>['ready'][number],entry:Record<string,unknown>={},now=1)=>
  applyLocalChange(d,{action:'capture-accept',items:[{captureIds:s.ids,masked:s.masked,entry:{...entryFor(s,`t${++n}`),...entry}}]},now);

describe('payee keys',()=>{
  it('uses the UPI ID when the message has one, else the payee name',()=>{
    expect(payeeKey('Raja.K99@OKSBI','Raja K99')).toBe('raja.k99@oksbi');
    expect(payeeKey(null,'  Raja   Kumar ')).toBe('raja kumar');
    expect(payeeKey(null,'')).toBe('');
  });
  it('finds a UPI ID but not an email address or a web link',()=>{
    expect(vpaIn('Rs 20 debited from A/c XX1234 to rajak99@oksbi. Ref 123456789012')).toBe('rajak99@oksbi');
    expect(vpaIn('Rs 20 debited. Not you? Write to care@examplebank.com')).toBeNull();
    expect(vpaIn('Rs 20 debited. Details: https://examplebank.in/x@y')).toBeNull();
  });
});

describe('remembered choices',()=>{
  const save=(d:Snapshot,id:string,date:string,extra:Record<string,unknown>,now:number)=>applyLocalChange(d,{action:'save',id,date,description:'Raja tea stall',amount:'20',kind:'expense',category:'Tea & snacks',account:'Cash',splitCount:1,oneTime:false,payeeId:'rajak99@oksbi',...extra},now);
  it('follows your latest edit, even of an older entry',()=>{
    let d=save(base(),'a','2026-10-01',{},1);
    d=save(d,'b','2026-10-05',{tags:['tea']},2);
    expect(remembered('rajak99@oksbi',d.transactions)).toMatchObject({description:'Raja tea stall',category:'Tea & snacks',tags:['tea']});
    d=save(d,'a','2026-10-01',{category:'Grocery',tags:['grocery','milk']},3); // You recategorise the older one later.
    expect(remembered('rajak99@oksbi',d.transactions)).toMatchObject({category:'Grocery',tags:['grocery','milk']});
  });
  it('ignores deleted entries and unknown payees',()=>{
    let d=save(base(),'a','2026-10-01',{},1);
    expect(remembered('someone@okaxis',d.transactions)).toBeNull();
    d=applyLocalChange(d,{action:'delete',id:'a'},2);
    expect(remembered('rajak99@oksbi',d.transactions)).toBeNull();
  });
});

describe('the SMS journey',()=>{
  it('the second payment to the same UPI ID comes back named, categorised and tagged',()=>{
    const first=buildInbox([sms('Rs 20.00 debited from A/c XX1234 to rajak99@oksbi. Ref 123456789012')],base()).ready[0];
    expect(first.payeeId).toBe('rajak99@oksbi');expect(first.hint).toBeNull();
    // You name the stall, pick the category and tag it once.
    const d=accept(base(),first,{description:'Raja tea stall',category:'Tea & snacks',tags:['tea','cigarette'],item:'Chai',account:'Bank account'});
    expect(d.transactions[0]).toMatchObject({payeeId:'rajak99@oksbi',description:'Raja tea stall',tags:['tea','cigarette'],item:'Chai'});
    const next=buildInbox([sms('Rs 30.00 debited from A/c XX1234 to rajak99@oksbi. Ref 223456789012','2026-10-29T09:00:00+05:30')],d).ready[0];
    expect(next).toMatchObject({hint:'memory',category:'Tea & snacks',description:'Raja tea stall',tags:['tea','cigarette'],item:'Chai'});
    expect(isReady(next)).toBe(true);
    expect(entryFor(next,'x')).toMatchObject({description:'Raja tea stall',category:'Tea & snacks',tags:['tea','cigarette'],item:'Chai',payeeId:'rajak99@oksbi'});
  });
  it('remembers a payee by name when the message has no UPI ID',()=>{
    const first=buildInbox([sms('Rs 450.00 debited from A/c XX1234 to RAJA KUMAR on 28-10-26')],base()).ready[0];
    expect(first.payeeId).toBe('raja kumar');
    const d=accept(base(),first,{category:'Grocery',tags:['kirana']});
    const next=buildInbox([sms('Rs 120.00 debited from A/c XX1234 to RAJA KUMAR on 29-10-26','2026-10-29T09:00:00+05:30')],d).ready[0];
    expect(next).toMatchObject({hint:'memory',category:'Grocery',tags:['kirana']});
  });
  it('uses a community suggestion only when you have no choice of your own, and never for money you receive',()=>{
    const hints={'shop42@okicici':{category:'Tea & snacks',group:'Everyday',tags:['tea','cigarette'],users:7}};
    const [paid]=buildInbox([sms('Rs 20.00 debited from A/c XX1234 to shop42@okicici. Ref 323456789012')],base(),hints).ready;
    expect(paid).toMatchObject({hint:'community',hintUsers:7,category:'Tea & snacks',tags:['tea','cigarette']});
    const [got]=buildInbox([sms('Rs 20.00 credited to A/c XX1234 from shop42@okicici. Ref 423456789012')],base(),hints).ready;
    expect(got.hint).toBeNull();
    const mine=accept(base(),paid,{category:'Grocery',tags:[]});
    const [again]=buildInbox([sms('Rs 25.00 debited from A/c XX1234 to shop42@okicici. Ref 523456789012','2026-10-29T09:00:00+05:30')],mine,hints).ready;
    expect(again).toMatchObject({hint:'memory',category:'Grocery'});
  });
});

describe('what may be shared',()=>{
  it('keeps short descriptive tags and drops numbers, contacts and links',()=>{
    expect(cleanTags(['  Tea ','tea','Cigarette','Paan & Gutka','9876543210','raja@oksbi','http://x.y','a','this tag is far too long to be useful','x1234y','late-night'])).toEqual(['tea','cigarette','paan & gutka','late-night']);
    expect(cleanTags(['a1','b2','c3','d4','e5','f6','g7'])).toHaveLength(6);
  });
  it('maps a suggested category onto your own categories',()=>{
    const cats=JSON.parse(readFileSync('tests/fixtures/categories.json','utf8')).categories;
    expect(hintCategory({category:'Grocery',group:'Everyday',tags:[],users:5},defaultCategories(),'expense')).toBe('Grocery');
    expect(hintCategory({category:'Tea & snacks',group:'Everyday',tags:['tea','samosa'],users:5},cats,'expense')).toBe('Online + Dine Out');
    expect(hintCategory({category:'Salary',group:'Income',tags:[],users:5},defaultCategories(),'expense')).toBeNull();
  });
});
