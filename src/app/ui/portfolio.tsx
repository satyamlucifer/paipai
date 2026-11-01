'use client';
import { useEffect, useMemo, useState } from 'react';
import { ChartCandlestick, ChartLine, ChevronRight, CircleCheck, FileUp, Landmark, LoaderCircle, Plus } from 'lucide-react';
import type { FundPrice } from '@/lib/amfi';
import { parseCas, shortName, type CasStatement } from '@/imports/cas';
import { fetchFunds, savedPrices } from '@/lib/funds-api';
import { readPdf } from '@/lib/pdf';
import { istToday } from '@/lib/ledger';
import { ASSET_KINDS, ASSET_LABELS, portfolioTotals, type Asset, type AssetKind, type Fund, type Holding, type Portfolio } from '@/lib/portfolio';
import type { Ctx } from '../tracker';
import { Empty, Section, Sheet, money, short, shortDate } from './kit';

const navText=(nav:number)=>`₹${(nav/10000).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:4})}`;
const unitsText=(units:number)=>(units/1000).toLocaleString('en-IN',{maximumFractionDigits:3});

/** Prices for the funds held: the last ones this device saw at once, then the day's from the server. */
function usePrices(codes:string){
  const [prices,setPrices]=useState<Record<string,FundPrice>>(savedPrices),[offline,setOffline]=useState(false);
  useEffect(()=>{
    if(!codes)return;let live=true;
    fetchFunds({codes:codes.split(',')}).then(list=>{if(live){setPrices(old=>({...old,...Object.fromEntries(list.map(f=>[f.code,f]))}));setOffline(false);}},()=>{if(live)setOffline(true);});
    return()=>{live=false;};
  },[codes]);
  return {prices,offline};
}
const codesOf=(p?:Portfolio)=>[...new Set([...(p?.funds||[]).map(f=>f.code),...(p?.holdings||[]).flatMap(h=>h.code?[h.code]:[])])].sort().join(',');

/** Net worth at a glance on Home and the desktop overview, once you hold something. Opens Portfolio. */
export function NetWorthCard({ctx}:{ctx:Ctx}){
  const p=ctx.data.portfolio,{prices}=usePrices(codesOf(p));
  if(!p||!p.funds.length&&!p.assets.length&&!p.holdings?.length)return null;
  const t=portfolioTotals(p,prices);
  return <button className="card networth" onClick={()=>ctx.open('portfolio')}><span className="cat-icon t-blue" aria-hidden="true"><Landmark size={20}/></span>
    <span className="row-main"><small>{t.missing?'Known asset value (INR)':'Tracked assets (INR)'}</small><strong className="tabular">{money(t.total)}</strong>
      <small>Mutual funds {short(t.fundsTotal+t.casFundsTotal)}{t.sharesTotal?` · Shares ${short(t.sharesTotal)}`:''} · Other assets {short(t.assetsTotal)}{t.asOf?` · NAV ${shortDate(t.asOf)}`:''}{t.missing?` · ${t.missing} unpriced holding(s) excluded`:''}</small></span><ChevronRight size={18} aria-hidden="true"/></button>;
}

/** Holdings from your statement, one row per security across accounts, largest first. */
function bySecurity(holdings:ReturnType<typeof portfolioTotals>['holdings']){
  const rows=new Map<string,{isin:string;name:string;fund:boolean;quantity:number;current:number;accounts:number;nav?:string}>();
  for(const h of holdings){
    const row=rows.get(h.isin),fund=h.isin.startsWith('INF');
    if(row){row.quantity+=h.quantity;row.current+=h.current;row.accounts++;}
    else rows.set(h.isin,{isin:h.isin,name:fund?h.name:shortName(h.name),fund,quantity:h.quantity,current:h.current,accounts:1,nav:h.price?.date});
  }
  return [...rows.values()].sort((a,b)=>b.current-a.current);
}

type CasReview={statement:CasStatement;holdings:Holding[];dropFunds:Fund[]};
/** Reads a CAS PDF on this device, matches its funds to AMFI schemes by ISIN (when online), and waits for you to confirm. */
function useCasImport(ctx:Ctx,p:Portfolio){
  // `step` is what is happening now ('' when idle), shown as a progress card: reading a statement takes a few seconds.
  const [step,setStep]=useState(''),[problem,setProblem]=useState(''),[file,setFile]=useState<File|null>(null),[locked,setLocked]=useState(false),[review,setReview]=useState<CasReview|null>(null);
  const read=async(f:File,password?:string)=>{
    setStep('Opening the PDF…');setProblem('');setFile(f);
    const paint=()=>new Promise(r=>setTimeout(r,0));
    try{
      const data=await f.arrayBuffer();
      const pages=await readPdf(data,password,(done,total)=>setStep(`Reading page ${Math.min(done+1,total)} of ${total}…`));
      setStep('Checking it against the statement’s totals…');await paint();
      const statement=parseCas(pages);
      const isins=[...new Set(statement.holdings.filter(h=>h.isin.startsWith('INF')).map(h=>h.isin))];
      if(isins.length)setStep(`Matching ${isins.length} fund${isins.length===1?'':'s'} with AMFI…`);
      const found=new Map((isins.length?await fetchFunds({isins}).catch(()=>[]):[]).map(x=>[x.isin,x]));
      const holdings:Holding[]=statement.holdings.map(h=>{const f=found.get(h.isin);return {...h,asOf:statement.asOf,...(f?{code:f.code,name:f.name}:{})};});
      setLocked(false);setReview({statement,holdings,dropFunds:p.funds.filter(x=>holdings.some(h=>h.code===x.code))});
    }catch(e){const m=(e as Error).message;setLocked(/password/i.test(m));setProblem(m||'The file couldn’t be read.');}
    finally{setStep('');}
  };
  const confirm=async()=>{
    if(!review)return;
    const {statement:s,holdings,dropFunds}=review;
    if(await ctx.mutate({action:'portfolio-cas',asOf:s.asOf,keys:s.accounts.map(a=>a.key),holdings,dropFunds:dropFunds.map(f=>f.code)},`Imported ${holdings.length} holding${holdings.length===1?'':'s'} from your CAS`))setReview(null);
  };
  return {step,problem,locked,review,file,read,confirm,cancel:()=>setReview(null)};
}

/** Net worth: mutual funds valued with AMFI's daily NAV, shares and funds from your CDSL statement, and assets you value yourself. */
export function PortfolioPage({ctx}:{ctx:Ctx}){
  const p=useMemo(()=>ctx.data.portfolio??{funds:[],assets:[]},[ctx.data.portfolio]);
  const {prices,offline}=usePrices(codesOf(p));
  const [fund,setFund]=useState<Fund|'new'|null>(null),[asset,setAsset]=useState<Asset|'new'|null>(null),[password,setPassword]=useState('');
  const {t,held}=useMemo(()=>{const t=portfolioTotals(p,prices);return {t,held:bySecurity(t.holdings)};},[p,prices]),cas=useCasImport(ctx,p);
  return <div className="stack portfolio">
    <section className="hero small" aria-label="Tracked assets"><div className="hero-top"><span>{t.missing?'Known asset value (INR)':'Tracked assets (INR)'}</span>{t.asOf&&<span className="pill">NAV {shortDate(t.asOf)}</span>}</div>
      <span className="amount-big" data-testid="net-worth">{money(t.total)}</span>
      <div className="hero-stats"><div><small>Mutual funds</small><b>{short(t.fundsTotal+t.casFundsTotal)}</b></div><div><small>Shares</small><b>{short(t.sharesTotal)}</b></div>
        <div><small>Other assets</small><b>{short(t.assetsTotal)}</b></div></div></section>
    {offline&&<p className="note warn">Showing the last prices PaiPai saw{t.asOf?` (${shortDate(t.asOf)})`:''}. Connect to the internet for today’s NAV.</p>}
    {!offline&&t.missing>0&&<p className="note warn">{t.missing} fund{t.missing===1?' has':'s have'} no price yet and are excluded from the known total above.</p>}
    <Section title="From your CAS" action={held.length>0&&!cas.step?<CasPicker cas={cas} label="Import a newer CAS"/>:undefined}>
      {cas.step?<div className="card cas-progress" role="status" aria-live="polite"><LoaderCircle size={22} className="spin" aria-hidden="true"/>
          <span className="row-main"><strong>{cas.step}</strong><small>Your statement is read on this device and never uploaded.</small></span></div>
        :cas.problem?<div className="note warn" role="alert"><strong>Couldn’t import that file.</strong> {cas.problem}</div>:null}
      {cas.locked&&cas.file&&<form className="card cas-password" onSubmit={e=>{e.preventDefault();if(cas.file)cas.read(cas.file,password);}}>
        <label className="field"><span>PDF password</span><input type="password" aria-label="PDF password" autoComplete="off" value={password} onChange={e=>setPassword(e.target.value)}/></label>
        <small className="muted">Usually your PAN in capital letters. It’s used only on this device.</small><button className="btn primary" disabled={!password||!!cas.step}>Open</button></form>}
      {held.length?<><p className="muted">CDSL statement as of {shortDate(t.statementAsOf||'')} · funds at the day’s NAV</p>
        <div className="card list">{held.map(h=><div className="payee" key={h.isin}>
          <span className={`cat-icon ${h.fund?'t-green':'t-blue'}`} aria-hidden="true">{h.fund?<ChartLine size={20}/>:<ChartCandlestick size={20}/>}</span>
          <span className="row-main"><strong>{h.name}</strong><small>{unitsText(h.quantity)} {h.fund?'units':'shares'}{h.accounts>1?` · ${h.accounts} accounts`:''}{h.nav?` · NAV ${shortDate(h.nav)}`:''}</small></span>
          <b className="tabular">{money(h.current)}</b></div>)}</div></>
      :!cas.step&&<div className="card cas-empty"><p>Import the Consolidated Account Statement (CAS) PDF that CDSL emails you each month: your shares, ETFs, bonds and mutual funds in one go.</p>
        <CasPicker cas={cas} label="Import your CAS" primary/></div>}
    </Section>
    <Section title="Mutual funds" action={<button className="link" onClick={()=>setFund('new')}>Add fund</button>}>
      {t.funds.length?<div className="card list">{t.funds.map(f=><button className="payee" key={f.code} onClick={()=>setFund(f)}>
        <span className="cat-icon t-green" aria-hidden="true"><ChartLine size={20}/></span>
        <span className="row-main"><strong>{f.name}</strong><small>{unitsText(f.units)} units{f.price?` · NAV ${navText(f.price.nav)}`:''}</small></span>
        <span className="pf-right"><b className="tabular">{f.value===null?'—':money(f.value)}</b>{f.gain!==null&&<small className={f.gain>=0?'gain':'loss'}>{f.gain>=0?'+':'−'}{money(Math.abs(f.gain))}</small>}</span></button>)}</div>
      :held.length?<p className="muted">Funds in your CAS are listed above. Add one here only if it isn’t in the statement.</p>
      :<Empty icon={<ChartLine size={26}/>} title="No funds yet" text="Add a mutual fund by name and the units you hold. PaiPai values it with AMFI’s daily NAV."
        action={<button className="btn primary" onClick={()=>setFund('new')}><Plus size={18}/>Add fund</button>}/>}
    </Section>
    <Section title="Other assets" action={<button className="link" onClick={()=>setAsset('new')}>Add asset</button>}>
      {p.assets.length?<div className="card list">{p.assets.map(a=><button className="payee" key={a.id} onClick={()=>setAsset(a)}>
        <span className="cat-icon t-blue" aria-hidden="true"><Landmark size={20}/></span>
        <span className="row-main"><strong>{a.name}</strong><small>{ASSET_LABELS[a.kind]} · as of {shortDate(a.asOf)}</small></span><b className="tabular">{money(a.value)}</b></button>)}</div>
      :<p className="muted">Fixed deposits, EPF, PPF, NPS, gold or property: add what each is worth today and update it now and then.</p>}
    </Section>
    <p className="foot-note">NAVs come from AMFI each evening; share prices are the statement’s. Values are estimates. Loans and card liabilities are not included in this asset total.</p>
    {fund&&<FundSheet ctx={ctx} fund={fund==='new'?null:fund} close={()=>setFund(null)}/>}
    {asset&&<AssetSheet ctx={ctx} asset={asset==='new'?null:asset} close={()=>setAsset(null)}/>}
    {cas.review&&<CasSheet ctx={ctx} review={cas.review} confirm={cas.confirm} close={cas.cancel}/>}
  </div>;
}

/** The file picker for a CAS PDF: a link in the section header, or a button before the first import. */
function CasPicker({cas,label,primary}:{cas:{step:string;read:(f:File)=>void};label:string;primary?:boolean}){
  return <label className={primary?'btn primary':'link'} aria-disabled={!!cas.step||undefined}>{primary&&<FileUp size={18} aria-hidden="true"/>}{label}
    <input type="file" accept="application/pdf,.pdf" className="sr-only" aria-label="CAS PDF" disabled={!!cas.step} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)cas.read(f);}}/></label>;
}

/** What an import will change, checked against the statement's own totals, before anything is saved. */
function CasSheet({ctx,review,confirm,close}:{ctx:Ctx;review:CasReview;confirm:()=>void;close:()=>void}){
  const s=review.statement,funds=review.holdings.filter(h=>h.isin.startsWith('INF')).length,empty=s.accounts.filter(a=>!a.read).length;
  return <Sheet title="Import your CAS" onClose={close} footer={<div className="btn-row stretch"><button className="btn ghost" onClick={close}>Cancel</button>
      <button className="btn primary" disabled={ctx.busy} onClick={confirm}>Import</button></div>}>
    <p className="note">CDSL statement as of {shortDate(s.asOf)}: {review.holdings.length-funds} shares and bonds, {funds} funds and ETFs{empty?`, and ${empty} account${empty===1?'':'s'} with nothing left`:''}.</p>
    {!s.warnings.length&&s.total.stated!==null?<p className="note ok"><CircleCheck size={16} aria-hidden="true"/> Adds up to the statement’s total of {money(s.total.stated)}.</p>
      :<div className="note warn">{s.warnings.map(w=><p key={w}>{w}</p>)}{s.total.stated===null&&<p>PaiPai couldn’t find the statement’s total to check against.</p>}</div>}
    {review.dropFunds.length>0&&<p className="note">Replaces {review.dropFunds.map(f=>f.name).join(', ')}, which you added by hand.</p>}
    <div className="card list">{review.holdings.map((h,i)=><div className="payee" key={i}>
      <span className="row-main"><strong>{h.isin.startsWith('INF')?h.name:shortName(h.name)}</strong><small>{h.account}{h.code?' · valued at the day’s NAV':''}</small></span>
      <b className="tabular">{money(h.value)}</b></div>)}</div>
    <p className="muted">Replaces what PaiPai has for these accounts. Other accounts, and the funds and assets you added yourself, stay as they are.</p>
  </Sheet>;
}

function FundSheet({ctx,fund,close}:{ctx:Ctx;fund:Fund|null;close:()=>void}){
  const [query,setQuery]=useState(''),[results,setResults]=useState<FundPrice[]>([]),[looking,setLooking]=useState(false),[error,setError]=useState('');
  const [picked,setPicked]=useState<{code:string;name:string}|null>(fund&&{code:fund.code,name:fund.name});
  const [units,setUnits]=useState(fund?String(fund.units/1000):''),[invested,setInvested]=useState(fund?.invested?String(fund.invested/100):'');
  useEffect(()=>{
    const q=query.trim();if(picked||q.length<3)return;let live=true;
    const id=setTimeout(()=>{setLooking(true);fetchFunds({q}).then(r=>{if(live){setResults(r);setError('');}},e=>{if(live)setError((e as Error).message);}).finally(()=>{if(live)setLooking(false);});},300);
    return()=>{live=false;clearTimeout(id);};
  },[query,picked]);
  const save=async()=>{if(picked&&await ctx.mutate({action:'portfolio-fund',code:picked.code,name:picked.name,units,invested},'Fund saved'))close();};
  const remove=async()=>{if(fund&&await ctx.mutate({action:'portfolio-fund-remove',code:fund.code},'Fund removed'))close();};
  return <Sheet title={fund?'Edit fund':'Add a mutual fund'} onClose={close} footer={<div className="btn-row stretch">
      {fund&&<button className="btn ghost danger" disabled={ctx.busy} onClick={remove}>Remove</button>}
      <button className="btn primary" disabled={!picked||!units.trim()||ctx.busy} onClick={save}>Save fund</button></div>}>
    {fund?<p className="note">{fund.name}</p>:<label className="field"><span>Fund name</span>
      <input aria-label="Search funds" value={query} placeholder="e.g. Parag Parikh Flexi Cap Direct" onChange={e=>{setQuery(e.target.value);setPicked(null);}}/></label>}
    {!picked&&results.length>0&&query.trim().length>=3&&<div className="card list fund-results" role="listbox" aria-label="Funds">{results.map(r=>
      <button key={r.code} role="option" aria-selected={false} className="payee" onClick={()=>{setPicked(r);setQuery(r.name);}}>
        <span className="row-main"><strong>{r.name}</strong><small>Code {r.code} · NAV {navText(r.nav)} on {shortDate(r.date)}</small></span></button>)}</div>}
    {!picked&&!looking&&!error&&query.trim().length>=3&&!results.length&&<p className="muted">No fund matches yet. Try the AMC and scheme, like “axis bluechip direct”.</p>}
    <div className="grid-2"><label className="field"><span>Units</span><input inputMode="decimal" aria-label="Units" value={units} placeholder="123.456" onChange={e=>setUnits(e.target.value)}/></label>
      <label className="field"><span>Invested (optional)</span><input inputMode="decimal" aria-label="Invested" value={invested} placeholder="₹" onChange={e=>setInvested(e.target.value)}/></label></div>
    {error&&<p className="form-error" role="alert">{error}</p>}
  </Sheet>;
}

function AssetSheet({ctx,asset,close}:{ctx:Ctx;asset:Asset|null;close:()=>void}){
  const [name,setName]=useState(asset?.name||''),[kind,setKind]=useState<AssetKind>(asset?.kind||'fd');
  const [value,setValue]=useState(asset?String(asset.value/100):''),[asOf,setAsOf]=useState(asset?.asOf||istToday());
  const save=async()=>{if(await ctx.mutate({action:'portfolio-asset',id:asset?.id||`asset-${Date.now().toString(36)}`,name,kind,value,asOf},'Asset saved'))close();};
  const remove=async()=>{if(asset&&await ctx.mutate({action:'portfolio-asset-remove',id:asset.id},'Asset removed'))close();};
  return <Sheet title={asset?'Edit asset':'Add an asset'} onClose={close} footer={<div className="btn-row stretch">
      {asset&&<button className="btn ghost danger" disabled={ctx.busy} onClick={remove}>Remove</button>}
      <button className="btn primary" disabled={!name.trim()||!value.trim()||ctx.busy} onClick={save}>Save asset</button></div>}>
    <label className="field"><span>Name</span><input aria-label="Asset name" value={name} maxLength={80} placeholder="SBI fixed deposit" onChange={e=>setName(e.target.value)}/></label>
    <div className="grid-2"><label className="field"><span>Type</span><select aria-label="Asset type" value={kind} onChange={e=>setKind(e.target.value as AssetKind)}>{ASSET_KINDS.map(k=><option key={k} value={k}>{ASSET_LABELS[k]}</option>)}</select></label>
      <label className="field"><span>Value today</span><input inputMode="decimal" aria-label="Value" value={value} placeholder="₹" onChange={e=>setValue(e.target.value)}/></label></div>
    <label className="field"><span>As of</span><input type="date" aria-label="As of" value={asOf} max={istToday()} onChange={e=>setAsOf(e.target.value)}/></label>
  </Sheet>;
}
