import { afterEach, describe, expect, it, vi } from 'vitest';

// Production splits one deployment across two addresses. These rules only exist when NEXT_PUBLIC_APP_URL is set.
async function load(url?:string){
  vi.resetModules();
  if(url)vi.stubEnv('NEXT_PUBLIC_APP_URL',url);else vi.stubEnv('NEXT_PUBLIC_APP_URL','');
  return (await import('../next.config')).default;
}
afterEach(()=>vi.unstubAllEnvs());

describe('address routing',()=>{
  it('serves the tracker at the app address root before the landing page can match',async()=>{
    const config=await load('https://paipai-web.vercel.app');
    const rewrites=await config.rewrites!() as {beforeFiles:unknown[]};
    expect(rewrites.beforeFiles).toEqual([{source:'/',has:[{type:'host',value:'paipai-web.vercel.app'}],destination:'/app'}]);
    expect(await config.redirects!()).toEqual([{source:'/app',missing:[{type:'host',value:'paipai-web.vercel.app'}],destination:'https://paipai-web.vercel.app',permanent:false}]);
  });
  it('adds no host rules locally, so /app works on localhost',async()=>{
    const config=await load();
    expect(((await config.rewrites!()) as {beforeFiles:unknown[]}).beforeFiles).toEqual([]);
    expect(await config.redirects!()).toEqual([]);
  });
});
