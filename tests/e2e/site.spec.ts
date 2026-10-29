import { expect, test } from '@playwright/test';

for(const width of [1440,390]){
  test(`public landing and privacy lead to /app at ${width}px`,async({page})=>{
    await page.setViewportSize({width,height:900});
    const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/api/auth/get-session',r=>r.fulfill({status:200,contentType:'application/json',body:'null'}));
    await page.goto('/');
    await expect(page.getByRole('heading',{level:1,name:'Every rupee, accounted for.'})).toBeVisible();
    await expect(page.getByRole('link',{name:'Open the web app',exact:true}).first()).toHaveAttribute('href','/app');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole('link',{name:'Read the privacy policy'}).click();
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page.getByRole('heading',{level:1,name:'Privacy policy'})).toBeVisible();
    await expect(page.getByText('The message text stays on your device.',{exact:false})).toBeVisible();
    await expect(page.getByRole('link',{name:'satyamrajarya@gmail.com',exact:true}).first()).toHaveAttribute('href','mailto:satyamrajarya@gmail.com');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole('link',{name:'Open web app',exact:true}).click();
    await expect(page).toHaveURL(/\/app$/);
    await expect(page.getByRole('button',{name:'Continue with Google'})).toBeVisible();
    await page.getByRole('link',{name:'PaiPai',exact:true}).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading',{level:1,name:'Every rupee, accounted for.'})).toBeVisible();
    expect(errors).toEqual([]);
    const shot=page.getByRole('img',{name:'Home: Today and this month at a glance'});
    await shot.scrollIntoViewIfNeeded();
    await expect.poll(()=>shot.evaluate(img=>(img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await page.getByRole('link',{name:'Delete account',exact:true}).click();
    await expect(page).toHaveURL(/\/delete-account$/);
    await expect(page.getByRole('heading',{level:1,name:'Delete your PaiPai account'})).toBeVisible();
    await expect(page.getByRole('link',{name:'satyamrajarya@gmail.com',exact:true})).toHaveAttribute('href',/subject=PaiPai/);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole('link',{name:'PaiPai home',exact:true}).first().click();
    await page.screenshot({path:`test-results/site-${width}.png`,fullPage:true});
  });
}
