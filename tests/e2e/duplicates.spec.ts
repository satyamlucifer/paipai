import { expect, test, type Page } from '@playwright/test';

// A payment typed in twice is offered as a possible duplicate; merging keeps one and the other goes to Recently deleted.
async function signedIn(page:Page){
  await page.route('**/api/auth/get-session',r=>r.fulfill({json:{session:{id:'s'},user:{id:'u1',name:'Asha Rao',email:'asha@example.com',image:null}}}));
  await page.route('**/api/sync',r=>r.fulfill({json:{cursor:0,more:false,changes:[],rejected:[]}}));
  await page.route('**/api/community**',r=>r.fulfill({json:{share:false,results:{}}}));
}

test('desktop: a payment typed in twice is offered as a duplicate and merges into one',async({page})=>{
  await signedIn(page);
  await page.goto('/app');
  const sheet=page.getByRole('dialog'),nav=page.getByRole('navigation',{name:'Main navigation'});
  for(let i=0;i<2;i++){
    await page.getByRole('button',{name:'Add transaction'}).click();
    await sheet.getByLabel('Amount').fill('120');
    await sheet.getByLabel('Description').fill('Tiffin centre');
    if(!await sheet.getByRole('radio',{name:'Grocery',exact:true}).isVisible())await sheet.getByRole('button',{name:/^All \d+ categories$/}).click();
    await sheet.getByRole('radio',{name:'Grocery',exact:true}).click();
    await sheet.getByRole('button',{name:'Save transaction'}).click();
    await expect(sheet).not.toBeVisible();
  }
  await nav.getByRole('button',{name:'Transactions',exact:true}).click();
  await expect(page.getByRole('row',{name:/Tiffin centre/})).toHaveCount(2);
  await page.getByRole('button',{name:/1 possible duplicate/}).click();
  const review=page.getByRole('dialog',{name:'Possible duplicates'});
  await expect(review.getByRole('radio')).toHaveCount(2);
  await page.screenshot({path:'test-results/desktop-duplicates.png'});
  await review.getByRole('button',{name:'Merge'}).click();
  await expect(page.getByRole('button',{name:/possible duplicate/})).toHaveCount(0);
  await expect(page.getByRole('row',{name:/Tiffin centre/})).toHaveCount(1);
  await nav.getByRole('button',{name:'Recently deleted',exact:true}).click();
  await expect(page.getByText('Tiffin centre')).toHaveCount(1);
});
