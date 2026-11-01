'use client';
import { useEffect, useState } from 'react';
import { CURRENCIES, currencyName, quoteSchema, type RateQuote } from '@/lib/currency';
import { getRate } from '@/lib/fx-client';

export function CurrencySelect({value,onChange,label='Currency',recent=[],compact=false}:{value:string;onChange:(v:string)=>void;label?:string;recent?:string[];compact?:boolean}){
  const common=[...new Set([value,...recent,'INR','USD','EUR','GBP','AED','SGD','JPY','BHD'])];
  return <label className={`field currency-select${compact?' compact':''}`}><span className={compact?'sr-only':undefined}>{label}</span><select aria-label={label} value={value} onChange={e=>onChange(e.target.value)}>
    <optgroup label="Recent & common">{common.map(c=><option key={c} value={c}>{compact?c:`${c} · ${currencyName(c)}`}</option>)}</optgroup>
    <optgroup label="All currencies">{CURRENCIES.filter(c=>!common.includes(c)).map(c=><option key={c} value={c}>{compact?c:`${c} · ${currencyName(c)}`}</option>)}</optgroup>
  </select></label>;
}
export function useRate(from:string,to:string,date:string,initial?:RateQuote,manual:string|null=null){
  const key=`${from}:${to}:${date}`,[state,setState]=useState<{key:string;quote?:RateQuote;error?:string}>({key:'',quote:undefined});
  const existing=initial?.source!=='manual'&&initial?.from===from&&initial.to===to&&initial.requestedDate===date?initial:null;
  useEffect(()=>{
    if(from===to||existing||manual!==null)return;let live=true;
    getRate(from,to,date).then(quote=>{if(live)setState({key,quote});},e=>{if(live)setState({key,error:(e as Error).message});});
    return()=>{live=false;};
  },[from,to,date,key,existing,manual]);
  if(from===to)return {quote:{from,to,requestedDate:date,rateDate:date,rate:'1',source:'identity'} as RateQuote,loading:false,error:''};
  if(manual!==null){const q=quoteSchema.safeParse({from,to,requestedDate:date,rateDate:date,rate:manual,source:'manual'});return {quote:q.success?q.data:null,loading:false,error:q.success?'':'Enter the exchange rate to continue.'};}
  return {quote:existing||(state.key===key?state.quote:null)||null,loading:!existing&&state.key!==key,error:existing?'':state.key===key?state.error||'':''};
}
export function ManualRate({from,to,value,onChange}:{from:string;to:string;value:string|null;onChange:(v:string|null)=>void}){
  return value===null?<button type="button" className="link" onClick={()=>onChange('')}>Use my actual exchange rate</button>:<div className="manual-rate">
    <label className="field"><span>{to} for 1 {from}</span><input aria-label="Actual exchange rate" inputMode="decimal" maxLength={64} value={value} placeholder="Rate from your card or receipt" onChange={e=>onChange(e.target.value)}/></label>
    <button type="button" className="link" onClick={()=>onChange(null)}>Use reference rate</button>
  </div>;
}
