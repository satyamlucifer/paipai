import { expect, test, type Page } from '@playwright/test';
import { appUrl, serveBundle } from './bundle';

// The evening reminder's settings and summary, with the native side mocked. The alarm and notification need the real phone.
const tx=(id:string,date:string,extra:object={})=>({id,date,description:'Netflix',item:'',kind:'expense',category:'Entertainment',group:'Everyday',amount:64900,share:64900,splitCount:1,oneTime:false,needsReview:false,
  account:'Bank account',destination:'',person:null,note:'',source:'manual',confidence:'high',lateNight:false,fee:0,paidVia:'UPI',reviewReasons:[],...extra});

async function phone(page:Page,launch=''){
  const empty=await serveBundle(page);
  await page.clock.setFixedTime(new Date('2026-11-02T20:00:00+05:30'));
  const transactions=[tx('chk','2026-11-01',{description:'Swiggy',category:'Restaurants & delivery',needsReview:true,reviewReasons:['Check the amount']}),tx('n3','2026-10-03'),tx('n2','2026-09-03'),tx('n1','2026-08-03')];
  await page.addInitScript(([initial,launch])=>{
    let reminder={enabled:false,hour:21,minute:0,allowed:true},target=launch;
    window.PaisaNative={readSnapshot:()=>localStorage.getItem('ledger')||JSON.stringify(initial),writeSnapshot:data=>{localStorage.setItem('ledger',data);return '{"ok":true}';},exportFile:()=>{},importFile:()=>{},
      backupStatus:()=>'{"enabled":false}',chooseBackupFolder:()=>{},launchTarget:()=>{const t=target;target='';return t;},
      reminder:()=>JSON.stringify(reminder),setReminder:(on,hour,minute)=>{reminder={...reminder,enabled:on,hour,minute};},setReminderSummary:json=>localStorage.setItem('summary',json)};
  },[{...empty,transactions},launch] as const);
}

test('phone: turn on the evening reminder, pick a time, and keep its summary current',async({page})=>{
  await phone(page);
  await page.goto(appUrl);
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('summary')||'null'))).toEqual({lastEntry:'2026-11-01',toCheck:1,upcoming:[{name:'Netflix',amount:'₹649',date:'2026-11-03'}]});
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'More'}).click();
  await page.getByRole('button',{name:/Evening reminder.*Off/}).click();
  const sheet=page.getByRole('dialog',{name:'Evening reminder'});
  await expect(sheet.getByLabel('Reminder time')).toBeDisabled();
  await sheet.getByLabel('Remind me').check();
  await sheet.getByLabel('Reminder time').selectOption({label:'10:30 pm'});
  await page.screenshot({path:'test-results/phone-reminder.png'});
  await sheet.getByRole('button',{name:'Done'}).click();
  await expect(page.getByRole('button',{name:/Evening reminder.*On · 10:30 pm/})).toBeVisible();
  expect(await page.evaluate(()=>JSON.parse(window.PaisaNative!.reminder!()))).toMatchObject({enabled:true,hour:22,minute:30});
});

test('phone: the reminder opens the add sheet when nothing was logged today',async({page})=>{
  await phone(page,'add');
  await page.goto(appUrl);
  await expect(page.getByRole('dialog').getByLabel('Amount')).toBeVisible();
});
