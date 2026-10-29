import { expect, test } from '@playwright/test';
import { appUrl, serveBundle } from './bundle';

test('first phone launch prompts sign-in and keeps an account action throughout offline tracking',async({page})=>{
  const initial=await serveBundle(page,{firstLaunch:true});
  await page.addInitScript(data=>{
    window.PaisaNative={readSnapshot:()=>JSON.stringify(data),writeSnapshot:()=>'{"ok":true}',exportFile:()=>{},importFile:()=>{},readAuth:()=>'',backupStatus:()=>'{"enabled":true}',launchTarget:()=>'',smsStatus:()=>'{"available":false}'};
  },initial);
  await page.goto(appUrl);
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('button',{name:'Sign in / create account with Google'})).toBeVisible();
  await page.getByRole('button',{name:'Continue offline'}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const cta=page.getByRole('button',{name:'Sign in / Sign up',exact:true});
  await expect(cta).toBeVisible();
  for(const screen of ['Activity','Budgets','Insights','More']){
    await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:screen,exact:true}).click();
    await expect(cta).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
  await page.reload();await expect(page.getByRole('dialog')).toHaveCount(0);await expect(cta).toBeVisible();
  await cta.click();await expect(page.getByRole('dialog')).toBeVisible();
});

test('phone card padding stays intact when desktop styles are bundled',async({page})=>{
  const initial=await serveBundle(page);
  initial.categories.find((c:{name:string})=>c.name==='Grocery').monthly_budget_paise=10000;
  await page.addInitScript(data=>{
    window.PaisaNative={readSnapshot:()=>localStorage.getItem('ledger')||JSON.stringify(data),writeSnapshot:text=>{localStorage.setItem('ledger',text);return '{"ok":true}';},exportFile:()=>{},importFile:()=>{},readAuth:()=>'',backupStatus:()=>'{"enabled":true}',launchTarget:()=>'',smsStatus:()=>'{"available":false}'};
  },initial);
  await page.goto(appUrl);
  await page.getByRole('button',{name:'Add expense',exact:true}).click();
  const sheet=page.getByRole('dialog');
  await sheet.getByLabel('Amount').fill('150');
  await sheet.getByLabel('Description').fill('Padding check grocery');
  if(!await sheet.getByRole('radio',{name:'Grocery',exact:true}).isVisible())await sheet.getByRole('button',{name:/^All \d+ categories$/}).click();
  await sheet.getByRole('radio',{name:'Grocery',exact:true}).click();
  await sheet.getByRole('button',{name:'Save transaction'}).click();
  await expect(sheet).not.toBeVisible();
  const row=page.getByRole('button',{name:/Padding check grocery/}).first();
  await expect(row).toBeVisible();
  expect(await row.evaluate(el=>parseFloat(getComputedStyle(el).paddingLeft))).toBeGreaterThanOrEqual(16);
  await expect(page.getByRole('heading',{name:'Watch these',exact:true})).toBeVisible();
  expect(await page.locator('.app .watch').first().evaluate(el=>parseFloat(getComputedStyle(el).paddingLeft))).toBeGreaterThanOrEqual(16);
  expect(await page.locator('.app .month-switch').evaluate(el=>parseFloat(getComputedStyle(el).marginLeft))).toBeGreaterThanOrEqual(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({path:'test-results/phone-launch-home.png',fullPage:true});
});
