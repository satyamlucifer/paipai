'use client';
import { useState } from 'react';
import { Cloud, FolderLock, ShieldCheck, Sparkles } from 'lucide-react';
import { formatMinor, parseMinor, today } from '@/lib/currency';
import { getRate } from '@/lib/fx-client';
import { defaultPreferences } from '@/lib/preferences';
import { prepareReporting } from '@/lib/reporting';
import { isPhoneApp } from '@/lib/client-data';
import type { Ctx } from '../tracker';
import { CurrencySelect } from './currency-input';
import { ReminderRow } from './reminder';
import { Sheet, useBackup } from './kit';

const STEPS=['Make it yours','Set your budget','Choose your habits','Protect your data'];
export function Onboarding({ctx,close}:{ctx:Ctx;close:()=>void}){
  const raw=ctx.rawData,p=raw.preferences||defaultPreferences(),backup=useBackup();
  const [step,setStep]=useState(0),[code,setCode]=useState(p.baseCurrency),[name,setName]=useState(p.displayName||ctx.cloud.account?.name?.split(' ')[0]||''),[usage,setUsage]=useState<'personal'|'both'>(p.usage||'personal');
  const [income,setIncome]=useState(''),[ceiling,setCeiling]=useState(''),[habits,setHabits]=useState<string[]>([]),[working,setWorking]=useState(false),[error,setError]=useState('');
  async function finish(){setWorking(true);setError('');try{
    const preferences=await prepareReporting(raw,code,getRate,today(),code!==p.baseCurrency||!p.budgetQuote);
    if(await ctx.mutate({action:'onboarding',preferences:{...preferences,displayName:name,usage},income,ceiling,habits},'PaiPai is ready for you'))close();
  }catch(e){setError((e as Error).message);}finally{setWorking(false);}}
  function advance(){setError('');try{if(step===1){if(income.trim())parseMinor(income,code);if(ceiling.trim())parseMinor(ceiling,code);}setStep(s=>s+1);}catch(e){setError((e as Error).message);}}
  return <Sheet title="Set up your PaiPai" onClose={()=>{if(!working&&!ctx.busy)close();}} footer={<div className="onboarding-footer"><button className="btn ghost" disabled={working||ctx.busy} onClick={step?()=>setStep(s=>s-1):close}>{step?'Back':'Set up later'}</button><button className="btn primary" disabled={working||ctx.busy} onClick={step<3?advance:finish}>{working?'Preparing your account…':step<3?'Continue':'Start tracking'}</button></div>}>
    <div className="setup-progress" aria-label={`Setup step ${step+1} of 4`}>{STEPS.map((s,i)=><span className={i<=step?'on':''} key={s}/>)}</div>
    <p className="eyebrow">{step+1} of 4</p><h2>{STEPS[step]}</h2>
    {step===0&&<><p>Start with a few choices. You can change them in More → Currency & setup.</p>
      <label className="field"><span>What should we call you? (optional)</span><input aria-label="Preferred name" maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label>
      <CurrencySelect label="Reporting currency" value={code} recent={p.recentCurrencies} onChange={v=>{setCode(v);setIncome('');setCeiling('');}}/>
      <p className="muted">INR is the default. You can enter every transaction in its own currency; totals and budgets use {code}. Existing entries keep their original details.</p>
      <label className="field"><span>I want to track</span><select aria-label="Tracking purpose" value={usage} onChange={e=>setUsage(e.target.value as 'personal'|'both')}><option value="personal">Personal money</option><option value="both">Personal money and a small business</option></select></label>
    </>}
    {step===1&&<><p>Set a comfortable monthly limit. These fields are optional; recording expenses works without a budget.</p>
      <label className="field"><span>Monthly take-home income ({code})</span><input aria-label="Setup monthly income" inputMode="decimal" maxLength={25} value={income} onChange={e=>setIncome(e.target.value)} placeholder="Optional"/></label>
      <label className="field"><span>Monthly spending ceiling ({code})</span><input aria-label="Setup spending ceiling" inputMode="decimal" maxLength={25} value={ceiling} onChange={e=>setCeiling(e.target.value)} placeholder="Optional"/></label>
      <div className="callout"><Sparkles size={20}/><span>Income, savings and transfers are tracked separately from spending. Existing targets stay in place if you leave these blank.</span></div>
    </>}
    {step===2&&<><p>Add the habits you want alongside your money. You can create your own or change targets later.</p>
      <div className="setup-habits">{[['gym','Gym','1 visit per day'],['steps','Steps','8,000 steps per day'],['healthy-food','Healthy meals','2 meals per day']].map(([id,label,target])=><label key={id}><input type="checkbox" checked={habits.includes(id)} onChange={e=>setHabits(h=>e.target.checked?[...h,id]:h.filter(v=>v!==id))}/><span><strong>{label}</strong><small>{target}</small></span></label>)}</div>
      <p className="muted">Habit check-ins are manual. No health, step-counter or location access is needed.</p>
    </>}
    {step===3&&<><div className="setup-fact"><Cloud size={22}/><p>{ctx.cloud.account?'Your saved entries, budgets and setup sync with this account.':'This phone works offline. Sign in from Account & sync to keep a cloud copy.'} Only currency codes and dates are sent to exchange-rate services.</p></div>
      {isPhoneApp()?<><div className="setup-fact"><FolderLock size={22}/><p>Android removes app data on uninstall or Clear data. Choose a recovery folder outside PaiPai to keep verified copies you can restore.</p></div>
        <button className="btn ghost block" onClick={()=>window.PaisaNative?.chooseBackupFolder?.()}>{backup.protected?'Recovery folder connected':'Choose recovery folder'}</button><p className="muted">{backup.error||(backup.protected?'Check Backup & restore for the latest verified copy.':'You can do this later in More → Backup & restore.')}</p>
        <ReminderRow/>
        {ctx.sms.status.supported&&<div className="card setup"><h3>Bank SMS capture (optional)</h3><p>Read bank payment alerts on this phone and review them before adding. Raw SMS text stays on your phone.</p><button className="btn ghost block" disabled={ctx.sms.status.granted} onClick={()=>ctx.sms.status.blocked?window.PaisaNative?.openAppSettings?.():window.PaisaNative?.requestSms?.()}>{ctx.sms.status.granted?'SMS access enabled':ctx.sms.status.blocked?'Open SMS permissions':'Enable bank SMS capture'}</button></div>}
      </>:<div className="setup-fact"><FolderLock size={22}/><p>Keep your Google account secure and export a JSON backup regularly. You can also install PaiPai from More for offline access.</p></div>}
      <div className="setup-fact"><ShieldCheck size={22}/><p>No bank login, account number or location permission is required to start. Community category sharing stays off until you enable it in Account & sync.</p></div>
      <p className="muted">For example, a {formatMinor(10000,'INR')} purchase stays editable, and transfers between your accounts do not become expenses.</p>
    </>}
    {(error||ctx.error)&&<p className="form-error" role="alert">{error||ctx.error}</p>}
  </Sheet>;
}
