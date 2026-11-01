'use client';
import { useMoney } from './money';
import { useMemo, useState } from 'react';
import { ChevronRight, Repeat } from 'lucide-react';
import { istToday } from '@/lib/ledger';
import { reportingRecurring } from '@/lib/reporting';
import { dueThisMonth, type Recurring } from '@/lib/recurring';
import type { Ctx } from '../tracker';
import { CatIcon, Empty, Section, Sheet, shortDate } from './kit';

const EVERY:Record<Recurring['cadence'],string>={weekly:'Weekly',monthly:'Monthly',quarterly:'Every 3 months',yearly:'Yearly'};
const when=(r:Recurring)=>r.status==='late'?`Expected ${shortDate(r.next)} · not logged yet`:`${r.status==='due'?'Due':'Next'} ${shortDate(r.next)}`;

/** Repeating payments found in your entries, minus the ones you said are not repeating. */
export function useRecurring(ctx:Ctx){
  const raw=ctx.rawData||ctx.data;
  return useMemo(()=>reportingRecurring(raw,istToday()),[raw]);
}

function RecurringRow({r,onClick}:{r:Recurring;onClick:()=>void}){
  const {money}=useMoney();
  return <button className="payee" onClick={onClick}><CatIcon category={r.category}/>
    <span className="row-main"><strong>{r.name}</strong><small className={r.status==='late'?'note warn':undefined}>{EVERY[r.cadence]} · {when(r)}</small></span>
    <span className="pf-right"><b className="tabular">{money(r.amount)}</b></span></button>;
}

/** Home: what still has to go out this month, soonest first. */
export function DueThisMonth({ctx}:{ctx:Ctx}){
  const due=dueThisMonth(useRecurring(ctx)),[open,setOpen]=useState<Recurring|null>(null);
  if(!due.length)return null;
  return <Section title="Due this month" action={<button className="link" onClick={()=>ctx.open('recurring')}>Repeating</button>}>
    <div className="card list">{due.slice(0,3).map(r=><RecurringRow key={r.ids.at(-1)} r={r} onClick={()=>setOpen(r)}/>)}</div>
    {open&&<RecurringSheet ctx={ctx} r={open} close={()=>setOpen(null)}/>}
  </Section>;
}

export function RecurringPage({ctx}:{ctx:Ctx}){
  const {money,short}=useMoney();
  const list=useRecurring(ctx),[open,setOpen]=useState<Recurring|null>(null);
  const due=dueThisMonth(list),perMonth=list.reduce((n,r)=>n+r.perMonth,0),dueTotal=due.reduce((n,r)=>n+r.amount,0);
  return <div className="stack">
    <section className="hero small" aria-label="Repeating payments"><div className="hero-top"><span>Repeating payments cost you</span></div>
      <span className="amount-big" data-testid="recurring-month">{money(perMonth)}<small> a month</small></span>
      <div className="hero-stats"><div><small>Found</small><b>{list.length}</b></div><div><small>Due this month</small><b>{short(dueTotal)}</b></div><div><small>A year</small><b>{short(perMonth*12)}</b></div></div></section>
    {list.length?<>
      {due.length>0&&<Section title="Due this month"><div className="card list">{due.map(r=><RecurringRow key={r.ids.at(-1)} r={r} onClick={()=>setOpen(r)}/>)}</div></Section>}
      {list.length>due.length&&<Section title={due.length?'Later':'All'}><div className="card list">{list.filter(r=>r.status==='later').map(r=><RecurringRow key={r.ids.at(-1)} r={r} onClick={()=>setOpen(r)}/>)}</div></Section>}
    </>:<Empty icon={<Repeat size={26}/>} title="No repeating payments yet" text="Once you’ve paid the same payee about the same amount three times at a steady interval (rent, Netflix, a SIP, a recharge), it shows up here with its next date."/>}
    {!!ctx.data.personal?.notRecurring?.length&&<button className="btn ghost block" disabled={ctx.busy} onClick={()=>ctx.mutate({action:'recurring-reset'},'Hidden repeating payments restored')}>Show hidden detections</button>}
    <p className="foot-note">Dates are estimates from your past payments. PaiPai never pays anything for you.</p>
    {open&&<RecurringSheet ctx={ctx} r={open} close={()=>setOpen(null)}/>}
  </div>;
}

function RecurringSheet({ctx,r,close}:{ctx:Ctx;r:Recurring;close:()=>void}){
  const {money}=useMoney();
  const payments=r.ids.map(id=>ctx.data.transactions.find(t=>t.id===id)).filter(t=>t!==undefined).reverse();
  const hide=async()=>{if(await ctx.mutate({action:'not-recurring',key:r.key},`${r.name} won’t show as repeating`))close();};
  return <Sheet title={r.name} onClose={close} footer={<div className="btn-row stretch"><button className="btn ghost" disabled={ctx.busy} onClick={hide}>Not repeating</button>
      <button className="btn primary" onClick={close}>Done</button></div>}>
    <p className="note">{EVERY[r.cadence]} · {money(r.amount)} · {when(r)}. About {money(r.perMonth)} in an average month.</p>
    <div className="card list">{payments.map(t=><button className="payee" key={t.id} onClick={()=>{close();ctx.edit(t);}}>
      <span className="row-main"><strong>{shortDate(t.date)}</strong><small>{t.account}</small></span><b className="tabular">{money(t.amount)}</b><ChevronRight size={18} aria-hidden="true"/></button>)}</div>
  </Sheet>;
}
