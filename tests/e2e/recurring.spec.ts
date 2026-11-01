import { expect, test } from '@playwright/test';
import fs from 'node:fs/promises';
import { appUrl, serveBundle } from './bundle';

// Three Netflix payments a month apart show up as a repeating payment due this month, and "Not repeating" hides it everywhere.
test('phone: a monthly payment shows as due this month and can be hidden',async({page})=>{
  const empty=await serveBundle(page);
  await page.clock.setFixedTime(new Date('2026-11-02T20:00:00+05:30'));
  const tx=(id:string,date:string)=>({id,date,description:'Netflix',item:'',kind:'expense',category:'Entertainment',group:'Everyday',amount:64900,share:64900,splitCount:1,oneTime:false,needsReview:false,
    account:'Bank account',destination:'',person:null,note:'',source:'manual',confidence:'high',lateNight:false,fee:0,paidVia:'UPI',reviewReasons:[]});
  await page.addInitScript(initial=>{
    window.PaisaNative={readSnapshot:()=>localStorage.getItem('ledger')||JSON.stringify(initial),writeSnapshot:data=>{localStorage.setItem('ledger',data);return '{"ok":true}';},exportFile:()=>{},importFile:()=>{},backupStatus:()=>'{"enabled":false}',chooseBackupFolder:()=>{}};
  },{...empty,transactions:[tx('n3','2026-10-05'),tx('n2','2026-09-05'),tx('n1','2026-08-05')]});
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(appUrl);
  await expect(page.getByRole('heading',{name:'Due this month'})).toBeVisible();
  await expect(page.getByRole('button',{name:/Netflix.*Monthly · Due 5 Nov.*₹649/})).toBeVisible();
  await page.screenshot({path:'test-results/phone-due-this-month.png'});
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'More'}).click();
  await page.getByRole('button',{name:/Repeating payments.*1 found · about ₹649 a month/}).click();
  await expect(page.getByTestId('recurring-month')).toHaveText('₹649 a month');
  await page.screenshot({path:'test-results/phone-recurring.png'});
  await page.getByRole('button',{name:/Netflix/}).click();
  const sheet=page.getByRole('dialog',{name:'Netflix'});
  await expect(sheet.getByRole('button',{name:/5 Oct/})).toBeVisible();
  await sheet.getByRole('button',{name:'Not repeating'}).click();
  await expect(page.getByText('No repeating payments yet')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading',{name:'Due this month'})).toHaveCount(0);
  expect(JSON.parse(await page.evaluate(()=>localStorage.getItem('ledger')||'{}')).personal.notRecurring).toEqual(['series:monthly:n1']);
  expect(errors).toEqual([]);
});

test('desktop: the overview lists what is due this month',async({page})=>{
  const empty=JSON.parse(await fs.readFile('android/app/src/main/assets/empty-snapshot.json','utf8'));
  await page.clock.setFixedTime(new Date('2026-11-02T20:00:00+05:30'));
  await page.route('**/api/auth/get-session',r=>r.fulfill({json:{session:{id:'s'},user:{id:'u1',name:'Asha Rao',email:'asha@example.com',image:null}}}));
  await page.route('**/api/sync',r=>r.fulfill({json:{cursor:0,more:false,changes:[],rejected:[]}}));
  await page.route('**/api/community**',r=>r.fulfill({json:{share:false,results:{}}}));
  const netflix=(id:string,date:string)=>({id,date,description:'Netflix',item:'',kind:'expense',category:'Entertainment',group:'Everyday',amount:64900,share:64900,splitCount:1,oneTime:false,needsReview:false,
    account:'Bank account',destination:'',person:null,note:'',source:'manual',confidence:'high',lateNight:false,fee:0,paidVia:'UPI',reviewReasons:[]});
  await page.addInitScript(data=>localStorage.setItem('paipai-data',data),JSON.stringify({...empty,transactions:[netflix('n3','2026-10-05'),netflix('n2','2026-09-05'),netflix('n1','2026-08-05')]}));
  await page.goto('/app');
  await expect(page.getByRole('heading',{name:'Due this month'})).toBeVisible();
  await page.screenshot({path:'test-results/desktop-due-this-month.png',fullPage:true});
  await page.getByRole('button',{name:'Repeating',exact:true}).click();
  await expect(page.getByTestId('recurring-month')).toHaveText('₹649 a month');
});
