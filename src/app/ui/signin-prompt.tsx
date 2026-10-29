'use client';
import { useState } from 'react';
import { Cloud, ShieldCheck, RefreshCw } from 'lucide-react';
import type { Cloud as AccountCloud } from './account';
import { Sheet } from './kit';
import { LogoMark } from './logo';

export function SignInPrompt({cloud,close}:{cloud:AccountCloud;close:()=>void}){
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  return <Sheet title="Welcome to PaiPai" onClose={close} footer={<div className="stack"><button className="btn primary block" disabled={busy} onClick={async()=>{setBusy(true);setError('');try{await cloud.signIn();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>{busy?'Signing in…':'Sign in / create account with Google'}</button><button className="btn ghost block" disabled={busy} onClick={close}>Continue offline</button></div>}>
    <span className="logo big"><LogoMark size={40} color="#fff"/></span><p>One account for your phone and the web. Signing in for the first time creates your PaiPai account.</p>
    <ul className="signin-benefits"><li><Cloud size={20}/>Keep a synced copy of your entries, budgets and habits.</li><li><RefreshCw size={20}/>Pick up where you left off on another device.</li><li><ShieldCheck size={20}/>SMS text stays on this phone. You choose what to save.</li></ul>
    <p className="muted">You can track offline and sign in later from any screen. Local recovery copies are still recommended.</p>{error&&<p className="form-error" role="alert">{error}</p>}
  </Sheet>;
}
