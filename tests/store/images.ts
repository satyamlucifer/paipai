import { test, type Page } from '@playwright/test';
import fs from 'node:fs/promises';
import { appUrl, serveBundle } from '../e2e/bundle';

// Play Store images from made-up data, never your ledger: npm run store:images → store/images/.
const out='store/images';
const cats:[string,string,'expense'|'savings'|'income',number][]=[
  ['Rent & Bills','Fixed living','expense',24000],['Mobile Recharge','Fixed living','expense',400],['EMI','Commitments','expense',6500],['Insurance','Commitments','expense',2000],
  ['Grocery','Everyday','expense',6000],['Breakfast','Everyday','expense',1500],['Dine Out + Snacks','Everyday','expense',4000],['Petrol','Everyday','expense',2500],
  ['Fitness','Everyday','expense',2000],['Health & Medicine','Everyday','expense',1000],['Shopping','Everyday','expense',3000],['Saloon','Everyday','expense',500],
  ['Miscellaneous','Everyday','expense',1500],['Mutual Funds','Savings','savings',10000],['Emergency Fund','Savings','savings',5000],['Salary','Income','income',0],['Freelance','Income','income',0]];
const categories=cats.map(([name,group,kind,budget])=>({name,group,kind,monthly_budget_paise:budget*100,legacy_names:[] as string[]}));
let n=0;
const tx=(md:string,description:string,item:string,category:string,rupees:number)=>{const c=categories.find(x=>x.name===category)!;
  return {id:`demo-${++n}`,date:`2026-${md}`,description,item,kind:c.kind,category,group:c.group,amount:rupees*100,share:rupees*100,splitCount:1 as const,oneTime:false,needsReview:false,
    account:'Savings account',destination:'',person:null,note:'',source:'manual',confidence:'high',lateNight:false,fee:0,paidVia:'UPI',reviewReasons:[] as string[]};};
const chai=['10-21','10-24','10-27','10-28','10-29'].map(d=>tx(d,'Tea stall','cutting chai','Dine Out + Snacks',15));
const transactions=[...chai,
  tx('09-01','Employer','September salary','Salary',92000),tx('09-02','House owner','Rent','Rent & Bills',21000),tx('09-03','Index fund SIP','Monthly SIP','Mutual Funds',10000),
  tx('09-05','Bike loan','EMI','EMI',6500),tx('09-08','Supermarket','Monthly groceries','Grocery',3900),tx('09-12','Biryani house','Dinner','Dine Out + Snacks',3600),
  tx('09-15','Petrol pump','Scooty','Petrol',1400),tx('09-15','Term plan','Premium','Insurance',1850),tx('09-18','Clothing store','Shirts','Shopping',2600),
  tx('09-20','Gym','Membership','Fitness',1500),tx('09-25','Stationery shop','Notebooks','Miscellaneous',900),
  tx('10-01','Employer','October salary','Salary',92000),tx('10-02','House owner','Rent','Rent & Bills',21000),tx('10-03','Index fund SIP','Monthly SIP','Mutual Funds',10000),
  tx('10-05','Bike loan','EMI','EMI',6500),tx('10-05','Recharge','Monthly plan','Mobile Recharge',349),tx('10-06','Kirana store','Atta, dal, oil','Grocery',1260),
  tx('10-08','Petrol pump','Scooty','Petrol',500),tx('10-09','Udupi hotel','Idli vada','Breakfast',90),tx('10-10','Electricity','Power bill','Rent & Bills',1240),
  tx('10-11','Momos corner','Steamed momos','Dine Out + Snacks',120),tx('10-12','Design client','Logo project','Freelance',18000),tx('10-13','Gym','Membership','Fitness',1500),
  tx('10-14','Vegetable cart','Sabzi','Grocery',180),tx('10-15','Term plan','Premium','Insurance',1850),tx('10-16','Biryani house','Dinner with friends','Dine Out + Snacks',640),
  tx('10-18','Barber','Haircut','Saloon',200),tx('10-19','Clothing store','Diwali kurta','Shopping',1899),tx('10-20','Emergency fund','Monthly top-up','Emergency Fund',5000),
  tx('10-21','Petrol pump','Scooty','Petrol',500),tx('10-22','Pharmacy','Cough syrup','Health & Medicine',165),tx('10-23','Supermarket','Monthly groceries','Grocery',2340),
  tx('10-24','Pizza place','Weekend pizza','Dine Out + Snacks',520),tx('10-25','Gift shop','Diyas and rangoli','Miscellaneous',260),tx('10-26','Udupi hotel','Masala dosa','Breakfast',80),
  tx('10-28','Fruit vendor','Bananas and apples','Grocery',140),tx('10-29','Petrol pump','Scooty','Petrol',300)];
const sms='Rs 120.00 debited from A/c XX1234 to MOMOS CORNER. UPI Ref 123456789012';
const demo={version:2 as const,transactions,categories,candidates:[],analysis:{months:{}}};

async function open(page:Page,target=''){
  await serveBundle(page);await page.setViewportSize({width:360,height:640});
  // Signed in as the made-up Asha, so the images show the app in use rather than the sign-in bar.
  const cors={'access-control-allow-origin':'https://appassets.androidplatform.net','access-control-allow-headers':'authorization, content-type','access-control-allow-methods':'GET, POST, OPTIONS'};
  await page.route('https://paipai-web.vercel.app/**',r=>{
    if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
    const path=new URL(r.request().url()).pathname,json=(body:unknown)=>r.fulfill({status:200,contentType:'application/json',headers:cors,body:JSON.stringify(body)});
    if(path==='/api/auth/get-session')return json({session:{id:'demo'},user:{id:'demo',name:'Asha Rao',email:'asha@example.com',image:null}});
    return json(path==='/api/sync'?{cursor:1,more:false,changes:[],rejected:[]}:{share:false,results:{}});
  });
  await page.clock.setFixedTime(new Date('2026-10-29T21:00:00+05:30'));
  await page.addInitScript(({snapshot,target,sms})=>{
    window.PaisaNative={readSnapshot:()=>localStorage.getItem('ledger')||JSON.stringify(snapshot),writeSnapshot:data=>{localStorage.setItem('ledger',data);return '{"ok":true}';},exportFile:()=>{},importFile:()=>{},
      backupStatus:()=>'{"enabled":true,"lastSuccess":"2026-10-29T09:00:00Z"}',chooseBackupFolder:()=>{},openAppSettings:()=>{},launchTarget:()=>target,sharedText:()=>sms,apiOrigin:()=>'https://paipai-web.vercel.app',readAuth:()=>'demo-session',saveAuth:()=>{},clearAuth:()=>{},
      smsStatus:()=>JSON.stringify({available:false,granted:false,asked:false,notifications:false,version:'0.11.0'})};
  },{snapshot:demo,target,sms});
  await page.goto(appUrl);await page.getByRole('navigation',{name:'Main navigation'}).waitFor();
}
const shot=async(page:Page,name:string)=>{await page.waitForFunction(()=>document.getAnimations().every(a=>a.playState!=='running'));await page.screenshot({path:`${out}/${name}.jpg`,type:'jpeg',quality:92});};
const tab=(page:Page,name:string)=>page.getByRole('navigation',{name:'Main navigation'}).getByText(name,{exact:true}).click();

test('Play Store images',async({page,browser})=>{
  await fs.mkdir(out,{recursive:true});
  await open(page);await shot(page,'1-home');
  await page.getByRole('button',{name:'Add expense'}).click();
  const sheet=page.getByRole('dialog');
  for(const key of '20')await sheet.getByRole('button',{name:key,exact:true}).click();
  await sheet.getByLabel('Description').fill('Tea stall');await sheet.getByLabel('What for').fill('cutting chai');
  await shot(page,'2-add');await page.goto(appUrl);await page.getByRole('navigation',{name:'Main navigation'}).waitFor();
  await tab(page,'Activity');await shot(page,'3-activity');
  await tab(page,'Insights');await shot(page,'4-insights');
  await tab(page,'Budgets');await shot(page,'5-budgets');
  const share=await browser.newPage({viewport:{width:360,height:640},deviceScaleFactor:3});
  await open(share,'share');await share.getByRole('dialog').getByLabel('Amount').waitFor();await shot(share,'6-share-sms');

  // Icon and feature graphic share the launcher's vector (res/drawable/ic_wallet.xml), cropped to its visible 72dp.
  const logo='<svg xmlns="http://www.w3.org/2000/svg" viewBox="13 13 82 82"><path fill="#0B7A55" d="M0,0h108v108h-108z"/><g transform="translate(3.2 3.5) translate(55 53) scale(1.05) translate(-55 -53)"><path fill="#fff" d="M36,30.5Q36,29 37.5,29H45V74.5A4.5,4.5 0 0 1 36,74.5Z"/><path fill="none" stroke="#fff" stroke-width="9" d="M67.449,48.177A13.5,13.5 0 1 1 52.823,33.551"/><path fill="none" stroke="#FFB547" stroke-width="9" d="M57.177,31.551A13.5,13.5 0 0 1 69.449,43.823"/></g></svg>';
  const art=await browser.newPage({viewport:{width:512,height:512},deviceScaleFactor:1});
  await art.setContent(`<body style="margin:0">${logo.replace('<svg ','<svg width="512" height="512" ')}</body>`);await art.screenshot({path:`${out}/icon-512.png`});
  // The web app's install icons: the same square, the web app's Apple touch icon, and a maskable one drawn on the
  // whole 108dp canvas so the mark stays inside the circle a launcher may cut it to.
  await fs.mkdir('public/icons',{recursive:true});
  for(const [file,size,box] of [['public/icons/icon-192.png',192,'13 13 82 82'],['public/icons/icon-512.png',512,'13 13 82 82'],['public/icons/maskable-512.png',512,'0 0 108 108'],['src/app/(app)/apple-icon.png',180,'13 13 82 82']] as const){
    await art.setViewportSize({width:size,height:size});
    await art.setContent(`<body style="margin:0">${logo.replace('viewBox="13 13 82 82"',`viewBox="${box}"`).replace('<svg ',`<svg width="${size}" height="${size}" `)}</body>`);
    await art.screenshot({path:file});
  }
  const home=(await fs.readFile(`${out}/1-home.jpg`)).toString('base64');
  await art.setViewportSize({width:1024,height:500});
  await art.setContent(`<body style="margin:0;font-family:system-ui,sans-serif"><div style="width:1024px;height:500px;display:flex;align-items:center;gap:56px;padding:0 64px;box-sizing:border-box;background:linear-gradient(135deg,#0B7A55,#1F4F3D);color:#F1F5E9;overflow:hidden">
    <div style="flex:1"><div style="width:96px;height:96px;border-radius:24px;overflow:hidden">${logo.replace('<svg ','<svg width="96" height="96" ')}</div>
      <h1 style="font-size:64px;margin:28px 0 8px;letter-spacing:-1px">PaiPai</h1><p style="font-size:30px;margin:0;opacity:.92">Every rupee, accounted for.</p>
      <p style="font-size:20px;margin:18px 0 0;opacity:.75">Bank SMS to entries · budgets · tracked assets · private</p></div>
    <img src="data:image/jpeg;base64,${home}" style="width:300px;border-radius:28px;border:8px solid #10261D;margin-top:160px;box-shadow:0 20px 50px rgba(0,0,0,.35)"></div></body>`);
  await art.screenshot({path:`${out}/feature-1024x500.jpg`,type:'jpeg',quality:92});

  // The landing page shows the same phone images, and the web app's overview as its laptop shot. The laptop shot is taken
  // at 2× (2880×1800) so its small text stays sharp on high-density screens.
  const site='src/app/(site)/shots';
  for(const [from,to] of [['1-home','home'],['4-insights','insights'],['5-budgets','budgets'],['6-share-sms','share']])await fs.copyFile(`${out}/${from}.jpg`,`${site}/${to}.jpg`);
});

test('Landing laptop image',async({browser})=>{
  test.setTimeout(60_000);
  const site='src/app/(site)/shots';
  // The bundle's CSP only lets it reach the PaiPai server; here its API is mocked on its own origin, so bypass it.
  const laptop=await (await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2,bypassCSP:true})).newPage();
  await serveBundle(laptop);await laptop.setViewportSize({width:1440,height:900});
  // No PaisaNative here, so the bundle runs as the web app: signed in as the made-up Asha, data in browser storage.
  await laptop.route('**/sw.js',r=>r.fulfill({status:404,body:''}));
  await laptop.route('**/api/**',r=>{const path=new URL(r.request().url()).pathname;
    return r.fulfill({json:path==='/api/auth/get-session'?{session:{id:'demo'},user:{id:'demo',name:'Asha Rao',email:'asha@example.com',image:null}}:path==='/api/sync'?{cursor:1,more:false,changes:[],rejected:[]}:{share:false,results:{}}});});
  await laptop.clock.setFixedTime(new Date('2026-10-29T21:00:00+05:30'));
  await laptop.addInitScript(snapshot=>localStorage.setItem('paipai-data',JSON.stringify(snapshot)),demo);
  await laptop.goto(appUrl);await laptop.getByRole('heading',{name:'Overview'}).waitFor();
  await laptop.waitForFunction(()=>document.getAnimations().every(a=>a.playState!=='running'));
  await laptop.screenshot({path:`${site}/desktop.png`});
});

// AUDIT=1 npx playwright test -c playwright.store.config.ts: every phone screen with the demo data, for a UI review.
test('audit: every phone screen',async({page})=>{
  test.skip(!process.env.AUDIT,'Set AUDIT=1 to capture every screen.');
  await open(page);await page.setViewportSize({width:390,height:844});
  const snap=async(name:string)=>{await page.waitForTimeout(300);await page.screenshot({path:`test-results/audit/phone-${name}.png`,fullPage:true});};
  for(const name of ['Home','Activity','Budgets','Insights','More']){await tab(page,name);await snap(name.toLowerCase());}
  for(const title of ['Review & SMS capture','Import statement','People & splits','Income & business','Savings plan','Categories','Habits & tasks','Backup & restore','Recently deleted','Privacy']){
    await tab(page,'More');await page.getByRole('button',{name:new RegExp(`^${title.replace(/[&]/g,'\\$&')}`)}).first().click();
    await snap(title.toLowerCase().replace(/[^a-z]+/g,'-'));
  }
  await tab(page,'More');await page.getByRole('button',{name:/Asha Rao/}).first().click();await snap('account');
  await tab(page,'Home');await page.getByRole('button',{name:'Add expense'}).click();await snap('add-sheet');
});
