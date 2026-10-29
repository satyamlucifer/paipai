import { expect, test, type Page } from '@playwright/test';

// The web tracker. Sign-in and sync are stubbed here (tests/e2e/account.spec.ts and the server tests cover them),
// so these tests check the layouts and the money on screen.
const paise=(text:string|null)=>{const [r,p='0']=(text||'').replace(/[₹,\s]/g,'').split('.');return Number(r)*100+Number(p.padEnd(2,'0'));};
const thisMonth=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit'}).format(new Date());
async function signedIn(page:Page){
  await page.route('**/api/auth/get-session',r=>r.fulfill({json:{session:{id:'s'},user:{id:'u1',name:'Asha Rao',email:'asha@example.com',image:null}}}));
  await page.route('**/api/sync',r=>r.fulfill({json:{cursor:0,more:false,changes:[],rejected:[]}}));
  await page.route('**/api/community**',r=>r.fulfill({json:{share:false,results:{}}}));
}

test('web: signed out, the tracker asks you to sign in',async({page})=>{
  await page.route('**/api/auth/get-session',r=>r.fulfill({json:null}));
  await page.goto('/app');
  await expect(page.getByRole('heading',{name:'Sign in to PaiPai'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Continue with Google'})).toBeVisible();
  await page.screenshot({path:'test-results/web-signin.png'});
});

test('desktop: exact split share, persistence, table search, side-panel edit, delete with undo, and CSV export',async({page})=>{
  await signedIn(page);
  await page.goto('/app');
  const nav=page.getByRole('navigation',{name:'Main navigation'}),sheet=page.getByRole('dialog');
  await expect(page.getByRole('heading',{name:'Welcome to PaiPai'})).toBeVisible();
  await page.getByRole('button',{name:'Add transaction'}).click();
  await sheet.getByLabel('Amount').fill('392.99');
  await sheet.getByLabel('Description').fill('Browser verification shared staples');
  if(!await sheet.getByRole('radio',{name:'Grocery',exact:true}).isVisible())await sheet.getByRole('button',{name:/^All \d+ categories$/}).click();
  await sheet.getByRole('radio',{name:'Grocery',exact:true}).click();
  for(const name of ['Asha','Ravi','Meera']){await sheet.getByLabel('Add a person to split with').fill(name);await sheet.getByRole('button',{name:'Add',exact:true}).click();}
  await sheet.getByRole('button',{name:'Save transaction'}).click();
  await expect(sheet).not.toBeVisible();
  // ₹392.99 split with three people: your share carries the leftover paise (₹98.27).
  const hero=page.getByTestId('personal-spending');
  await expect.poll(async()=>paise(await hero.textContent())).toBe(9827);
  await page.reload();
  await expect.poll(async()=>paise(await hero.textContent())).toBe(9827);
  await page.screenshot({path:'test-results/desktop-overview.png'});
  await page.getByRole('searchbox',{name:'Search transactions'}).or(page.getByLabel('Search transactions')).fill('Browser verification');
  await expect(page.getByRole('heading',{name:'Transactions',level:1})).toBeVisible();
  const row=page.getByRole('row',{name:/Browser verification shared staples/});
  await expect(row).toContainText('−₹392.99');await expect(row).toContainText('your share ₹98.27');
  await row.click();
  await sheet.getByLabel('Amount').fill('40');
  for(const name of ['Asha','Ravi','Meera'])await sheet.getByRole('group',{name:'Split with'}).getByRole('button',{name}).click();
  await sheet.getByRole('button',{name:'Save changes'}).click();
  await expect(row).toContainText('−₹40');await expect(row).not.toContainText('your share');
  await page.getByLabel('Search transactions').fill('');
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:/^Export .* CSV$/}).click();
  expect((await download).suggestedFilename()).toBe(`paipai-${thisMonth()}.csv`);
  await row.click();await sheet.getByRole('button',{name:'Delete transaction'}).click();
  await expect(row).toHaveCount(0);
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await expect(row).toBeVisible();
  await row.click();await sheet.getByRole('button',{name:'Delete transaction'}).click();
  await nav.getByRole('button',{name:'Overview'}).click();
  await expect(page.getByRole('heading',{name:'Welcome to PaiPai'})).toBeVisible();
});

test('narrow window: the phone layout, with review and insights reachable',async({page})=>{
  await signedIn(page);
  await page.setViewportSize({width:390,height:844});await page.goto('/app');
  await expect(page.getByTestId('personal-spending')).toBeVisible();
  await expect(page.getByRole('heading',{name:/, Asha$/})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const nav=page.getByRole('navigation',{name:'Main navigation'});
  await nav.getByRole('button',{name:'More'}).click();
  await page.getByRole('button',{name:/Review & SMS capture/}).click();
  await expect(page.getByLabel('Bank SMS text')).toBeVisible();
  await nav.getByRole('button',{name:'Insights'}).click();
  await expect(page.getByRole('heading',{name:'Where it went'})).toBeVisible();
  await nav.getByRole('button',{name:'Budgets'}).click();
  await page.screenshot({path:'test-results/mobile-budgets.png',fullPage:true});
});
