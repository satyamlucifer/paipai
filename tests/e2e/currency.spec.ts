import { expect, test, type Page } from '@playwright/test';
import { appUrl, serveBundle } from './bundle';
const rates:Record<string,string>={'USD:INR':'100','INR:USD':'0.01','JPY:INR':'0.5','INR:JPY':'2','BHD:INR':'200','INR:BHD':'0.005','JPY:BHD':'0.0025'};
async function fx(page:Page){
  await page.route('**/api/fx?**',route=>{
    const u=new URL(route.request().url()),from=u.searchParams.get('from')!,to=u.searchParams.get('to')!,date=u.searchParams.get('date')!;
    return route.fulfill({headers:{'access-control-allow-origin':'https://appassets.androidplatform.net'},json:{from,to,requestedDate:date,rateDate:date,rate:rates[`${from}:${to}`]||'1',source:'frankfurter'}});
  });
}
async function phone(page:Page){
  const initial=await serveBundle(page);await fx(page);
  await page.addInitScript(data=>{window.PaisaNative={readSnapshot:()=>localStorage.getItem('ledger')||JSON.stringify(data),writeSnapshot:text=>{localStorage.setItem('ledger',text);return '{"ok":true}';},exportFile:()=>{},importFile:()=>{},readAuth:()=>'',backupStatus:()=>'{"enabled":true}',launchTarget:()=>'',smsStatus:()=>'{"available":false}'};},initial);
  await page.goto(appUrl);
}
test('phone: original amount, edit, historical rate and reporting-currency switch survive reload',async({page})=>{
  await phone(page);await page.getByRole('button',{name:'Add expense',exact:true}).click();
  const sheet=page.getByRole('dialog');
  await sheet.getByLabel('Transaction currency').selectOption('USD');
  await sheet.getByLabel('Amount',{exact:true}).fill('12.34');await sheet.getByLabel('Description').fill('Foreign grocery');
  if(!await sheet.getByRole('radio',{name:'Grocery',exact:true}).isVisible())await sheet.getByRole('button',{name:/All \d+ categories/}).click();
  await sheet.getByRole('radio',{name:'Grocery',exact:true}).click();
  await expect(sheet.locator('.fx-preview')).toContainText('₹1,234');await page.screenshot({path:'test-results/phone-foreign-entry.png',fullPage:true});await sheet.getByRole('button',{name:'Save transaction'}).click();
  const row=page.getByRole('button',{name:/Foreign grocery/}).first();await expect(row).toContainText('$12.34');await expect(row).toContainText('₹1,234');
  await row.click();await expect(sheet.getByLabel('Amount',{exact:true})).toHaveValue('12.34');await sheet.getByLabel('Amount',{exact:true}).fill('13');await sheet.getByRole('button',{name:'Save changes'}).click();
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'More',exact:true}).click();
  await page.getByRole('button',{name:/Currency & setup/}).click();await page.getByLabel('Reporting currency').selectOption('USD');await page.getByRole('button',{name:'Preview currency change'}).click();
  await expect(page.locator('.currency-confirm')).toContainText('$13');await page.getByRole('button',{name:'Use USD',exact:true}).click();
  await page.reload();await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'Home',exact:true}).click();
  await expect(page.getByTestId('personal-spending')).toHaveText('$13');
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('ledger')!));expect(saved.transactions[0].amount).toBe(130000);expect(saved.transactions[0].fx.minor).toBe(1300);expect(saved.preferences.baseCurrency).toBe('USD');
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'Activity',exact:true}).click();await page.getByRole('button',{name:'Search transactions',exact:true}).click();await page.getByLabel('Search',{exact:true}).fill('13.00 USD');await expect(page.getByRole('button',{name:/Foreign grocery/})).toBeVisible();
  await page.screenshot({path:'test-results/phone-currency-activity.png',fullPage:true});
});
test('phone: a manual rate saves offline and BHD retains all three decimals',async({page})=>{
  await phone(page);await page.route('**/api/fx?**',r=>r.abort());await page.getByRole('button',{name:'Add expense',exact:true}).click();const sheet=page.getByRole('dialog');
  await sheet.getByLabel('Transaction currency').selectOption('BHD');await sheet.getByLabel('Amount',{exact:true}).fill('0.001');await sheet.getByLabel('Description').fill('One fils');
  if(!await sheet.getByRole('radio',{name:'Grocery',exact:true}).isVisible())await sheet.getByRole('button',{name:/All \d+ categories/}).click();await sheet.getByRole('radio',{name:'Grocery',exact:true}).click();
  await sheet.getByRole('button',{name:'Use my actual exchange rate'}).click();await sheet.getByLabel('Actual exchange rate').fill('200');
  await expect(sheet.locator('.fx-preview')).toContainText('₹0.20');await sheet.getByRole('button',{name:'Save transaction'}).click();
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('ledger')!));expect(saved.transactions[0]).toMatchObject({amount:20,fx:{minor:1,currency:'BHD',quote:{source:'manual',rate:'200'}}});
});
test('web: first sign-in setup persists currency, budget and habits; converter respects JPY/BHD precision',async({page})=>{
  await fx(page);await page.addInitScript(()=>localStorage.removeItem('paipai-setup-later'));
  await page.route('**/api/auth/get-session',r=>r.fulfill({json:{session:{id:'s'},user:{id:'setup-user',name:'Asha',email:'asha@example.com'}}}));
  await page.route('**/api/sync',r=>r.fulfill({json:{cursor:0,more:false,changes:[],rejected:[]}}));await page.route('**/api/community**',r=>r.fulfill({json:{share:false,results:{}}}));
  await page.goto('/app');const sheet=page.getByRole('dialog');await expect(sheet.getByRole('heading',{name:'Set up your PaiPai'})).toBeVisible();
  await page.waitForFunction(()=>document.getAnimations().every(a=>a.playState!=='running'));await page.screenshot({path:'test-results/desktop-onboarding.png',fullPage:true});await sheet.getByLabel('Preferred name').fill('Alex');await sheet.getByLabel('Reporting currency').selectOption('USD');await sheet.getByRole('button',{name:'Continue',exact:true}).click();
  await sheet.getByLabel('Setup monthly income').fill('1000');await sheet.getByLabel('Setup spending ceiling').fill('600');await sheet.getByRole('button',{name:'Continue',exact:true}).click();
  await sheet.getByRole('checkbox',{name:/Gym/}).check();await sheet.getByRole('button',{name:'Continue',exact:true}).click();await expect(sheet).toContainText('No bank login');await sheet.getByRole('button',{name:'Start tracking'}).click();await expect(sheet).toHaveCount(0);
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('paipai-data')!));expect(saved.preferences).toMatchObject({baseCurrency:'USD',displayName:'Alex',onboarding:{version:1}});expect(saved.personal.plan.ceiling).toBe(6000000);expect(saved.personal.habits[0].name).toBe('Gym');
  await page.reload();await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'Converter',exact:true}).click();await page.getByLabel('From currency').selectOption('JPY');await page.getByLabel('To currency').selectOption('BHD');await page.getByLabel('Converter amount').fill('1');await expect(page.locator('.converter-result')).toContainText('0.003');
  await page.screenshot({path:'test-results/desktop-currency-converter.png',fullPage:true});
});

test('phone: changing from an actual rate back to a reference rate updates the conversion',async({page})=>{
  await phone(page);await page.getByRole('button',{name:'Add expense',exact:true}).click();const sheet=page.getByRole('dialog');
  await sheet.getByLabel('Transaction currency').selectOption('USD');await sheet.getByLabel('Amount',{exact:true}).fill('10');await sheet.getByLabel('Description').fill('Actual rate');
  if(!await sheet.getByRole('radio',{name:'Grocery',exact:true}).isVisible())await sheet.getByRole('button',{name:/All \d+ categories/}).click();await sheet.getByRole('radio',{name:'Grocery',exact:true}).click();
  await sheet.getByRole('button',{name:'Use my actual exchange rate'}).click();await sheet.getByLabel('Actual exchange rate').fill('110');await sheet.getByRole('button',{name:'Save transaction'}).click();
  await page.getByRole('button',{name:/Actual rate/}).first().click();await expect(sheet.getByLabel('Actual exchange rate')).toHaveValue('110');await sheet.getByRole('button',{name:'Use reference rate'}).click();await expect(sheet.locator('.fx-preview')).toContainText('1 USD = 100 INR');await sheet.getByRole('button',{name:'Save changes'}).click();
  expect((await page.evaluate(()=>JSON.parse(localStorage.getItem('ledger')!))).transactions[0].amount).toBe(100000);
});

test('phone: offline onboarding keeps permissions optional and offers external recovery',async({page})=>{
  const initial=await serveBundle(page,{onboarding:true});
  await page.addInitScript(data=>{
    const calls:string[]=[];(window as unknown as {permissionCalls:string[]}).permissionCalls=calls;
    window.PaisaNative={readSnapshot:()=>localStorage.getItem('ledger')||JSON.stringify(data),writeSnapshot:text=>{localStorage.setItem('ledger',text);return '{"ok":true}';},exportFile:()=>{},importFile:()=>{},readAuth:()=>'',backupStatus:()=>'{"enabled":false}',chooseBackupFolder:()=>{calls.push('folder');},requestSms:()=>{calls.push('sms');},reminder:()=>'{"enabled":false,"hour":21,"minute":0,"allowed":true}',setReminder:()=>{calls.push('notifications');},launchTarget:()=>'',smsStatus:()=>'{"available":false}'};
  },initial);
  await page.goto(appUrl);const setup=page.getByRole('dialog');await expect(setup.getByRole('heading',{name:'Set up your PaiPai'})).toBeVisible();
  for(let i=0;i<3;i++)await setup.getByRole('button',{name:'Continue',exact:true}).click();
  await expect(setup).toContainText('Android removes app data');await expect(setup.getByRole('button',{name:'Enable bank SMS capture'})).toHaveCount(0);
  expect(await page.evaluate(()=>(window as unknown as {permissionCalls:string[]}).permissionCalls)).toEqual([]);
  await setup.getByRole('button',{name:'Choose recovery folder'}).click();
  expect(await page.evaluate(()=>(window as unknown as {permissionCalls:string[]}).permissionCalls)).toEqual(['folder']);
  await page.screenshot({path:'test-results/phone-onboarding-protection.png',fullPage:true});await setup.getByRole('button',{name:'Start tracking'}).click();await expect(setup).toHaveCount(0);
});
