import { AccountMismatch, ensureDataOwner } from './account-owner';
import { deviceStore, isPhoneApp } from './client-data';
import type { CommunityHint } from './payees';
import type { SyncState } from './sync';
import { freshState, type SyncIO, type SyncResponse } from './sync-client';

/* Sign-in, sync transport and the community directory, for the web tracker and the phone app.
 * The web tracker talks to its own origin with Better Auth's session cookie. The phone talks to the PaiPai server
 * with a bearer session that the app keeps encrypted (Android Keystore) and signs in through Android's Google
 * account picker, which returns a Google ID token for this Web client ID. */
export const GOOGLE_WEB_CLIENT_ID='281526667892-0o3eokeuisugj1cnl4s1kj5hnjms4qku.apps.googleusercontent.com';
export interface Account {id:string;name:string;email:string;image?:string|null}
/** The server answered 401: the session ended, so the device must sign in again. Its data stays on the device. */
export class SignedOut extends Error {constructor(){super('Signed out. Sign in again to sync.');}}

const ACCOUNT_KEY='paipai-account',HINTS_KEY='paipai-hints',DAY=864e5;
export const apiBase=()=>isPhoneApp()?window.PaisaNative?.apiOrigin?.()||'https://paipai-web.vercel.app':'';
const token=()=>isPhoneApp()?window.PaisaNative?.readAuth?.()||'':'';
const local={
  get<T>(key:string,fallback:T):T{try{const v=localStorage.getItem(key);return v===null?fallback:JSON.parse(v);}catch{return fallback;}},
  set(key:string,value:unknown){try{if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,JSON.stringify(value));}catch{/* Private mode: it is only a cache. */}},
};

async function call(path:string,init:RequestInit={}):Promise<Response>{
  const headers:Record<string,string>={'content-type':'application/json'},t=token();if(t)headers.authorization=`Bearer ${t}`;
  let res:Response;
  try{res=await fetch(apiBase()+path,{...init,headers:{...headers,...init.headers},credentials:isPhoneApp()?'omit':'same-origin'});}
  catch{throw new Error('No connection. Your entries are safe on this device and sync later.');}
  if(res.status===401)throw new SignedOut();
  return res;
}
async function json<T>(res:Response):Promise<T>{
  const body=await res.json().catch(()=>null);
  if(!res.ok)throw new Error(body?.error||body?.message||`The server had a problem (${res.status}). Try again.`);
  return body as T;
}

/** The account last signed in on this device, so its name shows without a connection. */
export const savedAccount=()=>local.get<Account|null>(ACCOUNT_KEY,null);
function forget(){if(isPhoneApp())window.PaisaNative?.clearAuth?.();local.set(ACCOUNT_KEY,null);}

/** Who is signed in, asked from the server. Offline, the saved account stands. */
export async function refreshAccount():Promise<Account|null>{
  if(isPhoneApp()&&!token()){local.set(ACCOUNT_KEY,null);return null;}
  try{
    const r=await json<{user?:Account}|null>(await call('/api/auth/get-session',{method:'GET'}));
    const a=r?.user?{id:r.user.id,name:r.user.name,email:r.user.email,image:r.user.image??null}:null;
    if(a)ensureDataOwner(a.id);
    local.set(ACCOUNT_KEY,a);return a;
  }catch(e){if(e instanceof AccountMismatch){forget();throw e;}if(e instanceof SignedOut){forget();return null;}return savedAccount();}
}

/** Web: goes to Google and comes back signed in (resolves only if it could not leave). Phone: Google's account picker. */
export async function signIn():Promise<Account|null>{
  if(!isPhoneApp()){
    const callbackURL=window.location.pathname==='/app'?'/app':'/';
    const r=await json<{url:string}>(await call('/api/auth/sign-in/social',{method:'POST',body:JSON.stringify({provider:'google',callbackURL,errorCallbackURL:callbackURL+'?signin=failed'})}));
    window.location.assign(r.url);return null;
  }
  const nonce=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
  const idToken=await new Promise<string>((resolve,reject)=>{
    window.paipaiSignIn=text=>{
      delete window.paipaiSignIn;const r=JSON.parse(text) as {idToken?:string;error?:string};
      if(r.idToken)resolve(r.idToken);else reject(new Error(r.error==='cancelled'?'Sign-in cancelled.':r.error||'Google sign-in did not finish.'));
    };
    try{window.PaisaNative!.signInWithGoogle!(GOOGLE_WEB_CLIENT_ID,nonce);}catch(e){delete window.paipaiSignIn;reject(e);}
  });
  const res=await call('/api/auth/sign-in/social',{method:'POST',body:JSON.stringify({provider:'google',idToken:{token:idToken,nonce}})});
  await json(res);
  const session=res.headers.get('set-auth-token');if(!session)throw new Error('Sign-in did not return a session. Try again.');
  window.PaisaNative!.saveAuth!(session);
  return refreshAccount();
}
/** Ends the session. Entries stay on this device; signing in again picks up where sync left off. */
export async function signOut(){try{await call('/api/auth/sign-out',{method:'POST',body:'{}'});}catch{/* Offline: forget it here anyway. */}forget();}
/** Deletes the account and everything stored with it on the server. This device keeps its own copy. */
export async function deleteAccount(){
  const a=savedAccount(),res=await call('/api/auth/delete-user',{method:'POST',body:'{}'});
  const body=await res.json().catch(()=>({}));
  if(!res.ok)throw new Error(/fresh|expired|re-?auth/i.test(`${body.code} ${body.message}`)?'For your safety, sign out, sign in again, then delete.':body.message||'The account could not be deleted. Try again.');
  forget();if(a)local.set(syncKey(a.id),null);
}

const syncKey=(id:string)=>`paipai-sync:${id}`;
/** Sync only the account bound to this device's ledger; a different account must never receive its data. */
export function syncIO(account:Account):SyncIO{
  const check=()=>{ensureDataOwner(account.id);if(savedAccount()?.id!==account.id)throw new SignedOut();};
  return {
    send:async body=>{check();return json<SyncResponse>(await call('/api/sync',{method:'POST',headers:{'x-paipai-account':account.id},body:JSON.stringify(body)}));},
    read:()=>{check();return deviceStore.read();},write:s=>{check();deviceStore.write(s);},
    readState:()=>local.get<SyncState>(syncKey(account.id),freshState()),
    writeState:s=>{localStorage.setItem(syncKey(account.id),JSON.stringify(s));},
  };
}

export const communitySharing=async()=>(await json<{share:boolean}>(await call('/api/community',{method:'GET'}))).share;
export const setCommunitySharing=async(share:boolean)=>(await json<{share:boolean}>(await call('/api/community',{method:'POST',body:JSON.stringify({share})}))).share;
type Cached={hint:CommunityHint|null;at:number};
/** Community suggestions for these UPI IDs. Answers are kept a week, "no suggestion" a day, so each is asked rarely. */
export async function communityHints(vpas:string[],now=Date.now()):Promise<Record<string,CommunityHint>>{
  const cache=local.get<Record<string,Cached>>(HINTS_KEY,{}),fresh=(c?:Cached)=>!!c&&now-c.at<(c.hint?7*DAY:DAY);
  const ask=[...new Set(vpas)].filter(v=>!fresh(cache[v])).slice(0,50);
  if(ask.length){
    const {results}=await json<{results:Record<string,CommunityHint>}>(await call('/api/community/lookup',{method:'POST',body:JSON.stringify({payees:ask})}));
    for(const v of ask)cache[v]={hint:results[v]??null,at:now};
    local.set(HINTS_KEY,cache);
  }
  return Object.fromEntries(vpas.flatMap(v=>cache[v]?.hint?[[v,cache[v].hint!]]:[]));
}
