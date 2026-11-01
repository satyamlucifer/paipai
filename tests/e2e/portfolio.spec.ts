import { expect, test, type Page } from '@playwright/test';

// Portfolio: a fund found by name and valued with the day's NAV, plus an FD you value yourself, add up to net worth.
async function signedIn(page:Page){
  await page.route('**/api/auth/get-session',r=>r.fulfill({json:{session:{id:'s'},user:{id:'u1',name:'Asha Rao',email:'asha@example.com',image:null}}}));
  await page.route('**/api/sync',r=>r.fulfill({json:{cursor:0,more:false,changes:[],rejected:[]}}));
  await page.route('**/api/community**',r=>r.fulfill({json:{share:false,results:{}}}));
}
const fund={code:'122639',name:'Parag Parikh Flexi Cap Fund · Direct Plan · Growth',nav:888018,date:'2026-10-28'};

test('desktop: a fund and an FD add up to net worth, and stay after a reload',async({page})=>{
  await signedIn(page);
  const asked:string[]=[];
  await page.route('**/api/funds?**',r=>{asked.push(new URL(r.request().url()).search);return r.fulfill({json:{funds:[fund]}});});
  await page.goto('/app');
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'Portfolio',exact:true}).click();
  const sheet=page.getByRole('dialog');
  await page.getByRole('button',{name:'Add fund'}).first().click();
  await sheet.getByLabel('Search funds').fill('parag flexi');
  await sheet.getByRole('option',{name:/Parag Parikh Flexi Cap Fund/}).click();
  await sheet.getByLabel('Units',{exact:true}).fill('123.456');
  await sheet.getByLabel('Invested').fill('10,000');
  await sheet.getByRole('button',{name:'Save fund'}).click();
  const worth=page.getByTestId('net-worth');
  await expect(worth).toHaveText('₹10,963.12'); // 123.456 × ₹88.8018, rounded to the paisa
  await expect(page.getByText('+₹963.12')).toBeVisible();
  await page.getByRole('button',{name:'Add asset'}).click();
  await sheet.getByLabel('Asset name').fill('SBI fixed deposit');
  await sheet.getByLabel('Value').fill('2,00,000');
  await sheet.getByRole('button',{name:'Save asset'}).click();
  await expect(worth).toHaveText('₹2,10,963.12');
  await page.screenshot({path:'test-results/desktop-portfolio.png'});
  await page.reload();
  await expect(worth).toHaveText('₹2,10,963.12');
  expect(asked).toContain('?q=parag%20flexi');
  expect(asked).toContain('?codes=122639');
  // The overview shows the same net worth and opens Portfolio.
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'Overview',exact:true}).click();
  const card=page.getByRole('button',{name:/Tracked assets/});
  await expect(card).toContainText('₹2,10,963.12');
  await page.screenshot({path:'test-results/desktop-overview-networth.png'});
  await card.click();
  await expect(page.getByTestId('net-worth')).toBeVisible();
});
