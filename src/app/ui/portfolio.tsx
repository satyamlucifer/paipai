'use client';
import { useEffect, useMemo, useState } from 'react';
import { ChartLine, ChevronRight, Landmark, Plus } from 'lucide-react';
import type { FundPrice } from '@/lib/amfi';
import { fetchFunds, savedPrices } from '@/lib/funds-api';
import { istToday } from '@/lib/ledger';
import { ASSET_KINDS, ASSET_LABELS, portfolioTotals, type Asset, type AssetKind, type Fund } from '@/lib/portfolio';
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
const codesOf=(p?:{funds:Fund[]})=>(p?.funds||[]).map(f=>f.code).sort().join(',');

/** Net worth at a glance on Home and the desktop overview, once you hold something. Opens Portfolio. */
export function NetWorthCard({ctx}:{ctx:Ctx}){
  const p=ctx.data.portfolio,{prices}=usePrices(codesOf(p));
  if(!p||!p.funds.length&&!p.assets.length)return null;
  const t=portfolioTotals(p,prices);
  return <button className="card networth" onClick={()=>ctx.open('portfolio')}><span className="cat-icon t-blue" aria-hidden="true"><Landmark size={20}/></span>
    <span className="row-main"><small>Net worth</small><strong className="tabular">{money(t.total)}</strong>
      <small>Mutual funds {short(t.fundsTotal)} · Other assets {short(t.assetsTotal)}{t.asOf?` · NAV ${shortDate(t.asOf)}`:''}</small></span><ChevronRight size={18} aria-hidden="true"/></button>;
}

/** Net worth: mutual funds valued with AMFI's daily NAV, plus assets you value yourself. */
export function PortfolioPage({ctx}:{ctx:Ctx}){
  const p=useMemo(()=>ctx.data.portfolio??{funds:[],assets:[]},[ctx.data.portfolio]);
  const {prices,offline}=usePrices(codesOf(p));
  const [fund,setFund]=useState<Fund|'new'|null>(null),[asset,setAsset]=useState<Asset|'new'|null>(null);
  const t=useMemo(()=>portfolioTotals(p,prices),[p,prices]),gain=t.fundsTotal-t.invested;
  return <div className="stack portfolio">
    <section className="hero small" aria-label="Net worth"><div className="hero-top"><span>Net worth</span>{t.asOf&&<span className="pill">NAV {shortDate(t.asOf)}</span>}</div>
      <span className="amount-big" data-testid="net-worth">{money(t.total)}</span>
      <div className="hero-stats"><div><small>Mutual funds</small><b>{short(t.fundsTotal)}</b></div><div><small>Other assets</small><b>{short(t.assetsTotal)}</b></div>
        <div><small>Fund gain</small><b>{t.invested&&!t.missing?`${gain>=0?'+':'−'}${short(Math.abs(gain))}`:'—'}</b></div></div></section>
    {offline&&<p className="note warn">Showing the last prices PaiPai saw{t.asOf?` (${shortDate(t.asOf)})`:''}. Connect to the internet for today’s NAV.</p>}
    {!offline&&t.missing>0&&<p className="note warn">{t.missing} fund{t.missing===1?' has':'s have'} no price yet.</p>}
    <Section title="Mutual funds" action={<button className="link" onClick={()=>setFund('new')}>Add fund</button>}>
      {t.funds.length?<div className="card list">{t.funds.map(f=><button className="payee" key={f.code} onClick={()=>setFund(f)}>
        <span className="cat-icon t-green" aria-hidden="true"><ChartLine size={20}/></span>
        <span className="row-main"><strong>{f.name}</strong><small>{unitsText(f.units)} units{f.price?` · NAV ${navText(f.price.nav)}`:''}</small></span>
        <span className="pf-right"><b className="tabular">{f.value===null?'—':money(f.value)}</b>{f.gain!==null&&<small className={f.gain>=0?'gain':'loss'}>{f.gain>=0?'+':'−'}{money(Math.abs(f.gain))}</small>}</span></button>)}</div>
      :<Empty icon={<ChartLine size={26}/>} title="No funds yet" text="Add a mutual fund by name and the units you hold. PaiPai values it with AMFI’s daily NAV."
        action={<button className="btn primary" onClick={()=>setFund('new')}><Plus size={18}/>Add fund</button>}/>}
    </Section>
    <Section title="Other assets" action={<button className="link" onClick={()=>setAsset('new')}>Add asset</button>}>
      {p.assets.length?<div className="card list">{p.assets.map(a=><button className="payee" key={a.id} onClick={()=>setAsset(a)}>
        <span className="cat-icon t-blue" aria-hidden="true"><Landmark size={20}/></span>
        <span className="row-main"><strong>{a.name}</strong><small>{ASSET_LABELS[a.kind]} · as of {shortDate(a.asOf)}</small></span><b className="tabular">{money(a.value)}</b></button>)}</div>
      :<p className="muted">Fixed deposits, EPF, PPF, NPS, gold or property: add what each is worth today and update it now and then.</p>}
    </Section>
    <p className="foot-note">NAVs come from AMFI each evening. Values are estimates, not advice.</p>
    {fund&&<FundSheet ctx={ctx} fund={fund==='new'?null:fund} close={()=>setFund(null)}/>}
    {asset&&<AssetSheet ctx={ctx} asset={asset==='new'?null:asset} close={()=>setAsset(null)}/>}
  </div>;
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
