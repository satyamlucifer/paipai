import { describe, expect, it } from 'vitest';
import { parseCas, shortName } from '../src/imports/cas';

import { acme, delta, deltaMore, page, statement, summary } from './fixtures/cas-sample';


describe('CDSL consolidated account statement',()=>{
  it('reads every demat holding and mutual fund folio, with names joined across lines',()=>{
    const s=parseCas(statement);
    expect(s.depository).toBe('CDSL');
    expect(s.asOf).toBe('2026-09-30');
    expect(s.holdings.map(h=>[h.account,h.isin,h.name,h.quantity,h.price,h.value,h.invested??null])).toEqual([
      ['ACME BROKING LIMITED ••5678','INE000A01011','ALPHA INDUSTRIES LIMITED - EQUITY SHARES',10000,12345000,1234500,null],
      ['ACME BROKING LIMITED ••5678','INE000B01019','BETA BANK LIMITED#NEW EQUITY SHARES WITH FACE VALUE RS. 2/-',25000,999500,249875,null],
      ['ACME BROKING LIMITED ••5678','INF000C01AB1','GAMMA MUTUAL FUND - GAMMA FLEXI CAP FUND DIRECT PLAN GROWTH',150250,801234,1203854,null],
      ['DELTA CAPITAL LIMITED ••2222','INE000D01015','DELTA POWER LIMITED - EQUITY SHARES',3000,4500000,135000,null],
      ['DELTA CAPITAL LIMITED ••2222','INE000E01012','EPSILON FOODS LTD # EQUITY SHARES',12000,105000,12600,null],
      ['Folio ••5678','INF000Z01AA2','ZETA ELSS Tax Saver Fund - Direct Plan - Growth',45678,1234567,563926,500000],
    ]);
  });
  it('lists every account, including one with nothing left, and checks each against the statement’s totals',()=>{
    const s=parseCas(statement);
    // Folios are one group: the statement covers every folio under the PAN, so a redeemed fund drops out on the next import.
    expect(s.holdings.map(h=>h.key)).toEqual([...Array(3).fill('ACME BROKING LIMITED ••5678'),'DELTA CAPITAL LIMITED ••2222','DELTA CAPITAL LIMITED ••2222','Mutual fund folios']);
    expect(s.accounts).toEqual([
      {key:'ACME BROKING LIMITED ••5678',stated:2688229,read:2688229},
      {key:'OMEGA SECURITIES PRIVATE LIMITED ••4321',stated:null,read:0},
      {key:'DELTA CAPITAL LIMITED ••2222',stated:147600,read:147600},
      {key:'Mutual fund folios',stated:563926,read:563926},
    ]);
    expect(s.total).toEqual({stated:3399755,read:3399755});
    expect(s.warnings).toEqual([]);
  });
  it('warns when what was read does not add up to the statement',()=>{
    const s=parseCas([summary,acme.filter(i=>i.y!==424),delta,deltaMore]);
    expect(s.holdings).toHaveLength(5);
    expect(s.warnings).toEqual(['ACME BROKING LIMITED ••5678: the statement says ₹26,882.29, PaiPai read ₹24,383.54.','The statement’s total is ₹33,997.55, PaiPai read ₹31,498.80.']);
  });
  it('says plainly when the file is another kind of statement',()=>{
    expect(()=>parseCas([page([800,[200,'National Securities Depository Limited']],[700,[80,'CONSOLIDATED ACCOUNT STATEMENT']])])).toThrow(/NSDL/);
    expect(()=>parseCas([page([800,[200,'Some bank statement']])])).toThrow(/CDSL/);
  });
  it('shortens share names to the company',()=>{
    expect(['ALPHA INDUSTRIES LIMITED - EQUITY SHARES','BETA BANK LIMITED#NEW EQUITY SHARES WITH FACE VALUE RS. 2/-','EPSILON FOODS LTD # EQUITY SHARES','OMEGA LTD'].map(shortName))
      .toEqual(['ALPHA INDUSTRIES LIMITED','BETA BANK LIMITED','EPSILON FOODS LTD','OMEGA LTD']);
  });
});
