import { expect, test } from '@playwright/test';
import { appUrl, serveBundle } from './bundle';

// The standard Android build: no SMS permission, native storage mocked with localStorage.
// Native SQLite, folder grants and the share sheet itself still need the physical phone.
test('keypad entry, labels, income, habits and a backup restore that asks first',async({page})=>{
  const empty=await serveBundle(page);
  await page.addInitScript(initial=>{
    window.PaisaNative={readSnapshot:()=>localStorage.getItem('ledger')||JSON.stringify(initial),writeSnapshot:data=>{localStorage.setItem('ledger',data);return '{"ok":true}';},exportFile:(_n,_m,text)=>localStorage.setItem('backup',text),importFile:()=>window.paisaImportResult?.(localStorage.getItem('backup')||'',''),backupStatus:()=>'{"enabled":false}',chooseBackupFolder:()=>{}};
  },empty);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  const nav=page.getByRole('navigation',{name:'Main navigation'}),sheet=page.getByRole('dialog');
  await page.goto(appUrl);
  await expect(page.getByRole('button',{name:'Not backed up'})).toBeVisible();
  await page.getByRole('button',{name:'Add expense'}).click();
  for(const key of ['1','2','0','0','Decimal point','7','5'])await sheet.getByRole('button',{name:key,exact:true}).click();
  await expect(sheet.getByLabel('Amount')).toHaveValue('1200.75');
  await sheet.getByRole('button',{name:'Income',exact:true}).click();
  await sheet.getByLabel('Description').fill('Consulting payment');
  await sheet.getByRole('radio',{name:'Freelance'}).click();
  await sheet.getByLabel('Income stream').fill('Design work');
  await sheet.getByRole('button',{name:'More options'}).click();
  await sheet.getByLabel('Location',{exact:true}).fill('Home');
  await sheet.getByLabel('Tags (comma separated)').fill('goa-trip');
  await sheet.getByRole('button',{name:'Save transaction'}).click();
  await expect(sheet).not.toBeVisible();
  await expect(page.getByRole('status')).toContainText('Transaction saved');
  await page.screenshot({path:'test-results/paipai-home.png',fullPage:true});
  // Paid to + What for pick the category; the second time, Quick add repeats it in two taps.
  for(let i=0;i<2;i++){
    await page.getByRole('button',{name:'Add expense'}).click();
    if(i===0){for(const key of ['1','5'])await sheet.getByRole('button',{name:key,exact:true}).click();
      await sheet.getByLabel('Description').fill('Tea shop');await sheet.getByLabel('What for').fill('cutting chai');}
    else await sheet.getByRole('group',{name:'Quick add'}).getByRole('button',{name:/Tea shop · cutting chai/}).click();
    await expect(sheet.getByRole('radio',{name:'Tea & snacks'})).toHaveAttribute('aria-checked','true');
    if(i===1)await page.screenshot({path:'test-results/paipai-quick-add.png'});
    await sheet.getByRole('button',{name:'Save transaction'}).click();await expect(sheet).not.toBeVisible();
  }
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('ledger')!).transactions.filter((t:{item?:string;amount:number})=>t.item==='cutting chai'&&t.amount===1500).length)).toBe(2);
  await nav.getByRole('button',{name:'More'}).click();
  await page.getByRole('button',{name:/Income & business/}).click();
  await expect(page.getByText('Design work',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Back'}).click();
  await page.getByRole('button',{name:/Habits & tasks/}).click();
  // A new install has no habits: add one the way a user would.
  await page.getByRole('button',{name:'Add a habit'}).click();
  await sheet.getByLabel('Name').fill('Steps');await sheet.getByRole('button',{name:'Add habit'}).click();await expect(sheet).not.toBeVisible();
  await page.getByLabel('Steps value').fill('8400');
  await page.locator('.habit-card').filter({has:page.getByRole('heading',{name:'Steps',exact:true})}).getByRole('button',{name:'Save check-in'}).click();
  await page.getByLabel('New task').fill('Reconcile payments');
  await page.getByRole('button',{name:'Add task',exact:true}).click();
  await page.getByLabel('Reconcile payments',{exact:true}).check();
  await page.reload();
  await nav.getByRole('button',{name:'More'}).click();
  await page.getByRole('button',{name:/Habits & tasks/}).click();
  await expect(page.getByLabel('Steps value')).toHaveValue('8400');
  await expect(page.getByLabel('Reconcile payments',{exact:true})).toBeChecked();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({path:'test-results/paipai-habits.png',fullPage:true});
  await page.getByRole('button',{name:'Back'}).click();
  await page.getByRole('button',{name:/Backup & restore/}).click();
  await page.getByRole('button',{name:/Export full JSON backup/}).click();
  const backup=await page.evaluate(()=>JSON.parse(localStorage.getItem('backup')!));
  expect(backup.version).toBe(2);expect(backup.transactions.find((t:{amount:number})=>t.amount===120075)).toMatchObject({amount:120075,location:'Home',tags:['goa-trip'],incomeStream:'Design work'});
  expect(backup.personal.tasks[0].done).toBe(true);
  // An invalid backup must never overwrite the active ledger.
  await page.evaluate(()=>localStorage.setItem('backup','{"version":99}'));
  await page.getByRole('button',{name:/Restore backup/}).click();
  await expect(page.getByRole('alert')).toContainText('Nothing was changed');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('ledger')!).transactions.length)).toBe(3);
  await page.evaluate(text=>localStorage.setItem('backup',text),JSON.stringify(empty));
  await page.getByRole('button',{name:/Restore backup/}).click();
  await expect(page.getByRole('heading',{name:'Replace this phone’s data?'})).toBeVisible();
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('ledger')!).transactions.length)).toBe(3);
  await page.getByRole('button',{name:/Restore backup/}).click();
  await page.getByRole('button',{name:'Replace data',exact:true}).click();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('ledger')!).transactions.length)).toBe(0);
  expect(errors).toEqual([]);
});
