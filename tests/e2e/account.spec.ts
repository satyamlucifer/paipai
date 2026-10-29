import { expect, test, type Route } from '@playwright/test';
import { appUrl, serveBundle } from './bundle';

// Sign-in and sync wiring. The phone test fakes Google's account sheet and the PaiPai server; the real server is
// covered by tests/server.test.ts and tests/sync-client.test.ts, and real Google sign-in needs a person.
const API='https://paipai-web.vercel.app',CLIENT_ID='281526667892-0o3eokeuisugj1cnl4s1kj5hnjms4qku.apps.googleusercontent.com';
const cors={'access-control-allow-origin':'https://appassets.androidplatform.net','access-control-allow-headers':'authorization, content-type, x-paipai-account','access-control-allow-methods':'GET, POST, OPTIONS','access-control-expose-headers':'set-auth-token'};
const user={id:'u1',name:'Asha Rao',email:'asha@example.com',image:null};

test('phone: Google sign-in, sync after a change, community opt-in and sign-out',async({page})=>{
  const empty=await serveBundle(page),seen:{path:string;body:Record<string,unknown>;auth:string}[]=[];
  let sharing=false;
  await page.route(`${API}/**`,async(route:Route)=>{
    const r=route.request(),path=new URL(r.url()).pathname,auth=r.headers().authorization||'',body=r.postDataJSON?.()??{};
    if(r.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
    seen.push({path,body,auth});
    const reply=(json:unknown,headers:Record<string,string>={})=>route.fulfill({status:200,contentType:'application/json',headers:{...cors,...headers},body:JSON.stringify(json)});
    if(path==='/api/auth/sign-in/social')return reply({redirect:false,token:'s1',user},{'set-auth-token':'session-1'});
    if(path==='/api/auth/get-session')return reply(auth==='Bearer session-1'?{session:{id:'x'},user}:null);
    if(path==='/api/sync')return reply({cursor:seen.length,more:false,changes:[],rejected:[]});
    if(path==='/api/community'){if(r.method()==='POST')sharing=!!body.share;return reply({share:sharing});}
    if(path==='/api/auth/sign-out')return reply({success:true});
    return route.fulfill({status:404,headers:cors});
  });
  await page.addInitScript(initial=>{
    window.PaisaNative={readSnapshot:()=>localStorage.getItem('ledger')||JSON.stringify(initial),writeSnapshot:data=>{localStorage.setItem('ledger',data);return '{"ok":true}';},
      exportFile:()=>{},importFile:()=>{},backupStatus:()=>'{"enabled":true,"lastSuccess":"2026-10-28T10:00:00Z"}',chooseBackupFolder:()=>{},launchTarget:()=>'',openAppSettings:()=>{},
      smsStatus:()=>JSON.stringify({available:false,granted:false,asked:false,notifications:true,version:'0.6.0'}),
      apiOrigin:()=>'https://paipai-web.vercel.app',readAuth:()=>localStorage.getItem('auth')||'',saveAuth:t=>localStorage.setItem('auth',t),clearAuth:()=>localStorage.removeItem('auth'),
      // Google's account sheet: remembers what the page asked for and answers with an ID token.
      signInWithGoogle:(clientId,nonce)=>{localStorage.setItem('asked',JSON.stringify({clientId,nonce}));setTimeout(()=>window.paipaiSignIn?.(JSON.stringify({idToken:'google-id-token'})));}};
  },empty);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  const nav=page.getByRole('navigation',{name:'Main navigation'});
  await page.goto(appUrl);
  await nav.getByRole('button',{name:'More'}).click();
  await page.getByRole('button',{name:/Account & sync/}).click();
  await page.getByRole('button',{name:'Sign in with Google'}).click();
  await expect(page.getByText('Asha Rao',{exact:true})).toBeVisible();
  await expect(page.getByText(/Synced just now/)).toBeVisible();
  const asked=await page.evaluate(()=>JSON.parse(localStorage.getItem('asked')!));
  expect(asked.clientId).toBe(CLIENT_ID);
  expect(seen.find(s=>s.path==='/api/auth/sign-in/social')?.body).toEqual({provider:'google',idToken:{token:'google-id-token',nonce:asked.nonce}});
  expect(seen.filter(s=>s.path==='/api/sync').every(s=>s.auth==='Bearer session-1')).toBe(true);
  // Opting in to the community directory.
  await page.getByLabel('Help others categorise payments').check();
  await expect.poll(()=>sharing).toBe(true);
  await expect(page.getByLabel('Help others categorise payments')).toBeChecked();
  await page.screenshot({path:'test-results/paipai-account.png',fullPage:true});
  // A new entry goes up a few seconds later.
  await nav.getByRole('button',{name:'Home'}).click();
  await expect(page.getByRole('heading',{name:/, Asha$/})).toBeVisible();
  const sheet=page.getByRole('dialog');
  await page.getByRole('button',{name:'Add expense'}).click();
  for(const key of ['4','5'])await sheet.getByRole('button',{name:key,exact:true}).click();
  await sheet.getByLabel('Description').fill('Chai');
  await sheet.getByRole('button',{name:'Save transaction'}).click();
  await expect.poll(()=>seen.filter(s=>s.path==='/api/sync').some(s=>(s.body.changes as {kind:string}[]).some(c=>c.kind==='tx')),{timeout:10_000}).toBe(true);
  // Signing out forgets the session but keeps the entry on the phone.
  await nav.getByRole('button',{name:'More'}).click();
  await page.getByRole('button',{name:/Asha Rao/}).click();
  await page.getByRole('button',{name:'Sign out'}).click();
  await expect(page.getByRole('button',{name:'Sign in with Google'})).toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem('auth'))).toBeNull();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('ledger')!).transactions.length)).toBe(1);
  expect(errors).toEqual([]);
});

test('web: Continue with Google goes to Google with PaiPai’s own sign-in request',async({page})=>{
  let asked:Record<string,unknown>|null=null;
  await page.route('**/api/auth/get-session',route=>route.fulfill({status:200,contentType:'application/json',body:'null'}));
  await page.route('**/api/auth/sign-in/social',route=>{asked=route.request().postDataJSON();return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({url:'https://accounts.google.com/o/oauth2/v2/auth?client_id=test',redirect:true})});});
  await page.route('https://accounts.google.com/**',route=>route.fulfill({status:200,contentType:'text/html',body:'<title>Google</title>Choose an account'}));
  await page.goto('/app');
  await page.getByRole('button',{name:'Continue with Google'}).click();
  await expect(page).toHaveURL(/^https:\/\/accounts\.google\.com\//);
  expect(asked).toEqual({provider:'google',callbackURL:'/app',errorCallbackURL:'/app?signin=failed'});
});
