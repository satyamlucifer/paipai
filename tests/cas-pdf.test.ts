import { describe, expect, it } from 'vitest';
import { parseCas } from '../src/imports/cas';
import { pageItems } from '../src/imports/pdf-items';
import { textPdf } from './e2e/pdf';
import { statement } from './fixtures/cas-sample';

// The made-up statement written to a real PDF and read back with pdf.js gives the same result as the text pieces themselves.
describe('CAS through a real PDF',()=>{
  it('reads the same holdings and totals after pdf.js',async()=>{
    const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs');
    const doc=await getDocument({data:new Uint8Array(textPdf(statement)),verbosity:0}).promise;
    const s=parseCas(await pageItems(doc));
    expect(s.holdings).toEqual(parseCas(statement).holdings);
    expect(s.total).toEqual({stated:3399755,read:3399755});
  });
});
