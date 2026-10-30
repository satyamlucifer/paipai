import { expect, test } from '@playwright/test';

// The web app is installable from its own pages only, and opens offline once it has been loaded.
test('web: the app links its manifest and opens offline after one visit',async({page,context})=>{
  // Context routes also reach requests that pass through the service worker.
  await context.route('**/api/auth/get-session',r=>r.fulfill({json:{session:{id:'s'},user:{id:'u1',name:'Asha Rao',email:'asha@example.com',image:null}}}));
  await context.route('**/api/sync',r=>r.fulfill({json:{cursor:0,more:false,changes:[],rejected:[]}}));
  await context.route('**/api/community**',r=>r.fulfill({json:{share:false,results:{}}}));
  await page.goto('/');
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(0);
  await page.goto('/app');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href','/app.webmanifest');
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  const manifest=await (await page.request.get('/app.webmanifest')).json();
  expect(manifest).toMatchObject({short_name:'PaiPai',start_url:'/',scope:'/',display:'standalone'});
  expect(manifest.icons.map((i:{purpose?:string})=>i.purpose||'any')).toEqual(['any','any','maskable']);
  const nav=page.getByRole('navigation',{name:'Main navigation'});
  await expect(nav).toBeVisible();
  // The worker keeps this page and every build file it names.
  await expect.poll(()=>page.evaluate(async()=>{
    const r=await caches.match('/app');if(!r)return false;
    const files=[...new Set((await r.text()).match(/\/_next\/static\/[^"'\s)\\]+/g)||[])],c=await caches.open('paipai-files-v1');
    for(const f of files)if(!await c.match(f))return false;
    return files.length>0;
  }),{timeout:20000}).toBe(true);
  expect(await page.evaluate(async()=>(await caches.keys()).length)).toBe(2);
  await context.setOffline(true);
  await page.reload();
  await expect(nav).toBeVisible();
  await expect(page.getByRole('heading',{name:'Overview'})).toBeVisible();
  await context.setOffline(false);
});
