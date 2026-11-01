import type { Page } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';

/** Serves the built Android UI at its in-app origin. Native storage is mocked per test with localStorage. */
export async function serveBundle(page:Page,options:{firstLaunch?:boolean;onboarding?:boolean}={}){
  if(!options.onboarding)await page.addInitScript(()=>localStorage.setItem('paipai-setup-later','1'));
  if(!options.firstLaunch)await page.addInitScript(()=>localStorage.setItem('paipai-signin-prompted','1'));
  const assets=path.resolve('android/app/src/main/assets');
  await page.route('https://appassets.androidplatform.net/**',async route=>{
    const name=new URL(route.request().url()).pathname.replace(/^\/assets\//,''),file=path.resolve(assets,name);
    if(!file.startsWith(assets+path.sep)){await route.abort();return;}
    await route.fulfill({body:await fs.readFile(file),contentType:name.endsWith('.js')?'application/javascript':name.endsWith('.css')?'text/css':name.endsWith('.json')?'application/json':'text/html'});
  });
  await page.setViewportSize({width:390,height:844});
  return JSON.parse(await fs.readFile(path.join(assets,'empty-snapshot.json'),'utf8')); // What a fresh install starts with.
}
export const appUrl='https://appassets.androidplatform.net/assets/index.html';
