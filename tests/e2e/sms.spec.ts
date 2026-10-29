import { expect, test } from '@playwright/test';
import { appUrl, serveBundle } from './bundle';

// Generic-token messages, not a bank's real format. Permission dialogs, the inbox query and the
// receiver still need the physical phone.
const at=(hour:number)=>Date.parse(`2026-10-28T${String(hour).padStart(2,'0')}:00:00+05:30`);
const messages=[
  {id:'00000000000000a1',address:'AB-BANKXX',body:'Rs.450.00 debited from A/c XX1234 to VPA swiggy@okbank. UPI Ref 123456789012',date:at(9)},
  {id:'00000000000000a2',address:'AB-BANKXX',body:'Rs 1,500 credited to A/c XX1234 by RAVI SINGH',date:at(10)},
  {id:'00000000000000a3',address:'AB-BANKXX',body:'INR 120.00 debited from A/c XX1234 at ZOMATO',date:at(11)},
  {id:'00000000000000a4',address:'AB-BANKXX',body:'Your OTP for Rs 999 is 123456',date:at(12)},
];

test('SMS build: review-first capture that learns the account and never re-suggests',async({page})=>{
  const empty=await serveBundle(page);
  await page.addInitScript(({empty,messages})=>{
    window.PaisaNative={readSnapshot:()=>localStorage.getItem('ledger')||JSON.stringify(empty),writeSnapshot:data=>{localStorage.setItem('ledger',data);return '{"ok":true}';},exportFile:()=>{},importFile:()=>{},
      backupStatus:()=>'{"enabled":true,"lastSuccess":"2026-10-28T10:00:00Z"}',chooseBackupFolder:()=>{},launchTarget:()=>'',openAppSettings:()=>{},
      smsStatus:()=>JSON.stringify({available:true,granted:localStorage.getItem('sms')==='on',asked:false,notifications:true,version:'0.5.0-sms'}),
      requestSms:()=>{localStorage.setItem('sms','on');setTimeout(()=>window.paipaiSmsPermission?.());},
      scanSms:()=>{setTimeout(()=>window.paipaiSms?.(JSON.stringify(messages)));}};
  },{empty,messages});
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(appUrl);
  await page.getByRole('button',{name:/Capture payments from SMS/}).click();
  await page.getByRole('button',{name:'Allow SMS access'}).click();
  const swiggy=page.locator('.sms-card').filter({hasText:'Swiggy'});
  await expect(swiggy.getByLabel('Category for Swiggy')).toHaveValue('Restaurants & delivery');
  await swiggy.getByLabel('Account for Swiggy').selectOption('Bank account');
  await swiggy.getByRole('button',{name:'Add',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('Added from SMS');
  await page.locator('.sms-card').filter({hasText:'Ravi Singh'}).getByRole('button',{name:'Ignore'}).click();
  await page.getByText('1 bank message skipped').click();
  await expect(page.getByText('Text hidden.')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({path:'test-results/paipai-sms.png',fullPage:true});
  await page.reload();
  await page.getByRole('button',{name:/1 payment from SMS/}).click();
  // Only Zomato is left, and it is ready because XX1234 was learned as Bank account.
  await expect(page.locator('.sms-card')).toHaveCount(1);
  await page.getByRole('button',{name:'Add 1 ready'}).click();
  await expect(page.locator('.sms-card')).toHaveCount(0);
  const ledger=await page.evaluate(()=>JSON.parse(localStorage.getItem('ledger')!));
  expect(ledger.transactions.map((t:{description:string;source:string;account:string;amount:number})=>`${t.description}|${t.source}|${t.account}|${t.amount}`).sort()).toEqual(['Swiggy|sms|Bank account|45000','Zomato|sms|Bank account|12000']);
  expect(ledger.capture.accounts).toEqual({XX1234:'Bank account'});
  expect(ledger.capture.seen.sort()).toEqual(['00000000000000a1','00000000000000a2','00000000000000a3']);
  expect(errors).toEqual([]);
});

test('standard build: a bank SMS shared from Messages becomes a draft, and the same SMS is never added twice',async({page})=>{
  const empty=await serveBundle(page);
  await page.addInitScript(({empty,text})=>{
    window.PaisaNative={readSnapshot:()=>localStorage.getItem('ledger')||JSON.stringify(empty),writeSnapshot:data=>{localStorage.setItem('ledger',data);return '{"ok":true}';},exportFile:()=>{},importFile:()=>{},
      backupStatus:()=>'{"enabled":true,"lastSuccess":"2026-10-28T10:00:00Z"}',chooseBackupFolder:()=>{},
      smsStatus:()=>JSON.stringify({available:false,granted:false,asked:false,notifications:false,version:'0.5.0'}),launchTarget:()=>'share',sharedText:()=>text};
  },{empty,text:'Rs.450.00 debited from A/c XX1234 to VPA swiggy@okbank. UPI Ref 123456789012'});
  const sheet=page.getByRole('dialog');
  await page.goto(appUrl);
  await expect(sheet.getByRole('heading',{name:'Add from SMS'})).toBeVisible();
  await expect(sheet.getByLabel('Amount')).toHaveValue('450');
  await expect(sheet.getByRole('radio',{name:'Restaurants & delivery'})).toHaveAttribute('aria-checked','true');
  await page.screenshot({path:'test-results/paipai-share.png'});
  await sheet.getByRole('button',{name:'Save transaction'}).click();
  await expect(sheet).not.toBeVisible();
  const ledger=await page.evaluate(()=>JSON.parse(localStorage.getItem('ledger')!));
  expect(ledger.transactions[0]).toMatchObject({description:'Swiggy',amount:45000,source:'sms',category:'Restaurants & delivery'});
  await page.reload();
  await expect(sheet.getByRole('alert')).toContainText('already in PaiPai');
  await expect(sheet.getByRole('button',{name:'Save transaction'})).toBeDisabled();
});

test('SMS build: tag a UPI ID once and the next payment to it comes back named, categorised and tagged',async({page})=>{
  const empty=await serveBundle(page);
  const first={id:'00000000000000b1',address:'AB-BANKXX',body:'Rs 20.00 debited from A/c XX1234 to rajak99@oksbi. UPI Ref 223456789012',date:at(9)};
  const second={id:'00000000000000b2',address:'AB-BANKXX',body:'Rs 30.00 debited from A/c XX1234 to rajak99@oksbi. UPI Ref 323456789012',date:at(18)};
  await page.addInitScript(({empty,first})=>{
    if(!localStorage.getItem('msgs'))localStorage.setItem('msgs',JSON.stringify([first]));
    window.PaisaNative={readSnapshot:()=>localStorage.getItem('ledger')||JSON.stringify(empty),writeSnapshot:data=>{localStorage.setItem('ledger',data);return '{"ok":true}';},exportFile:()=>{},importFile:()=>{},
      backupStatus:()=>'{"enabled":true,"lastSuccess":"2026-10-28T10:00:00Z"}',chooseBackupFolder:()=>{},launchTarget:()=>'',openAppSettings:()=>{},
      smsStatus:()=>JSON.stringify({available:true,granted:true,asked:true,notifications:true,version:'0.6.0-sms'}),requestSms:()=>{},
      scanSms:()=>{setTimeout(()=>window.paipaiSms?.(localStorage.getItem('msgs')||'[]'));}};
  },{empty,first});
  await page.goto(appUrl);
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'More'}).click();
  await page.getByRole('button',{name:/Review & SMS capture/}).click();
  // First payment: name the stall, say what it was, tag it and pick the account.
  const sheet=page.getByRole('dialog'),card=page.locator('.sms-card').filter({hasText:'rajak99@oksbi'});
  await card.getByRole('button',{name:'Edit'}).click();
  await sheet.getByLabel('Description').fill('Raja tea stall');await sheet.getByLabel('What for').fill('Chai');
  await sheet.getByRole('radio',{name:'Tea & snacks'}).click();
  await sheet.getByRole('group',{name:'Account'}).getByRole('button',{name:'Bank account'}).click();
  await sheet.getByRole('button',{name:'More options'}).click();await sheet.getByLabel('Tags (comma separated)').fill('tea, cigarette');
  await sheet.getByRole('button',{name:'Save transaction'}).click();await expect(sheet).not.toBeVisible();
  // The next SMS to the same UPI ID arrives.
  await page.evaluate(m=>{const list=JSON.parse(localStorage.getItem('msgs')!);list.push(m);localStorage.setItem('msgs',JSON.stringify(list));window.paipaiResume?.();},second);
  const next=page.locator('.sms-card').filter({hasText:'Raja tea stall'});
  await expect(next).toContainText('Remembered from your last payment · #tea #cigarette');
  await expect(next.getByLabel('Category for Raja tea stall')).toHaveValue('Tea & snacks');
  await expect(next.getByLabel('Account for Raja tea stall')).toHaveValue('Bank account');
  await page.screenshot({path:'test-results/paipai-remembered-payee.png'});
  await next.getByRole('button',{name:'Add',exact:true}).click();
  await expect(page.locator('.sms-card')).toHaveCount(0);
  const ledger=await page.evaluate(()=>JSON.parse(localStorage.getItem('ledger')!));
  expect(ledger.transactions.map((t:{amount:number;description:string;category:string;item:string;tags:string[];payeeId:string})=>[t.amount,t.description,t.category,t.item,t.tags.join(','),t.payeeId]).sort((a:(string|number)[],b:(string|number)[])=>Number(a[0])-Number(b[0])))
    .toEqual([[2000,'Raja tea stall','Tea & snacks','Chai','tea,cigarette','rajak99@oksbi'],[3000,'Raja tea stall','Tea & snacks','Chai','tea,cigarette','rajak99@oksbi']]);
});
