// PaiPai's service worker: opens the web app without a connection. Your entries already live in this browser
// (localStorage), so only the app itself is cached: its page and its build files. Nothing under /api is ever cached.
const PAGES='paipai-pages-v1',FILES='paipai-files-v1',KEEP_FILES=300;
const APP=new Set(['/','/app']); // the tracker; other pages (the landing, privacy) go straight to the network

/** Saves the app page and every build file it names, so the next launch works offline. */
async function keep(path,page){
  if(!page.ok||page.redirected||page.type==='opaqueredirect')return;
  const html=await page.clone().text(),files=[...new Set(html.match(/\/_next\/static\/[^"'\s)\\]+/g)||[])];
  await (await caches.open(PAGES)).put(path,page);
  const cache=await caches.open(FILES);
  for(const f of files)if(!await cache.match(f))await cache.add(f).catch(()=>{});
}

self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const name of await caches.keys())if(![PAGES,FILES].includes(name))await caches.delete(name);
    await self.clients.claim();
  })());
});
// The page that registered this worker loaded before it was running, so it asks for itself to be kept.
self.addEventListener('message',event=>{
  const path=event.data&&event.data.keep;
  if(APP.has(path))event.waitUntil(fetch(path,{cache:'no-store'}).then(page=>keep(path,page)).catch(()=>{}));
});

self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==location.origin||url.pathname.startsWith('/api/'))return;
  if(req.mode==='navigate'){
    if(!APP.has(url.pathname))return;
    // Network first, so a new release shows at once; the last copy when offline.
    event.respondWith((async()=>{
      try{const fresh=await fetch(req);event.waitUntil(keep(url.pathname,fresh.clone()).catch(()=>{}));return fresh;}
      catch{return (await caches.match(url.pathname,{cacheName:PAGES}))||Response.error();}
    })());
    return;
  }
  if(url.pathname.startsWith('/_next/static/')||url.pathname.startsWith('/icons/')){
    // Build files never change under the same name: cache first, keeping the newest few hundred.
    event.respondWith((async()=>{
      const cache=await caches.open(FILES),hit=await cache.match(req);
      if(hit)return hit;
      const res=await fetch(req);
      if(res.ok){
        await cache.put(req,res.clone());
        const keys=await cache.keys();
        for(const old of keys.slice(0,Math.max(0,keys.length-KEEP_FILES)))await cache.delete(old);
      }
      return res;
    })());
  }
});
