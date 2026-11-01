'use client';
import { useState } from 'react';
import { convertMinor, formatMinor, parseMinor, today } from '@/lib/currency';
import { getRate } from '@/lib/fx-client';
import { defaultPreferences, type Preferences } from '@/lib/preferences';
import { prepareReporting, reportingView, savedRate } from '@/lib/reporting';
import { spending } from '@/lib/personal';
import type { Ctx } from '../tracker';
import { CurrencySelect, ManualRate, useRate } from './currency-input';

export function CurrencySettings({ctx}:{ctx:Ctx}){
  const raw=ctx.rawData||ctx.data,p=raw.preferences||defaultPreferences();
  const [code,setCode]=useState(p.baseCurrency),[preview,setPreview]=useState<Preferences|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState('');
  async function review(){setLoading(true);setError('');try{setPreview(await prepareReporting(raw,code,getRate,today(),true));}catch(e){setError((e as Error).message);}finally{setLoading(false);}}
  const view=preview?reportingView({...raw,preferences:preview}):null,total=view?.snapshot.transactions.filter(t=>!t.deleted&&(t.scope||'personal')==='personal').reduce((n,t)=>n+spending(t),0)||0;
  return <div className="stack"><section className="card setup"><h2>Your reporting currency</h2><p>Budgets, spending charts, income and shared balances use this currency. Each payment keeps its original amount and saved exchange rate.</p>
    <CurrencySelect label="Reporting currency" value={code} onChange={v=>{setCode(v);setPreview(null);setError('');}} recent={p.recentCurrencies}/>
    <p className="muted">Changing this setting prepares historical conversions before anything changes. Saved rates stay fixed. Budget targets use one reference rate, shown below; you can edit the targets afterwards.</p>
    {!preview?<button className="btn primary block" disabled={loading||ctx.busy} onClick={review}>{loading?'Preparing historical conversions…':'Preview currency change'}</button>:<div className="currency-confirm">
      <h3>Preview in {code}</h3><p>Recorded personal spending, all dates: <b>{formatMinor(total,code)}</b></p><p>{view?.snapshot.transactions.length} entries ready. Original payment details are retained.</p>
      {preview.budgetQuote&&<p className="muted">Budget reference: 1 INR = {preview.budgetQuote.rate} {code} · {preview.budgetQuote.rateDate}</p>}
      <div className="btn-row"><button className="btn ghost" onClick={()=>setPreview(null)}>Cancel</button><button className="btn primary" disabled={ctx.busy} onClick={async()=>{if(await ctx.mutate({action:'preferences',preferences:preview},`Reporting currency set to ${code}`))setPreview(null);}}>Use {code}</button></div>
    </div>}
    {(error||ctx.error)&&<p className="form-error" role="alert">{error||ctx.error}</p>}
  </section>
  <section className="card setup"><h3>Personalise PaiPai</h3><p>Update your name, budget, habits and backup choices through setup.</p><button className="btn ghost block" onClick={ctx.setup}>Open setup</button></section>
  <p className="foot-note">Bank SMS, statement imports and investment valuations currently use INR. They are labelled on those screens; expense and income reports use your selected currency.</p>
  </div>;
}
export function ConverterPage({ctx}:{ctx:Ctx}){
  const [from,setFrom]=useState('USD'),[to,setTo]=useState(ctx.currency),[date,setDate]=useState(today()),[amount,setAmount]=useState('1'),[manual,setManual]=useState<string|null>(null);
  const rate=useRate(from,to,date,savedRate(ctx.rawData,from,to,date),manual);let output:number|null=null,error='';
  try{if(rate.quote)output=convertMinor(parseMinor(amount,from),from,to,rate.quote.rate);}catch(e){error=(e as Error).message;}
  return <section className="card setup"><h2>Currency converter</h2><div className="grid-2"><CurrencySelect label="From currency" value={from} recent={ctx.rawData.preferences?.recentCurrencies} onChange={v=>{setFrom(v);setManual(null);}}/><CurrencySelect label="To currency" value={to} onChange={v=>{setTo(v);setManual(null);}}/></div>
    <label className="field"><span>Amount in {from}</span><input aria-label="Converter amount" inputMode="decimal" value={amount} maxLength={25} onChange={e=>setAmount(e.target.value)}/></label>
    <label className="field"><span>Rate date</span><input aria-label="Conversion date" type="date" value={date} max={today()} onChange={e=>{if(e.target.value){setDate(e.target.value);setManual(null);}}}/></label>
    <div className="converter-result" aria-live="polite">{rate.loading?'Loading rate…':output!==null?<><strong>{formatMinor(output,to)}</strong><small>1 {from} = {rate.quote!.rate} {to} · {rate.quote!.rateDate} · {rate.quote!.source}</small></>:<p className="note warn">{error||rate.error}</p>}</div>
    {from!==to&&<ManualRate from={from} to={to} value={manual} onChange={setManual}/>}
    <p className="muted">Reference rates are estimates. Your bank may charge a different rate or fees. Previously loaded pairs and dates work offline; you can also enter a rate.</p>
  </section>;
}
