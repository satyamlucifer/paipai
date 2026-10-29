'use client';
import { useEffect, useMemo, useState } from 'react';
import { Bell, Check, Lock, MessageSquareText, ShieldCheck } from 'lucide-react';
import { buildInbox, defaultCapture, entryFor, fromText, isReady, rescue, type Hints, type RawSms, type Suggestion } from '@/capture/sms';
import { defaultAccounts, istToday } from '@/lib/ledger';
import { isPhoneApp, scanSms, smsStatus, type SmsStatus } from '@/lib/client-data';
import { newTransactionId } from '@/lib/transaction-id';
import type { Snapshot } from '@/lib/mobile-store';
import type { Ctx } from '../tracker';
import { CatIcon, Empty, Section, TxRow, kindLabel, money, shortDate } from './kit';

const categorized=(kind:string)=>['expense','refund','income','savings'].includes(kind);
const when=(ms:number)=>new Date(ms).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});

export interface SmsState {status:SmsStatus;inbox:ReturnType<typeof buildInbox>;error:string;since:string;checkedAt:number|null;found:number}
/** Rescans on open, on resume and after a permission change. The inbox is the source of truth. */
/** `hints` are community suggestions for the UPI IDs in view, once you are signed in. */
export function useSms(data:Snapshot|null,hints:Hints={}):SmsState{
  const [status,setStatus]=useState(smsStatus),[raw,setRaw]=useState<RawSms[]>([]),[error,setError]=useState(''),[tick,setTick]=useState(0),[checkedAt,setCheckedAt]=useState<number|null>(null);
  const since=data?.capture?.since||defaultCapture().since;
  useEffect(()=>{if(!status.supported)return;const refresh=()=>{setStatus(smsStatus());setTick(t=>t+1);};window.paipaiResume=refresh;window.paipaiSmsPermission=refresh;return()=>{delete window.paipaiResume;delete window.paipaiSmsPermission;};},[status.supported]);
  useEffect(()=>{if(!status.granted)return;let live=true;
    scanSms(since).then(list=>{if(live){setRaw(list);setError('');setCheckedAt(Date.now());}},e=>{if(live)setError((e as Error).message);});
    return()=>{live=false;};},[status.granted,since,tick]);
  const inbox=useMemo(()=>data?buildInbox(raw,data,hints):{ready:[],skipped:[]},[raw,data,hints]);
  return {status,inbox,error,since,checkedAt,found:raw.length};
}

function Setup({status}:{status:SmsStatus}){
  const ask=()=>status.blocked?window.PaisaNative?.openAppSettings?.():window.PaisaNative?.requestSms?.();
  return <section className="card setup"><span className="setup-icon"><MessageSquareText size={26}/></span>
    <h2>Track payments automatically</h2><p>PaiPai reads bank and card alerts on this phone and turns them into entries you confirm.</p>
    <ul className="facts"><li><ShieldCheck size={18}/>Only messages from bank-style senders that mention an amount</li><li><Lock size={18}/>SMS text stays on this phone: only the entries you add are kept, and synced if you sign in</li><li><Check size={18}/>Nothing is added until you tap Add</li></ul>
    {status.blocked?<><div className="steps"><h3>Android is blocking SMS access</h3><ol>
      <li>Tap <b>Open App info</b>.</li><li>If SMS says <b>Restricted setting</b>, tap <b>⋮</b> at the top right, then <b>Allow restricted settings</b>, and confirm.</li>
      <li>Open <b>Permissions → SMS → Allow</b>.</li><li>Come back here. Capture starts on its own.</li></ol></div>
      <button className="btn primary block" onClick={()=>window.PaisaNative?.openAppSettings?.()}>Open App info</button>
      <button className="btn ghost block" onClick={()=>window.PaisaNative?.requestSms?.()}>Ask again</button>
      <p className="muted">On vivo, also allow <b>Autostart</b> for PaiPai so new SMS can notify you. If the switch stays grey, installing the app over USB from your Mac avoids Android’s sideloading restriction.</p></>
    :<button className="btn primary block" onClick={ask}>Allow SMS access</button>}
  </section>;
}

/** The permission-free path: you choose which message PaiPai sees. */
function ManualCapture({ctx}:{ctx:Ctx}){
  const [text,setText]=useState('');
  return <section className="card setup"><span className="setup-icon"><MessageSquareText size={26}/></span><h2>Add payments from bank SMS</h2>
    <p>No SMS permission needed. You pick each message, and PaiPai fills in the amount, payee and category for you to check.</p>
    {isPhoneApp()&&<ol className="how"><li>In <b>Messages</b>, long-press a bank alert.</li><li>Tap <b>Share</b>, then <b>PaiPai</b>.</li></ol>}
    <label className="field"><span>{isPhoneApp()?'Or paste a message':'Paste a bank SMS'}</span><textarea aria-label="Bank SMS text" rows={4} maxLength={2000} value={text} onChange={e=>setText(e.target.value)} placeholder="Rs 450.00 debited from A/c XX1234 to…"/></label>
    <button className="btn primary block" disabled={!text.trim()} onClick={()=>{ctx.review(fromText(text,ctx.data));setText('');}}>Read this SMS</button>
    {isPhoneApp()&&<p className="muted">Automatic capture needs SMS access. Android only allows that for apps installed from a store or over USB, so it ships as a separate build.</p>}
  </section>;
}

export function ReviewPage({ctx}:{ctx:Ctx}){
  const {data,sms,busy,mutate}=ctx,{status,inbox}=sms,ready=inbox.ready.filter(isReady),n=inbox.skipped.length;
  const flagged=data.transactions.filter(t=>!t.deleted&&t.needsReview).slice(0,40);
  return <>
    {!status.supported?<ManualCapture ctx={ctx}/>
    :!status.granted?<Setup status={status}/>:<>
      <div className="capture-status"><span className="live-dot"/>Capture on · {sms.found} bank alert{sms.found===1?'':'s'} since {shortDate(sms.since)}{sms.checkedAt?` · checked ${new Date(sms.checkedAt).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'})}`:''}</div>
      {sms.error&&<p className="banner error" role="alert">{sms.error}</p>}
      {!status.notifications&&<button className="banner-card" onClick={()=>window.PaisaNative?.openAppSettings?.()}><span className="cat-icon t-amber"><Bell size={20}/></span><span><strong>Notifications are off</strong><small>Turn them on to hear about new payments.</small></span></button>}
      {ready.length>0&&<button className="btn primary block" disabled={busy} onClick={()=>mutate({action:'capture-accept',items:ready.map(s=>({captureIds:s.ids,masked:s.masked,entry:entryFor(s,newTransactionId())}))},`${ready.length} payments added`)}><Check size={18}/>Add {ready.length} ready</button>}
      <div className="stack">{inbox.ready.map(s=><SmsCard key={`${s.ids.join()}-${s.category}-${s.account}`} s={s} ctx={ctx}/>)}</div>
      {!inbox.ready.length&&<Empty icon={<Check size={26}/>} title="All SMS payments handled" text="New bank and card alerts will appear here."/>}
      {n>0&&<details className="card skipped"><summary>{n} bank message{n===1?'':'s'} skipped</summary>{inbox.skipped.map(({sms:m,reason})=><div className="sms-skip" key={m.id}>
        <p><b>{reason}</b> · {when(m.date)} · {m.address}</p>{reason==='One-time password'?<p className="muted">Text hidden.</p>:<p className="source-note">{m.body}</p>}
        <div className="btn-row">{reason!=='One-time password'&&<button className="btn ghost sm" onClick={()=>ctx.review(rescue(m,data))}>Add anyway</button>}<button className="btn ghost sm" disabled={busy} onClick={()=>mutate({action:'capture-dismiss',captureIds:[m.id]},'Message hidden')}>Hide</button></div></div>)}</details>}
      <label className="field inline"><span>Read messages from</span><input type="date" value={sms.since} max={istToday()} onChange={e=>{if(e.target.value)mutate({action:'capture-settings',since:e.target.value},'Scan date updated');}}/></label>
    </>}
    {data.candidates.length>0&&<Section title="Possible duplicates"><div className="stack">{data.candidates.map(c=><article className="card dup" key={c.transaction.id}><div className="sms-top"><CatIcon category={c.transaction.category} kind={c.transaction.kind}/>
      <div className="sms-title"><strong>{c.transaction.description}</strong><small>{shortDate(c.transaction.date)} · not counted yet</small></div><b className="tx-amt">{money(c.transaction.amount)}</b></div><p className="muted">{c.reason}</p>
      <div className="btn-row"><button className="btn ghost sm" disabled={busy} onClick={()=>mutate({action:'candidate',id:c.transaction.id,decision:'duplicate'},'Kept as one payment')}>Same payment</button><button className="btn ghost sm" disabled={busy} onClick={()=>mutate({action:'candidate',id:c.transaction.id,decision:'separate'},'Added as a separate payment')}>Keep separate</button></div></article>)}</div></Section>}
    {flagged.length>0&&<Section title="Entries to double-check"><div className="card list">{flagged.map(t=><TxRow key={t.id} t={t} onClick={()=>ctx.edit(t)}/>)}</div></Section>}
  </>;
}

function SmsCard({s,ctx}:{s:Suggestion;ctx:Ctx}){
  const {data,busy,mutate}=ctx,[category,setCategory]=useState(s.category||''),[account,setAccount]=useState(s.account);
  const options=data.categories.filter(c=>s.kind==='savings'?c.group==='Savings':s.kind==='income'?c.group==='Income':!['Savings','Income'].includes(c.group));
  const accounts=Array.from(new Set([...defaultAccounts,...data.transactions.map(t=>t.account),s.account]));
  const chosen={...s,category:categorized(s.kind)?category||null:null,account},name=s.description||s.payee||'payment',credit=s.direction==='credit';
  return <article className="card sms-card">
    <div className="sms-top"><CatIcon category={chosen.category} kind={s.kind}/><div className="sms-title"><strong>{s.description||s.payee||'Payee not found'}</strong><small>{s.issuer?`${s.issuer}${s.masked?' '+s.masked:''} · `:''}{when(s.time)} · {kindLabel[s.kind]}{s.person?` · ${s.person}`:''}{s.payeeId.includes('@')?` · ${s.payeeId}`:''}</small></div>
      <b className={`tx-amt ${credit?'in':''}`}>{credit?'+':'−'}{money(s.amount)}</b></div>
    {(s.hint||s.tags.length>0)&&<p className="muted">{s.hint==='memory'?'Remembered from your last payment':s.hint==='community'?`Suggested by ${s.hintUsers} PaiPai users`:''}{s.hint&&s.tags.length?' · ':''}{s.tags.map(t=>'#'+t).join(' ')}</p>}
    {s.match&&<div className="match"><span>Looks like your entry “{s.match.description}” on {shortDate(s.match.date)}</span><button className="btn primary sm" disabled={busy} onClick={()=>mutate({action:'capture-link',captureIds:s.ids,id:s.match!.id},'Linked to your entry')}>Link</button></div>}
    <div className="sms-fields">{categorized(s.kind)&&<label><span>Category</span><select aria-label={`Category for ${name}`} value={category} onChange={e=>setCategory(e.target.value)}>{!category&&<option value="">Choose</option>}{options.map(c=><option key={c.name}>{c.name}</option>)}</select></label>}
      <label><span>{s.kind==='card_payment'&&credit?'Paid from':'Account'}{s.masked?` · ${s.masked}`:''}</span><select aria-label={`Account for ${name}`} value={account} onChange={e=>setAccount(e.target.value)}>{accounts.map(a=><option key={a}>{a}</option>)}</select></label></div>
    <details><summary>Original SMS · {s.sender}{s.ids.length>1?` · ${s.ids.length} messages merged`:''}</summary><p className="source-note">{s.body}</p></details>
    <div className="btn-row"><button className="btn ghost sm" disabled={busy} onClick={()=>mutate({action:'capture-dismiss',captureIds:s.ids},'SMS ignored')}>Ignore</button><button className="btn ghost sm" onClick={()=>ctx.review(chosen)}>Edit</button>
      <button className={`btn sm ${s.match?'ghost':'primary'}`} disabled={busy||categorized(s.kind)&&!category} onClick={()=>mutate({action:'capture-accept',items:[{captureIds:s.ids,masked:s.masked,entry:entryFor(chosen,newTransactionId())}]},'Added from SMS')}>Add</button></div>
  </article>;
}
