import { expect, test } from '@playwright/test';
import { appUrl, serveBundle } from './bundle';

// Coming back from Google's account picker (or a file picker), a second tap meant for that screen must not
// open whatever sits underneath it on the page.
test('phone: a tap right after the app resumes is ignored, a later one works',async({page})=>{
  const initial=await serveBundle(page);
  await page.addInitScript(data=>{
    localStorage.setItem('paipai-signin-prompted','1');
    window.PaisaNative={readSnapshot:()=>localStorage.getItem('ledger')||JSON.stringify(data),writeSnapshot:text=>{localStorage.setItem('ledger',text);return '{"ok":true}';},exportFile:()=>{},importFile:()=>{},readAuth:()=>'',backupStatus:()=>'{"enabled":true}',launchTarget:()=>'',smsStatus:()=>'{"available":false}'};
  },initial);
  await page.goto(appUrl);
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'More',exact:true}).click();
  const people=page.getByRole('button',{name:/People & splits/}),title=page.getByRole('heading',{name:'People & splits'});
  // The resume and the stray tap happen in one go, as when Google's picker closes under a finger.
  await page.evaluate(()=>{window.dispatchEvent(new Event('paipai-resume'));[...document.querySelectorAll('button')].find(b=>b.textContent?.startsWith('People & splits'))!.click();});
  await page.waitForTimeout(200);
  await expect(title).toHaveCount(0);
  await page.waitForTimeout(600);
  await people.click();
  await expect(title).toBeVisible();
});
