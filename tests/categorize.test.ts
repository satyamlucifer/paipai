import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { confidentTop, rankCategories, recentCombos } from '../src/lib/categorize';
import { applyLocalChange, type Snapshot } from '../src/lib/mobile-store';
import type { Transaction } from '../src/lib/ledger';

const categories=JSON.parse(readFileSync('tests/fixtures/categories.json','utf8')).categories;
const today='2026-10-29';
let n=0;
const tx=(description:string,category:string,p:Partial<Transaction>={}):Transaction=>({id:`t${++n}`,date:'2026-10-20',description,kind:'expense',category,group:'Everyday',amount:1500,share:1500,splitCount:1,oneTime:false,needsReview:false,
  account:'ICICI Savings',destination:'',person:null,note:'',source:'manual',confidence:'Confirmed',lateNight:false,fee:0,paidVia:'',reviewReasons:[],...p});
const rank=(text:string,history:Transaction[]=[],kind='expense')=>rankCategories(text,kind,categories,history,today);
const top=(text:string,history:Transaction[]=[],kind='expense')=>confidentTop(rank(text,history,kind));

describe('aliases order your categories',()=>{
  it.each([['momos','Online + Dine Out'],['cutting chai','Online + Dine Out'],['swiggy','Online + Dine Out'],['poha','Breakfast'],['thali','Lunch'],['petrol pump','Petrol'],
    ['whey isolate','Protein / Whey'],['amul shake','Protein / Amul shakes'],['rolled oats','Protein / Oats'],['nets','Nets'],['jio recharge','Mobile Recharge'],
    ['chatgpt plus','Technology / AI'],['apollo pharmacy','Health & Medicine'],['mattress','Home & Furniture'],['rakhi','Gifts & Festivals'],['bike service','Scooty Maintenance'],['indigo flight','Travel / Flights home']])(
    '%s → %s',(text,expected)=>expect(top(text)).toBe(expected));
  it('ranks while you type, but never auto-picks between equally good categories',()=>{
    expect(rank('barb').slice(0,2).map(r=>r.name).sort()).toEqual(['Personal / Grooming','Saloon']);
    expect(top('barber')).toBeUndefined();
    expect(rank('shuttle').slice(0,2).map(r=>r.name).sort()).toEqual(['Badminton','Fitness / Badminton']);
    expect(top('the shop')).toBeUndefined();
  });
  it('keeps the categories for the type of entry',()=>{
    expect(top('salary',[],'income')).toBe('Salary');
    expect(rank('salary').some(r=>r.name==='Salary')).toBe(false);
  });
});
describe('your choices outweigh the list',()=>{
  it('learns from the words in past entries and follows your newest habit',()=>{
    const history=[tx('Raju stall','Breakfast',{item:'chai'})];
    expect(top('Raju stall',history)).toBe('Breakfast');
    history.push(tx('Raju stall','Online + Dine Out'),tx('Raju stall','Online + Dine Out'));
    expect(top('Raju stall',history)).toBe('Online + Dine Out');
    expect(top('chai',[tx('Office pantry','Miscellaneous',{item:'chai'}),tx('Office pantry','Miscellaneous',{item:'chai'})])).toBe('Miscellaneous');
  });
  it('offers your repeat purchases first, with the latest amount and account',()=>{
    const r=recentCombos([tx('Tea shop','Online + Dine Out',{item:'tea',date:'2026-10-27'}),tx('Tea shop','Online + Dine Out',{item:'tea',date:'2026-10-28',amount:2000,account:'UPI Lite'}),
      tx('Barber','Saloon',{item:'haircut',date:'2026-10-28',amount:15000}),tx('Old','Grocery',{date:'2026-07-01'}),tx('Gone','Grocery',{deleted:true})],today);
    expect(r.map(x=>[x.description,x.item,x.amount,x.account])).toEqual([['Tea shop','tea',2000,'UPI Lite'],['Barber','haircut',15000,'ICICI Savings']]);
  });
  it('stores what the purchase was for',()=>{
    const data:Snapshot={version:2,transactions:[],categories,candidates:[],analysis:{months:{}}};
    const saved=applyLocalChange(data,{action:'save',id:'a',date:today,description:'Tea shop',item:'Tea',amount:'15',kind:'expense',category:'Online + Dine Out',account:'UPI Lite',splitCount:1,oneTime:false});
    expect(saved.transactions[0]).toMatchObject({description:'Tea shop',item:'Tea'});
  });
});
