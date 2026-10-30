import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseCas } from '../src/imports/cas';
import { pageItems } from '../src/imports/pdf-items';

// Your own CAS, checked against its own totals: `npm run test:cas:real`. PDFs in data/samples/ are git-ignored and stay on
// this computer; the test prints counts and whether the totals agree, never names or amounts.
const files=fs.existsSync('data/samples')?fs.readdirSync('data/samples').filter(f=>/^cas.*\.pdf$/i.test(f)):[];
describe.skipIf(!process.env.REAL_CAS||!files.length)('real CAS samples',()=>{
  for(const file of files)it(`${file} adds up to the statement's own totals`,async()=>{
    const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs');
    const doc=await getDocument({data:new Uint8Array(fs.readFileSync(`data/samples/${file}`)),password:process.env.CAS_PASSWORD,useSystemFonts:true,verbosity:0}).promise;
    const s=parseCas(await pageItems(doc));
    const kinds=s.holdings.reduce<Record<string,number>>((n,h)=>({...n,[h.isin.slice(0,3)]:(n[h.isin.slice(0,3)]||0)+1}),{});
    console.log(`${file}: ${s.depository} as of ${s.asOf} · ${s.holdings.length} holdings ${JSON.stringify(kinds)} · ${s.accounts.length} accounts (${s.accounts.filter(a=>!a.read).length} empty) · ${s.holdings.filter(h=>!h.name).length} without a name · totals ${s.total.stated===s.total.read?'agree':'DIFFER'} · accounts ${s.accounts.every(a=>a.stated===null||a.stated===a.read)?'all agree':'some differ'} · ${s.warnings.length} warnings`);
    expect(s.warnings).toEqual([]);
    expect(s.total.read).toBe(s.total.stated);
    expect(s.holdings.every(h=>h.name&&h.quantity>0)).toBe(true);
  },30000);
});
