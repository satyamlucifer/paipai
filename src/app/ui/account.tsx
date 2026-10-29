'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Cloud as CloudIcon, LogOut, RefreshCw, ShieldCheck, Trash2, Users } from 'lucide-react';
import type { Suggestion } from '@/capture/sms';
import { communityHints, communitySharing, deleteAccount, refreshAccount, savedAccount, setCommunitySharing, signIn, signOut, SignedOut, syncIO, type Account } from '@/lib/account';
import { readData } from '@/lib/client-data';
import type { Snapshot } from '@/lib/mobile-store';
import { isVpa, type CommunityHint } from '@/lib/payees';
import { pendingCount, syncOnce } from '@/lib/sync-client';
import type { Ctx } from '../tracker';
import { Sheet, Toggle } from './kit';

export interface Cloud {account:Account|null;/** The server has answered who is signed in (or the device is offline). */checked:boolean;syncing:boolean;lastSync:number|null;error:string;pending:number;
  signIn:()=>Promise<void>;signOut:()=>Promise<void>;deleteAccount:()=>Promise<void>;syncNow:()=>Promise<void>}
const lastKey=(id:string)=>`paipai-last-sync:${id}`;
const readLast=(a:Account|null)=>{try{return a?Number(localStorage.getItem(lastKey(a.id)))||null:null;}catch{return null;}};

/** Keeps this device in step with the signed-in account: on open, a few seconds after each change, and when the
 *  app comes back to the foreground or the connection returns. Also fetches community hints for unknown UPI IDs. */
export function useCloud(data:Snapshot|null,setData:(d:Snapshot)=>void,inbox:Suggestion[],onHints:(found:Record<string,CommunityHint>)=>void):Cloud{
  // The saved account shows at once (also offline); the server confirms it a moment later.
  const [account,setAccount]=useState<Account|null>(savedAccount),[syncing,setSyncing]=useState(false),[lastSync,setLastSync]=useState(()=>readLast(savedAccount()));
  const [error,setError]=useState(''),[pending,setPending]=useState(0),[checked,setChecked]=useState(false);
  const current=useRef(account),running=useRef<Promise<void>|null>(null),asked=useRef(new Set<string>());
  const adopt=useCallback((a:Account|null)=>{current.current=a;setAccount(a);setLastSync(readLast(a));},[]);

  const syncNow=useCallback(async()=>{
    const a=current.current;if(!a)return;
    if(running.current)return running.current;
    running.current=(async()=>{
      setSyncing(true);
      try{await syncOnce(syncIO(a));const at=Date.now();try{localStorage.setItem(lastKey(a.id),String(at));}catch{}setLastSync(at);setError('');setData(await readData());}
      catch(e){if(e instanceof SignedOut)adopt(null);setError((e as Error).message);}
      finally{setSyncing(false);try{setPending(pendingCount(syncIO(a)));}catch{}running.current=null;}
    })();
    return running.current;
  },[setData,adopt]);

  useEffect(()=>{refreshAccount().then(a=>{adopt(a);setChecked(true);if(a)syncNow();},e=>{adopt(null);setError((e as Error).message);setChecked(true);});},[adopt,syncNow]);
  // A change waits a few seconds, so a burst of edits goes up as one sync.
  useEffect(()=>{
    if(!account||!data)return;
    const id=setTimeout(()=>{try{const n=pendingCount(syncIO(account));setPending(n);if(n)syncNow();}catch{}},3000);
    return()=>clearTimeout(id);
  },[data,account,syncNow]);
  useEffect(()=>{
    const back=()=>{if(document.visibilityState!=='hidden'&&Date.now()-(readLast(current.current)||0)>30_000)syncNow();};
    window.addEventListener('paipai-resume',back);window.addEventListener('online',back);document.addEventListener('visibilitychange',back);
    return()=>{window.removeEventListener('paipai-resume',back);window.removeEventListener('online',back);document.removeEventListener('visibilitychange',back);};
  },[syncNow]);
  useEffect(()=>{
    if(!account)return;
    const ask=inbox.filter(s=>!s.hint&&isVpa(s.payeeId)&&!asked.current.has(s.payeeId)).map(s=>s.payeeId);
    if(!ask.length)return;
    ask.forEach(v=>asked.current.add(v));
    communityHints(ask).then(found=>{if(Object.keys(found).length)onHints(found);},()=>{/* Offline: suggestions are optional. */});
  },[inbox,account,onHints]);

  return {account,checked,syncing,lastSync,error,pending,syncNow,
    signIn:async()=>{const a=await signIn();if(a){adopt(a);await syncNow();}},
    signOut:async()=>{await running.current;await signOut();adopt(null);setError('');},
    deleteAccount:async()=>{await running.current;await deleteAccount();adopt(null);setError('');}};
}

export const ago=(at:number|null)=>{
  if(!at)return 'never';const s=Math.round((Date.now()-at)/1000);
  return s<45?'just now':s<3600?`${Math.round(s/60)} min ago`:s<86400?`${Math.round(s/3600)} h ago`:new Date(at).toLocaleDateString('en-IN',{day:'numeric',month:'short'});
};
export const syncLine=(c:Cloud)=>c.syncing?'Syncing…':c.error?'Not synced':c.pending?`${c.pending} change${c.pending===1?'':'s'} waiting`:`Synced ${ago(c.lastSync)}`;

export function AccountPage({ctx}:{ctx:Ctx}){
  const {cloud}=ctx,[busy,setBusy]=useState(false),[problem,setProblem]=useState(''),[sharing,setSharing]=useState<boolean|null|undefined>(undefined),[confirm,setConfirm]=useState(false);
  useEffect(()=>{if(cloud.account)communitySharing().then(setSharing,()=>setSharing(null));},[cloud.account]);
  const run=async(work:()=>Promise<unknown>)=>{setBusy(true);setProblem('');try{await work();return true;}catch(e){setProblem((e as Error).message);return false;}finally{setBusy(false);}};
  const a=cloud.account;
  if(!a)return <section className="card setup"><span className="setup-icon"><CloudIcon size={26}/></span><h2>Back up and sync</h2>
    <p>Sign in with Google to keep your entries safe in your own account and use them on your phone and on the web.</p>
    <ul className="facts"><li><ShieldCheck size={18}/>Your entries, categories and settings sync. SMS text never leaves this device.</li>
      <li><Users size={18}/>Your account is private to you. Delete it, and everything in it, any time.</li></ul>
    {problem&&<p className="form-error" role="alert">{problem}</p>}
    <button className="btn primary block" disabled={busy} onClick={()=>run(cloud.signIn)}>{busy?'Signing in…':'Sign in with Google'}</button></section>;
  return <div className="stack">
    <section className="card profile"><span className="avatar">{(a.name||a.email)[0]?.toUpperCase()}</span><div><strong>{a.name}</strong><small>{a.email}</small></div></section>
    <section className="card"><div className="sync-line"><RefreshCw size={18} className={cloud.syncing?'spin':''}/><span><strong>{syncLine(cloud)}</strong>
      <small>{cloud.error||'Changes go up a few seconds after you make them, and come down when the app opens.'}</small></span></div>
      <button className="btn ghost block" disabled={cloud.syncing} onClick={()=>cloud.syncNow()}>Sync now</button></section>
    <section className="card"><Toggle label="Help others categorise payments" checked={!!sharing} disabled={typeof sharing!=='boolean'||busy} onChange={v=>{setSharing(v);run(async()=>setSharing(await setCommunitySharing(v))).then(ok=>{if(!ok)setSharing(!v);});}}
      sub="Shares only the category and tags of UPI IDs you pay. Never amounts, names or notes. A suggestion appears only when 5 people agree."/>
      {sharing===null&&<p className="muted">Connect to the internet to change this.</p>}</section>
    {problem&&<p className="form-error" role="alert">{problem}</p>}
    <div className="btn-row stretch"><button className="btn ghost" disabled={busy} onClick={()=>run(cloud.signOut)}><LogOut size={18}/>Sign out</button>
      <button className="btn ghost danger" disabled={busy} onClick={()=>setConfirm(true)}><Trash2 size={18}/>Delete account</button></div>
    <p className="foot-note">Signing out keeps your entries on this device.</p>
    {confirm&&<Sheet title="Delete your PaiPai account?" onClose={()=>setConfirm(false)} footer={<div className="btn-row stretch"><button className="btn ghost" autoFocus onClick={()=>setConfirm(false)}>Cancel</button>
      <button className="btn primary danger" disabled={busy} onClick={async()=>{if(await run(cloud.deleteAccount))setConfirm(false);}}>{busy?'Deleting…':'Delete account'}</button></div>}>
      {problem&&<p className="form-error" role="alert">{problem}</p>}
      <p>This deletes your account and everything synced to it, on every device you sign in with. Community votes you shared are deleted too.</p>
      <p className="muted">The entries on this device stay here. Export a backup first if you want a copy elsewhere.</p></Sheet>}
  </div>;
}
