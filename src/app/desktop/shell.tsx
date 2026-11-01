'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Briefcase, ChartPie, Landmark, ChevronLeft, ChevronRight, Footprints, FolderLock, LayoutDashboard, Lock, MessageSquareText, PiggyBank, Plus, ReceiptText, RefreshCw, Repeat, Search, ShieldCheck, Tag, Target, Trash2, UserRound, Users, type LucideIcon } from 'lucide-react';
import { isPhoneApp } from '@/lib/client-data';
import type { Ctx } from '../tracker';
import { syncLine, type Cloud } from '../ui/account';
import { monthName } from '../ui/kit';
import { LogoMark } from '../ui/logo';
import { PAGE_TITLES, PageBody, type Page } from '../ui/more';
import { Budgets, Insights, Overview, Transactions, type TxFilter } from './views';

/* The web tracker on a laptop or desktop: a sidebar app with a dashboard and tables. Phones and narrow windows keep
 * the phone layout; the Android app never uses this. */
const WIDE='(min-width: 1024px)';
// The layout switches only once a new width has held for a moment: print previews and full-page screenshots can report a
// 1px-wide window for an instant, and switching layouts then would close the page you were on.
let wide:boolean|null=null;
const subscribe=(change:()=>void)=>{
  const q=window.matchMedia(WIDE);let timer:ReturnType<typeof setTimeout>|undefined;
  const settle=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(wide!==q.matches){wide=q.matches;change();}},250);};
  q.addEventListener('change',settle);return()=>{clearTimeout(timer);q.removeEventListener('change',settle);};
};
const isWide=()=>{if(wide===null)wide=window.matchMedia(WIDE).matches;return !isPhoneApp()&&wide;};
export const useDesktop=()=>useSyncExternalStore(subscribe,isWide,()=>false);

export type Section='overview'|'transactions'|'budgets'|'insights'|Page;
type Item=[Section,string,LucideIcon];
const NAV:[string,Item[]][]=[
  ['',[['overview','Overview',LayoutDashboard],['transactions','Transactions',ReceiptText],['budgets','Budgets',Target],['insights','Insights',ChartPie]]],
  ['Money',[['people','People & splits',Users],['income','Income & business',Briefcase],['plan','Savings plan',PiggyBank],['recurring','Repeating payments',Repeat],['portfolio','Portfolio',Landmark],['categories','Categories',Tag],['habits','Habits & tasks',Footprints],['review','Bank SMS',MessageSquareText],['statement','Import statement',ReceiptText]]],
  ['Settings',[['currency','Currency & setup',Landmark],['converter','Converter',Landmark],['account','Account & sync',UserRound],['backup','Backup & export',FolderLock],['deleted','Recently deleted',Trash2],['privacy','Privacy',Lock]]],
];
const TITLES:Record<Section,string>={overview:'Overview',transactions:'Transactions',budgets:'Budgets',insights:'Insights',...PAGE_TITLES,review:'Bank SMS',backup:'Backup & export'};
const MONTHLY=new Set<Section>(['overview','transactions','budgets','insights','people','income']);

export function DesktopApp({ctx}:{ctx:Ctx}){
  const [section,setSection]=useState<Section>(()=>{const h=window.location.hash.slice(1);return h in TITLES?h as Section:'overview';}),[query,setQuery]=useState(''),[filter,setFilter]=useState<TxFilter>({}),search=useRef<HTMLInputElement>(null);
  const go=(s:Section)=>{setSection(s);window.history.replaceState(null,'',s==='overview'?window.location.pathname+window.location.search:`#${s}`);window.scrollTo(0,0);};
  // Screens written for the phone navigate with open/go; here those choose a sidebar section.
  const dctx:Ctx={...ctx,open:p=>go(p),go:t=>go(t==='home'?'overview':t==='activity'?'transactions':t==='more'?'account':t)};
  const show=(f:TxFilter)=>{setFilter(f);setQuery('');go('transactions');};
  const {edit}=ctx;
  useEffect(()=>{
    // N adds a transaction and / searches, unless you are typing or a panel is open.
    const onKey=(e:KeyboardEvent)=>{
      const el=e.target as HTMLElement;
      if(e.metaKey||e.ctrlKey||e.altKey||/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)||el.isContentEditable||document.querySelector('.sheet'))return;
      if(e.key==='n'){e.preventDefault();edit();}else if(e.key==='/'){e.preventDefault();search.current?.focus();}
    };
    document.addEventListener('keydown',onKey);return()=>document.removeEventListener('keydown',onKey);
  },[edit]);
  const i=ctx.months.indexOf(ctx.month),pending=ctx.sms.inbox.ready.length,a=ctx.cloud.account;
  return <div className="desk-shell">
    <aside className="side">
      <div className="side-brand"><span className="logo"><LogoMark size={22} color="#fff"/></span>PaiPai</div>
      <nav aria-label="Main navigation">{NAV.map(([label,items])=><div key={label||'main'} className="side-group">{label&&<p className="side-label">{label}</p>}
        {items.map(([id,name,Icon])=><button key={id} className={section===id?'on':''} aria-current={section===id?'page':undefined} onClick={()=>{if(id==='transactions')setFilter({});go(id);}}>
          <Icon size={18}/><span>{name}</span>{id==='review'&&pending>0&&<i className="count">{pending}</i>}</button>)}</div>)}</nav>
      <button className="side-profile" onClick={()=>go('account')}><span className="avatar sm">{a?(a.name||a.email)[0]?.toUpperCase():'₹'}</span>
        <span className="row-main"><strong>{a?.name||'Account'}</strong><small>{a?.email||'Not signed in'}</small></span></button>
    </aside>
    <div className="desk-main">
      <header className="topbar">
        <h1>{TITLES[section]}</h1>
        {MONTHLY.has(section)&&<div className="month-switch"><button className="icon-btn" aria-label="Previous month" disabled={i<0||i>=ctx.months.length-1} onClick={()=>ctx.setMonth(ctx.months[i+1])}><ChevronLeft size={18}/></button>
          <span>{monthName(ctx.month)}</span><button className="icon-btn" aria-label="Next month" disabled={i<=0} onClick={()=>ctx.setMonth(ctx.months[i-1])}><ChevronRight size={18}/></button></div>}
        <span className="grow"/>
        <label className="search-field"><Search size={16}/><input ref={search} aria-label="Search transactions" placeholder="Search transactions" value={query}
          onChange={e=>{setQuery(e.target.value);if(section!=='transactions'){setFilter({});setSection('transactions');}}}/><kbd>/</kbd></label>
        <SyncPill cloud={ctx.cloud} onClick={()=>go('account')}/>
        <button className="btn primary" onClick={()=>ctx.edit()}><Plus size={18}/>Add transaction</button>
      </header>
      <main className="desk-content" key={section}>
        {section==='overview'?<Overview ctx={dctx} show={show}/>
        :section==='transactions'?<Transactions key={filter.category||'all'} ctx={dctx} query={query} setQuery={setQuery} filter={filter}/>
        :section==='budgets'?<Budgets ctx={dctx}/>
        :section==='insights'?<Insights ctx={dctx}/>
        :<div className="page-body"><PageBody page={section} ctx={dctx}/></div>}
      </main>
    </div>
  </div>;
}

function SyncPill({cloud,onClick}:{cloud:Cloud;onClick:()=>void}){
  const state=cloud.syncing?'syncing':cloud.error?'error':cloud.pending?'pending':'ok';
  return <button className={`sync-pill ${state}`} onClick={onClick} title={cloud.error||undefined}>{cloud.syncing?<RefreshCw size={14} className="spin"/>:<i className="dot"/>}{syncLine(cloud)}</button>;
}

const GoogleMark=()=><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>;

/** The web tracker's front door: your data lives in your account, so the web asks you to sign in first. */
export function SignInPage({cloud}:{cloud:Cloud}){
  const [busy,setBusy]=useState(false),[problem,setProblem]=useState('');
  return <div className="signin">
    {/* Full navigation crosses the app/site root layouts. */}
    {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
    <section className="signin-hero"><a className="side-brand" href="/"><span className="logo"><LogoMark size={22} color="#fff"/></span>PaiPai</a>
      <h1>Every rupee, accounted for.</h1>
      <p>Budgets, bank SMS capture, shared expenses and clear insights for your money, on your phone and on the web.</p>
      <ul><li><ShieldCheck size={18}/>Private to your Google account. Delete it, and everything in it, any time.</li>
        <li><MessageSquareText size={18}/>Bank SMS are read on your phone. Their text never leaves it.</li>
        <li><RefreshCw size={18}/>Your phone and the web stay in sync.</li></ul></section>
    <section className="signin-card card"><h2>Sign in to PaiPai</h2><p className="muted">Use your Google account. Signing in the first time creates your PaiPai account.</p>
      {(problem||cloud.error)&&<p className="form-error" role="alert">{problem||cloud.error}</p>}
      <button className="btn google block" disabled={busy} onClick={async()=>{setBusy(true);setProblem('');try{await cloud.signIn();}catch(e){setProblem((e as Error).message);}finally{setBusy(false);}}}>
        <GoogleMark/>{busy?'Opening Google…':'Continue with Google'}</button>
      <p className="fine">PaiPai asks Google only for your name, email address and profile photo.</p></section>
  </div>;
}
