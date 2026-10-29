import { describe, expect, it } from 'vitest';
import { parseStatement, readCsv, referencesIn, statementMatches, suggestedDecision } from '../src/imports/statement';
import { applyLocalChange, emptySnapshot, validateSnapshot } from '../src/lib/mobile-store';
import { postingsFor } from '../src/lib/ledger';
import { mergeDoc, validateRecord } from '../src/lib/sync';
const columns={date:0,description:1,debit:2,credit:3,reference:4};
const header='Date,Description,Debit,Credit,Reference\n';
const csv=header+'2026-10-28,Groceries,450,,REF123';
const parse=(s=csv)=>parseStatement(s,columns,'Bank account','ISO');
const item=(row=parse()[0],extra={})=>({row,decision:'add',entry:{kind:'expense',category:'Grocery',oneTime:false,splitWith:['Asha']},...extra});
const save=(items:unknown[])=>({action:'statement-import',items});

describe('statement parser',()=>{
  it('reads quoted commas, newlines, quotes, BOM and exact paise',()=>{
    expect(readCsv('\uFEFFA,B\r\n"one, two","a ""quote""\nand newline"\r\n')).toEqual([['A','B'],['one, two','a "quote"\nand newline']]);
    expect(parse(header+'2026-10-28,"Grocery, weekly","1,234.56",,REF')[0].amount).toBe(123456);
  });
  it('requires unambiguous dates and amounts and rejects the whole malformed file',()=>{
    for(const line of ['2026-02-30,Shop,5,,','2026-10-28,Shop,5,5,','2026-10-28,Shop,0,0,','2026-10-28,Shop,-5,,','2026-10-28,Shop,1.001,,'])expect(()=>parse(header+line)).toThrow(/Row 2/);
    expect(()=>parseStatement(csv,{...columns,credit:2},'Bank account','ISO')).toThrow(/different columns/);
    expect(()=>readCsv('A,B\n"broken,B')).toThrow(/unclosed/);
    expect(()=>readCsv('A,B\nx,y,z')).toThrow(/columns/);
    expect(()=>readCsv('A,B\n'+Array(501).fill('x,y').join('\n'))).toThrow(/500/);
    expect(parseStatement(header+'04/05/2026,Shop,5,,',columns,'Bank account','DMY')[0].date).toBe('2026-05-04');
    expect(parseStatement(header+'04/05/2026,Shop,5,,',columns,'Bank account','MDY')[0].date).toBe('2026-04-05');
  });
});
describe('statement decisions',()=>{
  it('is atomic, idempotent after restore, and keeps legitimate identical rows',()=>{
    const rows=parse(csv+'\n2026-10-28,Groceries,450,,REF123');
    const initial=emptySnapshot(),saved=applyLocalChange(initial,save(rows.map(row=>item(row))),10);
    expect(saved.transactions).toHaveLength(2);expect(saved.transactions[0].share).toBe(22500);
    expect(saved.transactions.every(t=>postingsFor(t).reduce((n,p)=>n+p.amount,0)===0)).toBe(true);
    const restored=validateSnapshot(JSON.parse(JSON.stringify(saved)));
    expect(applyLocalChange(restored,save(rows.map(row=>item(row))),20).transactions).toHaveLength(2);
    const bad=item(rows[1],{entry:{kind:'expense',category:'Missing',oneTime:false}});
    expect(()=>applyLocalChange(initial,save([item(rows[0]),bad]))).toThrow();expect(initial.transactions).toHaveLength(0);
  });
  it('remembers skip decisions and merges them across devices',()=>{
    const row=parse()[0],data=applyLocalChange(emptySnapshot(),save([item(row,{decision:'skip'})]));
    expect(data.transactions).toHaveLength(0);
    expect(applyLocalChange(data,save([item(row)])).transactions).toHaveLength(0);
    expect(mergeDoc('imports',{seen:[row.key]},{seen:['0000000000000000']},true)).toEqual({seen:['0000000000000000',row.key]});
    expect(validateRecord({kind:'doc',id:'imports',data:data.imports,updatedAt:1,deleted:false}).data).toEqual(data.imports);
  });
  it('links overlapping files without changing existing edits or splits',()=>{
    let data=applyLocalChange(emptySnapshot(),save([item()]));
    const existing=data.transactions[0];existing.description='My edited weekly shop';
    const row=parse(header+'2026-10-28,Bank narration,450,,REF123')[0];
    expect(statementMatches(row,data).map(t=>t.id)).toEqual([existing.id]);
    data=applyLocalChange(data,save([item(row,{decision:'link',matchId:existing.id})]),30);
    expect(data.transactions).toHaveLength(1);expect(data.transactions[0]).toMatchObject({description:'My edited weekly shop',share:22500,splitWith:['Asha'],bankReference:'REF123'});
    expect(statementMatches({...row,account:'Other bank'},data)).toHaveLength(0);
    expect(statementMatches({...row,direction:'credit'},data)).toHaveLength(0);
    expect(()=>applyLocalChange(emptySnapshot(),save([item(row,{decision:'link',matchId:existing.id})]))).toThrow(/changed/);
  });
  it('keeps refunds and incoming transfers balanced and links opposite transfer legs',()=>{
    const credit=parse(header+'2026-10-28,Refund,,450,REF2')[0];
    const refund=applyLocalChange(emptySnapshot(),save([item(credit,{entry:{kind:'refund',category:'Grocery',oneTime:false}})])).transactions[0];
    expect(postingsFor(refund).find(p=>p.account.startsWith('expense:'))?.amount).toBe(-45000);
    const transfer=applyLocalChange(emptySnapshot(),save([item(credit,{entry:{kind:'transfer',destination:'Other bank',category:null,oneTime:false}})]));
    expect(transfer.transactions[0]).toMatchObject({kind:'transfer',account:'Other bank',destination:'Bank account'});
    expect(postingsFor(transfer.transactions[0]).reduce((n,p)=>n+p.amount,0)).toBe(0);
    expect(statementMatches({...credit,account:'Other bank',direction:'debit'},transfer)).toHaveLength(1);
    expect(()=>applyLocalChange(emptySnapshot(),save([item(credit)]))).toThrow(/type/);
  });
});

describe('statement references',()=>{
  it('reads bank reference numbers from descriptions and pre-selects Link only for an exact reference',()=>{
    expect(referencesIn('Payment 412345678901 to Raja, slip 98765, card 4000123412341234567890')).toEqual(['412345678901']);
    const data=applyLocalChange(emptySnapshot(),{action:'save',id:'m1',date:'2026-10-28',description:'Groceries',amount:'450',kind:'expense',category:'Grocery',account:'Bank account',oneTime:false,bankReference:'412345678901'});
    const decide=(line:string)=>{const [row]=parse(header+line);return suggestedDecision(row,statementMatches(row,data));};
    expect(decide('2026-10-28,Groceries,450,,412345678901')).toEqual({decision:'link',matchId:'m1'});
    expect(decide('2026-10-28,Paid 412345678901 for groceries,450,,')).toEqual({decision:'link',matchId:'m1'});
    expect(decide('2026-10-29,Groceries,450,,')).toEqual({decision:'skip',matchId:'m1'});
    expect(decide('2026-10-28,Groceries,450,,512345678901')).toEqual({decision:'add',matchId:''}); // a different reference is a different payment
    expect(decide('2026-10-28,Rent,9000,,')).toEqual({decision:'add',matchId:''});
  });
});
