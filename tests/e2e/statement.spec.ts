import { expect, test } from '@playwright/test';
import { appUrl, serveBundle } from './bundle';

for(const phone of [true,false])test(`${phone?'phone':'desktop'}: CSV preview, import, editability and replay protection`,async({page})=>{
  if(phone){
    const initial=await serveBundle(page);
    await page.addInitScript(data=>{
      window.PaisaNative={readSnapshot:()=>localStorage.getItem('ledger')||JSON.stringify(data),writeSnapshot:text=>{localStorage.setItem('ledger',text);return '{"ok":true}';},exportFile:()=>{},importFile:()=>{},readAuth:()=>'',backupStatus:()=>'{"enabled":true}',launchTarget:()=>'',smsStatus:()=>'{"available":false}'};
    },initial);
    await page.goto(appUrl);
    await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'More',exact:true}).click();
  }else{
    await page.route('**/api/auth/get-session',r=>r.fulfill({json:{session:{id:'s'},user:{id:'u1',name:'Test',email:'test@example.com',image:null}}}));
    await page.route('**/api/sync',r=>r.fulfill({json:{cursor:0,more:false,changes:[],rejected:[]}}));
    await page.route('**/api/community**',r=>r.fulfill({json:{share:false,results:{}}}));
    await page.goto('/app');
  }
  await page.getByRole('button',{name:'Import statement',exact:!phone}).click();
  const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const csv=`Date,Description,Debit,Credit,Reference\n${date},Imported groceries,450,,REF001`;
  await page.getByText('Paste CSV text instead').click();
  await page.getByLabel('Paste statement CSV').fill(csv);
  await page.getByRole('button',{name:'Read CSV columns'}).click();
  await page.getByLabel('Statement account', {exact:true}).fill('Bank account');
  await page.getByRole('button',{name:'Preview statement'}).click();
  const row=page.getByRole('article',{name:'Statement row 2'});
  await expect(row).toContainText('Imported groceries');
  await row.getByRole('combobox',{name:'Category'}).selectOption('Grocery');
  await page.screenshot({path:`test-results/${phone?'phone':'desktop'}-statement.png`,fullPage:true});
  await page.getByRole('button',{name:'Save reviewed statement'}).click();
  await expect(page.getByRole('status').filter({hasText:'Saved. Added entries'})).toBeVisible();
  await page.getByRole('button',{name:'Preview statement'}).click();
  await expect(page.getByRole('status').filter({hasText:'0 rows to review. 1 already imported, left out.'})).toBeVisible();
  await page.reload();
  if(phone){
    await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'Activity',exact:true}).click();
    await page.getByRole('button',{name:/Imported groceries/}).click();
  }else{
    await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'Transactions',exact:true}).click();
    await page.getByRole('row',{name:/Imported groceries/}).click();
  }
  await expect(page.getByRole('dialog').getByLabel('Amount',{exact:true})).toHaveValue('450');
});
