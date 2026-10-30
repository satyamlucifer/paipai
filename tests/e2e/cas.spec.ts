import { expect, test, type Page } from '@playwright/test';
import { statement } from '../fixtures/cas-sample';
import { appUrl, serveBundle } from './bundle';
import { textPdf } from './pdf';

// A made-up CDSL statement, as a real PDF: read on the device, checked against its totals, imported, and valued, with the
// fund in demat matched to AMFI by ISIN and priced at the day's NAV.
const pdf={name:'cas.pdf',mimeType:'application/pdf',buffer:textPdf(statement)};
const gamma={code:'999001',name:'Gamma Flexi Cap Fund · Direct Plan · Growth',nav:850000,date:'2026-10-28'};
async function funds(page:Page){
  // The ISIN lookup answers after a moment, so the progress card can be seen.
  await page.route('**/api/funds?**',async r=>{
    const u=new URL(r.request().url()),isins=u.searchParams.get('isins');
    if(isins)await new Promise(done=>setTimeout(done,700));
    return r.fulfill({json:{funds:isins?.includes('INF000C01AB1')?[{...gamma,isin:'INF000C01AB1'}]:u.searchParams.get('codes')?[gamma]:[]}});
  });
}
async function importAndCheck(page:Page){
  await expect(page.getByRole('button',{name:'Import your CAS'}).or(page.getByText('Import your CAS',{exact:true}))).toBeVisible();
  await page.getByLabel('CAS PDF').setInputFiles(pdf);
  await expect(page.getByRole('status').filter({hasText:'Matching 2 funds with AMFI…'})).toBeVisible();
  const sheet=page.getByRole('dialog',{name:'Import your CAS'});
  await expect(sheet.getByText('Adds up to the statement’s total of ₹33,997.55.')).toBeVisible();
  await expect(sheet.getByText(/4 shares and bonds, 2 funds and ETFs, and 1 account with nothing left/)).toBeVisible();
  await page.screenshot({path:`test-results/${test.info().title.split(':')[0]}-cas-review.png`});
  await sheet.getByRole('button',{name:'Import'}).click();
  await expect(sheet).not.toBeVisible();
  // 150.250 Gamma units × ₹85 instead of the statement's ₹12,038.54: 33,997.55 − 12,038.54 + 12,771.25.
  await expect(page.getByTestId('net-worth')).toHaveText('₹34,730.26');
  await expect(page.getByText('ALPHA INDUSTRIES LIMITED',{exact:true})).toBeVisible();
  await page.screenshot({path:`test-results/${test.info().title.split(':')[0]}-cas-portfolio.png`,fullPage:true});
}

test('desktop: import a CDSL statement into Portfolio',async({page})=>{
  await page.route('**/api/auth/get-session',r=>r.fulfill({json:{session:{id:'s'},user:{id:'u1',name:'Asha Rao',email:'asha@example.com',image:null}}}));
  await page.route('**/api/sync',r=>r.fulfill({json:{cursor:0,more:false,changes:[],rejected:[]}}));
  await page.route('**/api/community**',r=>r.fulfill({json:{share:false,results:{}}}));
  await funds(page);
  await page.goto('/app#portfolio');
  await importAndCheck(page);
  await page.reload();
  await expect(page.getByTestId('net-worth')).toHaveText('₹34,730.26');
});

test('phone: import a CDSL statement into Portfolio',async({page})=>{
  const empty=await serveBundle(page);
  await page.addInitScript(initial=>{
    window.PaisaNative={readSnapshot:()=>localStorage.getItem('ledger')||JSON.stringify(initial),writeSnapshot:data=>{localStorage.setItem('ledger',data);return '{"ok":true}';},exportFile:()=>{},importFile:()=>{},backupStatus:()=>'{"enabled":false}',chooseBackupFolder:()=>{},apiOrigin:()=>'https://paipai-web.vercel.app'};
  },empty);
  await funds(page);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(appUrl);
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'More'}).click();
  await page.getByRole('button',{name:/^Portfolio/}).click();
  await importAndCheck(page);
  expect(errors).toEqual([]);
});
