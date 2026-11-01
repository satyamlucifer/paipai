'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChartPie, Check, House, LayoutGrid, Plus, ReceiptText, Target, X } from 'lucide-react';
import { readData, changeData, isPhoneApp, saveExport, chooseBackupFile, replaceData } from '@/lib/client-data';
import { parseBackup, type Snapshot } from '@/lib/mobile-store';
import { defaultPersonal } from '@/lib/personal';
import { reminderSummary } from '@/lib/reminder';
import { istToday, type Transaction } from '@/lib/ledger';
import { draftFor, fromText, type Hints, type Suggestion } from '@/capture/sms';
import { newTransactionId } from '@/lib/transaction-id';
import { minorText } from '@/lib/currency';
import { reportingView } from '@/lib/reporting';
import { MoneyProvider } from './ui/money';
import { Onboarding } from './ui/onboarding';
import { Sheet, goBack, monthName } from './ui/kit';
import { useSms, type SmsState } from './ui/review';
import { ActivityScreen, BudgetsScreen, HomeScreen, InsightsScreen } from './ui/screens';
import { MoreScreen, PageView, type Page } from './ui/more';
import { AddSheet } from './ui/add-sheet';
import { SignInPrompt } from './ui/signin-prompt';
import { LogoMark } from './ui/logo';
import { startWebApp } from './ui/install';
import { useCloud, type Cloud } from './ui/account';
import { DesktopApp, SignInPage, useDesktop } from './desktop/shell';

export type Tab='home'|'activity'|'budgets'|'insights'|'more';
/** Everything a screen needs, passed as one object so screens stay simple. */
export interface Ctx {data:Snapshot;rawData:Snapshot;currency:string;setup:()=>void;month:string;months:string[];setMonth:(m:string)=>void;busy:boolean;error:string;sms:SmsState;cloud:Cloud;
  mutate:(payload:unknown,message:string,undoId?:string)=>Promise<boolean>;edit:(t?:Transaction)=>void;review:(s:Suggestion)=>void;open:(p:Page)=>void;go:(t:Tab)=>void;exportData:(format:'json'|'csv')=>void;restore:()=>void}
const TABS:[Tab,string,typeof House][]=[['home','Home',House],['activity','Activity',ReceiptText],['budgets','Budgets',Target],['insights','Insights',ChartPie],['more','More',LayoutGrid]];
const amountText=(n:number)=>minorText(n,'INR');

function planMonths(data:Snapshot|null){
  const p=data?.personal?.plan||defaultPersonal().plan,months:string[]=[],d=new Date(p.start+'-01T12:00:00Z');
  for(let i=0;i<24;i++){const m=d.toISOString().slice(0,7);if(m>p.end)break;months.push(m);d.setUTCMonth(d.getUTCMonth()+1);}
  return months;
}

export default function Tracker(){
  const [data,setData]=useState<Snapshot|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  // Opened from the payment notification (review), the evening reminder (add) or from Share in Messages (share).
  const [launch]=useState(()=>typeof window!=='undefined'?window.PaisaNative?.launchTarget?.()||'':'');
  const [tab,setTab]=useState<Tab>('home'),[page,setPage]=useState<Page|null>(launch==='review'?'review':null);
  const [shared,setShared]=useState(()=>launch==='share'?window.PaisaNative?.sharedText?.()||'':'');
  const [month,setMonth]=useState(istToday().slice(0,7)),[editing,setEditing]=useState<{t?:Transaction;draft?:Suggestion}|null>(launch==='add'?{}:null);
  const [importing,setImporting]=useState<Snapshot|null>(null),[toast,setToast]=useState<{text:string;undo?:string}|null>(null);
  const [signinPrompt,setSigninPrompt]=useState(()=>{if(!isPhoneApp())return false;try{return !localStorage.getItem('paipai-signin-prompted');}catch{return true;}});
  const [setupRequested,setSetupRequested]=useState(false),[setupLater,setSetupLater]=useState(()=>{try{return typeof localStorage!=='undefined'&&localStorage.getItem('paipai-setup-later')==='1';}catch{return false;}});
  const report=useMemo(()=>data?reportingView(data):null,[data]);
  const missingDates=report?.missing.join(',')||'';
  useEffect(()=>{if(!missingDates)return;let live=true;changeData({action:'ensure-reporting'}).then(d=>{if(live)setData(d);},e=>{if(live)setError((e as Error).message);});return()=>{live=false;};},[missingDates]);
  // Community suggestions for UPI IDs in the SMS inbox, fetched by the cloud hook once you are signed in.
  const [hints,setHints]=useState<Hints>({}),sms=useSms(data,hints);
  const addHints=useCallback((found:Hints)=>setHints(h=>({...h,...found})),[]);
  const cloud=useCloud(data,setData,sms.inbox.ready,addHints),desktop=useDesktop();
  const dismissSignIn=()=>{setSigninPrompt(false);try{localStorage.setItem('paipai-signin-prompted','1');}catch{}};
  useEffect(()=>{let live=true;readData().then(d=>{if(!live)return;setData(d);
    // Back from Google without signing in (web): say so, and tidy the address.
    const u=new URL(window.location.href);if(u.searchParams.get('signin')==='failed'){setError('Google sign-in did not finish. Try again from More → Account & sync.');u.searchParams.delete('signin');window.history.replaceState(null,'',u.pathname+u.search);}
  }).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[]);
  useEffect(()=>{if(!toast)return;const id=setTimeout(()=>setToast(null),5000);return()=>clearTimeout(id);},[toast]);
  useEffect(()=>{
    window.paisaBack=()=>{if(goBack())return true;if(tab!=='home'){setTab('home');return true;}return false;};
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape')goBack();};document.addEventListener('keydown',key);
    return()=>{delete window.paisaBack;document.removeEventListener('keydown',key);};
  },[tab]);
  // A tap on the payment notification opens Review, also when PaiPai is already running.
  useEffect(()=>{window.paipaiOpen=()=>{const target=window.PaisaNative?.launchTarget?.();if(target==='share')setShared(window.PaisaNative?.sharedText?.()||'');else if(target==='add')setEditing({});else setPage('review');};return()=>{delete window.paipaiOpen;};},[]);
  // The web app installs and opens offline (production only, so development never serves a stale copy).
  useEffect(()=>{if(!isPhoneApp()&&process.env.NODE_ENV==='production')startWebApp();},[]);
  // The evening reminder reads this summary on its own, without opening PaiPai.
  useEffect(()=>{if(data)window.PaisaNative?.setReminderSummary?.(JSON.stringify(reminderSummary(data,istToday())));},[data]);
  useEffect(()=>{
    // Back from Google's account picker or a file picker, a second tap meant for that screen can land on the page
    // underneath (People & splits on More, for example). Ignore taps for half a second after the app resumes.
    let quietUntil=0;const resume=()=>{quietUntil=Date.now()+500;},swallow=(e:Event)=>{if(Date.now()<quietUntil){e.preventDefault();e.stopPropagation();}};
    window.addEventListener('paipai-resume',resume);document.addEventListener('click',swallow,true);
    return()=>{window.removeEventListener('paipai-resume',resume);document.removeEventListener('click',swallow,true);};
  },[]);
  const mutate=useCallback(async(payload:unknown,text:string,undo?:string)=>{
    setBusy(true);try{setData(await changeData(payload));setToast({text,undo});setError('');return true;}
    catch(e){setError((e as Error).message);return false;}finally{setBusy(false);}
  },[]);
  const sharedEdit=useMemo(()=>{if(!data||!shared.trim())return null;const s=fromText(shared,data);return {t:draftFor(s,`sms-${s.ids[0]}`),draft:s};},[data,shared]);
  const months=useMemo(()=>Array.from(new Set([istToday().slice(0,7),...planMonths(data),...(data?.transactions.map(t=>t.date.slice(0,7))||[])])).sort().reverse(),[data]);
  const retry=useCallback(async()=>{try{setData(await readData());setError('');}catch(e){setError((e as Error).message);}},[]);
  async function restore(){
    setBusy(true);try{const text=await chooseBackupFile();if(text)setImporting(parseBackup(text));setError('');}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  async function confirmImport(){
    if(!importing)return;
    setBusy(true);try{const d=await replaceData(importing);setData(d);setImporting(null);setToast({text:`Imported ${d.transactions.filter(t=>!t.deleted).length} transactions`});setError('');}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  function exportData(format:'json'|'csv'){
    if(!data)return;
    const cells=(x:unknown)=>`"${String(x??'').replaceAll('"','""')}"`,safe=(x:string)=>/^[=+@\-\t\r]/.test(x)?"'"+x:x;
    const rows=data.transactions.filter(t=>!t.deleted&&t.date.startsWith(month));
    const content=format==='json'?JSON.stringify({...data,version:2,exportedAt:new Date().toISOString()},null,2):
      [['Date','Paid to','What for','Category','Kind','Paid INR','My share INR','Account','One-time','Needs review','Notes','Location','Tags','Workspace','Income stream','Essential','Source','Original amount','Original currency','Exchange rate to INR','Rate date','Rate source','Reporting amount','Reporting currency'],...rows.map(t=>[t.date,safe(t.description),safe(t.item||''),safe(t.category||''),t.kind,amountText(t.amount),amountText(t.share),safe(t.account),t.oneTime,t.needsReview,safe(t.note),safe(t.location||''),safe((t.tags||[]).join('; ')),t.scope||'personal',safe(t.incomeStream||''),t.essential||false,t.source,t.fx?minorText(t.fx.minor,t.fx.currency):amountText(t.amount),t.fx?.currency||'INR',t.fx?.quote.rate||'1',t.fx?.quote.rateDate||t.date,t.fx?.quote.source||'identity',(()=>{const v=report?.snapshot.transactions.find(r=>r.id===t.id);return v?minorText(v.amount,data.preferences?.baseCurrency||'INR'):'';})(),data.preferences?.baseCurrency||'INR'])].map(r=>r.map(cells).join(',')).join('\r\n');
    saveExport(`paipai-${format==='csv'?month:'backup'}.${format}`,format==='json'?'application/json':'text/csv',format==='csv'?'﻿'+content:content);
  }
  if(!data)return <div className="splash"><span className="logo big"><LogoMark size={44} color="#fff"/></span><h1>PaiPai</h1><p>{error||'Opening your money…'}</p><span className="splash-caption">Every rupee, accounted for.</span>
    {error&&<div className="stack"><button className="btn primary" onClick={retry}>Try again</button>{isPhoneApp()&&<button className="btn ghost" disabled={busy} onClick={restore}>Restore backup</button>}</div>}
    {importing&&<ImportSheet incoming={importing} current={null} busy={busy} close={()=>setImporting(null)} confirm={confirmImport}/>}</div>;
  // The web keeps your data in your account, so it asks you to sign in; the phone app also works without one.
  if(!isPhoneApp()&&!cloud.account)return cloud.checked?<SignInPage cloud={cloud}/>:<div className="splash"><span className="logo big"><LogoMark size={44} color="#fff"/></span><h1>PaiPai</h1><p>Opening your money…</p></div>;
  const ctx:Ctx={data:report!.snapshot,rawData:data,currency:data.preferences?.baseCurrency||'INR',setup:()=>setSetupRequested(true),month,months,setMonth,busy,error,sms,cloud,mutate,exportData,restore,
    edit:t=>{setError('');setEditing({t:t?data.transactions.find(row=>row.id===t.id)||t:undefined});},review:s=>{setError('');setEditing({t:draftFor(s,newTransactionId()),draft:s});},
    open:p=>{setError('');setPage(p);window.scrollTo(0,0);},go:t=>{setPage(null);setTab(t);window.scrollTo(0,0);}};
  const pending=sms.inbox.ready.length,active=editing||sharedEdit;
  const closeSetup=()=>{setSetupRequested(false);setSetupLater(true);try{localStorage.setItem('paipai-setup-later','1');}catch{}};
  const needsSetup=setupRequested||(!data.preferences?.onboarding&&!setupLater&&cloud.checked&&!cloud.syncing&&(!cloud.account||cloud.lastSync!==null||!!cloud.error)&&!signinPrompt);
  const missingBanner=report!.missing.length>0&&<div className="banner error" role="alert"><span>Reporting totals are incomplete: historical rates are missing for {report!.missing.length} dates. Original entries are safe.</span><button className="btn ghost sm" disabled={busy} onClick={()=>mutate({action:'ensure-reporting'},'Reporting conversions ready')}>Retry rates</button><button className="btn ghost sm" onClick={()=>ctx.open('currency')}>Currency settings</button></div>;
  const banner=error&&!active&&<div className="banner error" role="alert"><span>{error}</span><button className="icon-btn" aria-label="Dismiss error" onClick={()=>setError('')}><X size={16}/></button></div>;
  const overlays=<>
    {needsSetup&&!active&&<Onboarding ctx={ctx} close={closeSetup}/>}
    {active&&<AddSheet key={active.t?.id||'new'} ctx={ctx} transaction={active.t} draft={active.draft} close={()=>{setEditing(null);setShared('');setError('');}}/>}
    {importing&&<ImportSheet incoming={importing} current={data} busy={busy} close={()=>setImporting(null)} confirm={confirmImport}/>}
    {isPhoneApp()&&cloud.checked&&!cloud.account&&signinPrompt&&<SignInPrompt cloud={cloud} close={dismissSignIn}/>}
    {toast&&<div className="toast" role="status"><Check size={18}/><span>{toast.text}</span>{toast.undo&&<button onClick={()=>{const id=toast.undo!;setToast(null);mutate({action:'restore',id},'Transaction restored');}}>Undo</button>}</div>}</>;
  if(desktop)return <MoneyProvider currency={ctx.currency}><div className="desk">{missingBanner}{banner}<DesktopApp ctx={ctx}/>{overlays}</div></MoneyProvider>;
  return <MoneyProvider currency={ctx.currency}><div className={`app ${!cloud.account?'signed-out':''}`}>
    {!cloud.account&&<aside className="account-strip" aria-label="Account sign-in"><div><strong>Keep your records in your account</strong><small>Phone and web, together</small></div><button className="btn primary" onClick={()=>setSigninPrompt(true)}>Sign in / Sign up</button></aside>}
    {missingBanner}{banner}
    <main className="view" key={page||tab}>{page?<PageView page={page} ctx={ctx} close={()=>setPage(null)}/>
      :tab==='home'?<HomeScreen ctx={ctx}/>:tab==='activity'?<ActivityScreen ctx={ctx}/>:tab==='budgets'?<BudgetsScreen ctx={ctx}/>:tab==='insights'?<InsightsScreen ctx={ctx}/>:<MoreScreen ctx={ctx}/>}</main>
    {(!page||page==='review')&&<button className="fab" aria-label="Add expense" onClick={()=>ctx.edit()}><Plus size={26} strokeWidth={2.4}/></button>}
    <nav className="tabbar" aria-label="Main navigation">{TABS.map(([id,label,Icon])=>{const on=!page&&tab===id;return <button key={id} className={on?'on':''} aria-current={on?'page':undefined} onClick={()=>ctx.go(id)}>
      <span className="tab-icon"><Icon size={22} strokeWidth={on?2.4:2}/>{id==='more'&&pending>0&&<i className="dot-badge">{pending}</i>}</span><span>{label}</span></button>;})}</nav>
    {overlays}
  </div></MoneyProvider>;
}

function ImportSheet({incoming,current,busy,close,confirm}:{incoming:Snapshot;current:Snapshot|null;busy:boolean;close:()=>void;confirm:()=>void}){
  const live=(d:Snapshot)=>d.transactions.filter(t=>!t.deleted),dates=live(incoming).map(t=>t.date).sort(),onPhone=current?live(current).length:0;
  return <Sheet title="Replace this phone’s data?" onClose={close} footer={<div className="btn-row stretch"><button className="btn ghost" autoFocus onClick={close}>Cancel</button><button className="btn primary" disabled={busy} onClick={confirm}>{busy?'Importing…':'Replace data'}</button></div>}>
    <p>The backup has <b>{live(incoming).length} transactions</b>{dates.length?`, ${monthName(dates[0].slice(0,7))} to ${monthName(dates[dates.length-1].slice(0,7))}`:''}, plus budgets, habits, tasks and SMS decisions.</p>
    <p className="muted">{onPhone?`This phone has ${onPhone} transactions. All of them, and anything added only here, will be replaced. Export first if you need a copy.`:current?'This replaces the current budgets, habits, tasks and deleted records too.':'Saved data could not be read. Restoring replaces it with this backup; keep the original file.'}</p></Sheet>;
}
