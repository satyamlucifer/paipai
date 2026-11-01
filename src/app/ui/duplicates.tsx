'use client';
import { useMemo, useState } from 'react';
import { CopyCheck } from 'lucide-react';
import { possibleDuplicates, preferredKeep, type DuplicatePair } from '@/lib/duplicates';
import type { Transaction } from '@/lib/ledger';
import type { Ctx } from '../tracker';
import { Sheet, money } from './kit';

const via=(t:Transaction)=>t.captureId?'Bank SMS':t.source==='statement'?'Statement':'Added by you';

/** Shown on Activity and Transactions when entries look like one payment recorded twice. */
export function DuplicatesNotice({ctx}:{ctx:Ctx}){
  const rows=ctx.rawData?.transactions||ctx.data.transactions;
  const pairs=useMemo(()=>possibleDuplicates(rows),[rows]),[open,setOpen]=useState(false);
  if(!pairs.length)return null;
  return <>
    <button className="dup-notice" onClick={()=>setOpen(true)}><CopyCheck size={18}/><span><strong>{pairs.length} possible duplicate{pairs.length===1?'':'s'}</strong>
      <small>The same payment may be here twice, from an SMS, a statement or typing it in</small></span><b>Review</b></button>
    {open&&<Sheet title="Possible duplicates" onClose={()=>setOpen(false)}>
      <p className="muted">Merge keeps the entry you choose and moves the other to Recently deleted, so it is never counted twice.</p>
      <div className="stack">{pairs.map(p=><Pair key={p.key} ctx={ctx} pair={p}/>)}</div>
    </Sheet>}
  </>;
}

function Pair({ctx,pair}:{ctx:Ctx;pair:DuplicatePair}){
  const [keep,setKeep]=useState(()=>preferredKeep(pair.a,pair.b).id),drop=keep===pair.a.id?pair.b.id:pair.a.id;
  return <article className="card dup-pair" aria-label={`Possible duplicate: ${pair.a.description}`}>
    <fieldset><legend>Keep</legend>{[pair.a,pair.b].map(t=><label key={t.id} className={`dup-option${keep===t.id?' on':''}`}>
      <input type="radio" name={pair.key} checked={keep===t.id} onChange={()=>setKeep(t.id)}/>
      <span className="row-main"><strong>{t.description}</strong><small>{t.date} · {t.account} · {via(t)}{t.splitCount>1?` · split ${t.splitCount} ways`:''}</small></span>
      <b className="tabular">{money(t.amount)}</b></label>)}</fieldset>
    <div className="btn-row stretch"><button className="btn ghost" disabled={ctx.busy} onClick={()=>ctx.mutate({action:'keep-separate',ids:[pair.a.id,pair.b.id]},'Kept both entries')}>Keep both</button>
      <button className="btn primary" disabled={ctx.busy} onClick={()=>ctx.mutate({action:'merge-duplicate',keep,drop},'Merged. The other entry is in Recently deleted')}>Merge</button></div>
  </article>;
}
