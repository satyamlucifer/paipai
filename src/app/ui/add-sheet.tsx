'use client';
import { savedRate } from '@/lib/reporting';
import { convertMinor, currencySymbol, formatMinor, minorDigits, minorText, parseMinor, rateKey } from '@/lib/currency';
import { CurrencySelect, ManualRate, useRate } from './currency-input';
import { useState } from 'react';
import { ChevronDown, Delete, Trash2 } from 'lucide-react';
import type { Suggestion } from '@/capture/sms';
import { defaultAccounts, istToday, peopleOf, type Kind, type Transaction } from '@/lib/ledger';
import { confidentTop, frequent, rankCategories, recentCombos } from '@/lib/categorize';
import { newTransactionId } from '@/lib/transaction-id';
import type { Ctx } from '../tracker';
import { CatIcon, Seg, Sheet, Toggle, kindLabel } from './kit';

const KINDS:Kind[]=['expense','income','transfer','savings','card_payment','refund','settle_up','deposit'];
const categorized=(k:Kind)=>['expense','refund','income','savings'].includes(k);
const fits=(k:Kind,group:string)=>k==='savings'?group==='Savings':k==='income'?group==='Income':!['Savings','Income'].includes(group);
const typed=(n:number,code='INR')=>minorText(n,code).replace(/\.0+$/,'');
const shift=(date:string,days:number)=>{const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);};

/** One sheet for adding, editing and confirming SMS drafts. The keypad keeps the phone keyboard from jumping in. */
export function AddSheet({ctx,transaction:t,draft,close}:{ctx:Ctx;transaction?:Transaction;draft?:Suggestion;close:()=>void}){
  const data=ctx.rawData||ctx.data,existing=t&&!draft,today=istToday(),[id]=useState(()=>t?.id||newTransactionId());
  const recentAccount=data.transactions.find(x=>!x.deleted&&x.source==='manual'&&x.account!=='Unspecified payment account')?.account||defaultAccounts[0];
  const [code,setCode]=useState(t?.fx?.currency||(t?'INR':ctx.currency)),[manualRate,setManualRate]=useState<string|null>(t?.fx?.quote.source==='manual'?t.fx.quote.rate:null);
  const [kind,setKind]=useState<Kind>(t?.kind||'expense'),[amount,setAmount]=useState(t?typed(t.fx?.minor??t.amount,t.fx?.currency||'INR'):''),[description,setDescription]=useState(t?.description||''),[item,setItem]=useState(t?.item||''),[fresh,setFresh]=useState(false);
  const [category,setCategory]=useState(t?.category||''),[picked,setPicked]=useState(!!t?.category),[account,setAccount]=useState(t?.account||recentAccount),[date,setDate]=useState(t?.date||today);
  const people=peopleOf(data.transactions),[splitWith,setSplitWith]=useState<string[]>(t?.splitWith||[]),[newPerson,setNewPerson]=useState(''),[oneTime,setOneTime]=useState(!!t?.oneTime),[essential,setEssential]=useState(!!t?.essential);
  const [destination,setDestination]=useState(t?.destination||'UPI Lite'),[person,setPerson]=useState(t?.person||''),[stream,setStream]=useState(t?.incomeStream||'');
  const [location,setLocation]=useState(t?.location||''),[tags,setTags]=useState((t?.tags||[]).join(', ')),[scope,setScope]=useState<'personal'|'business'>(t?.scope||'personal'),[note,setNote]=useState(t?.note||'');
  const [reviewed,setReviewed]=useState(false),[keypad,setKeypad]=useState(!t),[allCats,setAllCats]=useState(false),[more,setMore]=useState(!!(t?.location||t?.tags?.length||t?.scope==='business'||t?.note&&!draft));
  // Categories re-sort as you type: aliases for the words, then your own past choices for them.
  const ranked=rankCategories(`${description} ${item}`,kind,data.categories,data.transactions),options=ranked.map(r=>data.categories.find(c=>c.name===r.name)!);
  const suggested=categorized(kind)&&`${description}${item}`.trim()?confidentTop(ranked):undefined;
  const quick=!t&&kind==='expense'?recentCombos(data.transactions):[],payees=frequent(data.transactions.map(x=>x.description)),items=frequent(data.transactions.map(x=>x.item||''));
  const chosen=picked?category:suggested||category,shown=allCats?options:options.slice(0,8);
  if(chosen&&!shown.some(c=>c.name===chosen)&&options.some(c=>c.name===chosen))shown.push(options.find(c=>c.name===chosen)!);
  const accounts=Array.from(new Set([account,...data.transactions.filter(x=>!x.deleted).map(x=>x.account),...defaultAccounts])).filter(a=>a!=='Unspecified payment account'||account===a).slice(0,8);
  const handled=!!draft&&(!!data.capture?.seen.includes(draft.ids[0])||data.transactions.some(x=>x.captureId===draft.ids[0]));
  const fx=useRate(code,'INR',date,t?.fx?.quote||savedRate(data,code,'INR',date),manualRate),places=minorDigits(code);
  let original=0,cents=0,amountError='';try{original=parseMinor(amount.replace(/\.$/,'')||'0',code);cents=fx.quote?convertMinor(original,code,'INR',fx.quote.rate):0;}catch(e){amountError=(e as Error).message;}
  const valid=cents>0&&cents<=100_000_000_000&&(!categorized(kind)||!!chosen)&&!handled&&!amountError;
  const reportingQuote=data.preferences?.rates[rateKey('INR',ctx.currency,date)];
  const reported=ctx.currency===code?original:ctx.currency==='INR'?cents:reportingQuote?convertMinor(cents,'INR',ctx.currency,reportingQuote.rate):null;
  const accepts=(value:string)=>new RegExp(`^\\d{0,12}${places?`(\\.\\d{0,${places}})?`:''}$`).test(value);

  function press(k:string){
    const start=fresh;setFresh(false); // After a Quick add, the first key replaces the copied amount.
    setAmount(a=>{const base=start?'':a;if(k==='del')return base.slice(0,-1);if(k==='.')return !places||base.includes('.')?base:(base||'0')+'.';const next=(base==='0'?'':base)+k;return accepts(next)?next:base;});
  }
  function changeKind(k:Kind){setKind(k);if(!data.categories.some(c=>c.name===category&&fits(k,c.group))){const first=k==='income'?data.categories.find(c=>c.kind==='income'&&/salary/i.test(c.name))?.name:k==='savings'?data.categories.find(c=>c.kind==='savings')?.name:undefined;setCategory(first||'');setPicked(!!first);}}
  async function save(){
    const payload={action:'save',id,date,description:description.trim()||item.trim().replace(/^\p{L}/u,c=>c.toUpperCase())||(categorized(kind)?chosen:kindLabel[kind]),item:item.trim(),amount:minorText(cents,'INR'),fx:code==='INR'?null:{currency:code,minor:original,quote:fx.quote},kind,category:categorized(kind)?chosen:null,account:account.trim()||'Unspecified payment account',
      destination:['transfer','card_payment'].includes(kind)?destination:'',person:kind==='settle_up'?person.trim()||null:null,splitWith:['expense','refund','deposit'].includes(kind)?splitWith:[],payeeId:draft?.payeeId||undefined,oneTime,note,reviewed:t?.needsReview?reviewed:false,
      location:location.trim(),tags:tags.split(',').map(s=>s.trim()).filter(Boolean),scope,incomeStream:kind==='income'?stream:'',essential};
    const ok=draft?await ctx.mutate({action:'capture-accept',items:[{captureIds:draft.ids,masked:draft.masked,entry:payload}]},'Added from SMS'):await ctx.mutate(payload,existing?'Changes saved':'Transaction saved');
    if(ok)close();
  }
  const title=draft?'Add from SMS':existing?'Edit transaction':'Add transaction';
  return <Sheet title={title} onClose={close} footer={<button className="btn primary block lg" disabled={ctx.busy||!valid} onClick={save}>{ctx.busy?'Saving…':existing?'Save changes':'Save transaction'}</button>}>
    {handled&&<p className="form-error" role="alert">This SMS is already in PaiPai, so it won’t be added twice.</p>}
    {draft?.hint&&!handled&&<p className="callout">{draft.hint==='memory'?'Filled in from your last payment to this payee.':`Suggested by ${draft.hintUsers} PaiPai users who paid this UPI ID.`}</p>}
    {draft&&!handled&&!draft.amount&&<p className="callout">PaiPai couldn’t read an amount in this message. Type it in and check the details.</p>}
    <div className="kind-chips" role="group" aria-label="Type">{KINDS.map(k=><button type="button" key={k} className={`chip ${kind===k?'on':''}`} aria-pressed={kind===k} onClick={()=>changeKind(k)}>{kindLabel[k]}</button>)}</div>
    <div className="amount-currency-row"><label className={`amount-entry ${keypad?'focus':''}`}><span className="cur">{currencySymbol(code)}</span><input aria-label="Amount" inputMode="none" autoComplete="off" placeholder="0" value={amount} onFocus={()=>setKeypad(true)}
      onChange={e=>{const v=e.target.value.replace(/[^\d.]/g,'');if(accepts(v))setAmount(v);}}/></label>
    <CurrencySelect value={code} onChange={v=>{setCode(v);setManualRate(null);}} label="Transaction currency" recent={data.preferences?.recentCurrencies} compact/></div>
    {code!=='INR'&&<div className="fx-preview" aria-live="polite">
      {fx.loading?<p>Looking up the historical rate…</p>:fx.quote?<p>{formatMinor(original,code)} ≈ {formatMinor(cents,'INR')}{reported!==null&&ctx.currency!=='INR'&&ctx.currency!==code?` · ${formatMinor(reported,ctx.currency)} reporting`:''}<br/><small>1 {code} = {fx.quote.rate} INR · rate dated {fx.quote.rateDate}{fx.quote.source==='manual'?' · your actual rate':` · ${fx.quote.source}`}</small></p>:<p className="note warn">{fx.error}</p>}
      <ManualRate from={code} to="INR" value={manualRate} onChange={setManualRate}/>
      {amountError&&<p className="form-error">{amountError}</p>}
    </div>}
    {keypad&&<div className="keypad" role="group" aria-label="Number pad">{['1','2','3','4','5','6','7','8','9','.','0','del'].map(k=><button type="button" key={k} aria-label={k==='del'?'Delete digit':k==='.'?'Decimal point':k} onClick={()=>press(k)}>{k==='del'?<Delete size={22}/>:k}</button>)}
      <button type="button" className="keypad-done" onClick={()=>setKeypad(false)}>Done <ChevronDown size={16}/></button></div>}
    {quick.length>0&&<div className="field"><span>Quick add · your usual</span><div className="chips" role="group" aria-label="Quick add">{quick.map(r=><button type="button" key={`${r.description}|${r.item}|${r.category}`} className="chip quick"
      onClick={()=>{setDescription(r.description);setItem(r.item);setCategory(r.category);setPicked(true);setAccount(r.account);setCode('INR');setManualRate(null);setAmount(typed(r.amount));setFresh(true);}}>{r.description}{r.item?` · ${r.item}`:''}<b>₹{typed(r.amount)}</b></button>)}</div></div>}
    <div className="grid-2 tight"><label className="field"><span>{kind==='income'||kind==='settle_up'?'Received from':['transfer','card_payment','deposit'].includes(kind)?'Description':'Paid to'}</span><input aria-label="Description" list="payee-options" maxLength={240} value={description} onFocus={()=>setKeypad(false)} onChange={e=>setDescription(e.target.value)} placeholder={kind==='income'?'Employer, client':'Tea shop, barber…'}/></label>
      <label className="field"><span>What for</span><input aria-label="What for" list="item-options" maxLength={120} value={item} onFocus={()=>setKeypad(false)} onChange={e=>setItem(e.target.value)} placeholder={kind==='income'?'Salary, project…':'Tea, haircut, momos…'}/></label></div>
    <datalist id="payee-options">{payees.map(v=><option key={v} value={v}/>)}</datalist><datalist id="item-options">{items.map(v=><option key={v} value={v}/>)}</datalist>
    {categorized(kind)&&<div className="field"><span>Category{suggested&&!picked?' · suggested':''}</span><div className="cat-grid" role="radiogroup" aria-label="Category">{shown.map(c=><button type="button" role="radio" aria-checked={chosen===c.name} key={c.name} className={chosen===c.name?'on':''} onClick={()=>{setCategory(c.name);setPicked(true);}}>
      <CatIcon category={c.name} kind={kind} size={42}/><span>{c.name}</span></button>)}</div>
      {options.length>8&&<button type="button" className="link" onClick={()=>setAllCats(v=>!v)}>{allCats?'Fewer categories':`All ${options.length} categories`}</button>}</div>}
    {kind==='settle_up'&&<label className="field"><span>Who paid you</span><input aria-label="Who paid you" list="people-options" maxLength={40} value={person} onChange={e=>setPerson(e.target.value)} placeholder="Name"/></label>}
    <datalist id="people-options">{people.map(p=><option key={p} value={p}/>)}</datalist>
    {kind==='income'&&<label className="field"><span>Income stream</span><input aria-label="Income stream" maxLength={100} value={stream} onChange={e=>setStream(e.target.value)} placeholder="Salary, consulting, shop sales"/></label>}
    <div className="field"><span>{kind==='income'||kind==='settle_up'?'Received in':'Paid from'}</span><div className="chips wrap" role="group" aria-label="Account">{accounts.map(a=><button type="button" key={a} className={`chip ${account===a?'on':''}`} aria-pressed={account===a} onClick={()=>setAccount(a)}>{a}</button>)}</div></div>
    {['transfer','card_payment'].includes(kind)&&<label className="field"><span>To account</span><select aria-label="Destination account" value={destination} onChange={e=>setDestination(e.target.value)}>{Array.from(new Set([...defaultAccounts,destination])).filter(a=>a!==account).map(a=><option key={a}>{a}</option>)}</select></label>}
    <div className="field"><span>Date</span><div className="chips" role="group" aria-label="Date shortcuts"><button type="button" className={`chip ${date===today?'on':''}`} onClick={()=>setDate(today)}>Today</button><button type="button" className={`chip ${date===shift(today,-1)?'on':''}`} onClick={()=>setDate(shift(today,-1))}>Yesterday</button>
      <input className="chip date" type="date" aria-label="Date" max={code==='INR'&&ctx.currency==='INR'?shift(today,365):today} value={date} onChange={e=>{if(e.target.value)setDate(e.target.value);}}/></div></div>
    {['expense','refund','deposit'].includes(kind)&&<div className="field"><span>Split equally with</span>
      {[...new Set([...people,...splitWith])].length>0&&<div className="chips wrap" role="group" aria-label="Split with">{[...new Set([...people,...splitWith])].map(p=><button type="button" key={p} className={`chip ${splitWith.includes(p)?'on':''}`} aria-pressed={splitWith.includes(p)} onClick={()=>setSplitWith(w=>w.includes(p)?w.filter(x=>x!==p):[...w,p])}>{p}</button>)}</div>}
      <div className="btn-row"><input aria-label="Add a person to split with" maxLength={40} value={newPerson} onChange={e=>setNewPerson(e.target.value)} placeholder="Add a name"/>
        <button type="button" className="btn ghost sm" disabled={!newPerson.trim()} onClick={()=>{const name=newPerson.trim();if(!splitWith.some(x=>x.toLowerCase()===name.toLowerCase()))setSplitWith(w=>[...w,name]);setNewPerson('');}}>Add</button></div>
      {splitWith.length>0&&<small className="muted">{splitWith.length+1} equal shares; only yours counts {kind==='deposit'?'as your deposit':'as spending'}.</small>}</div>}
    {kind==='deposit'&&<p className="muted">Deposits are an asset you get back, so they are not spending.</p>}
    <button type="button" className="more-toggle" aria-expanded={more} onClick={()=>setMore(v=>!v)}>More options <ChevronDown size={16}/></button>
    {more&&<div className="more-options">
      {['expense','refund'].includes(kind)&&<><Toggle label="One-time purchase" sub="Kept out of everyday habit totals" checked={oneTime} onChange={setOneTime}/><Toggle label="Essential" checked={essential} onChange={setEssential}/></>}
      <div className="field"><span>Location</span><div className="chips">{['Bengaluru','Home'].map(l=><button type="button" key={l} className={`chip ${location===l?'on':''}`} onClick={()=>setLocation(location===l?'':l)}>{l}</button>)}<input className="chip text" aria-label="Location" maxLength={80} value={location} onChange={e=>setLocation(e.target.value)} placeholder="Other"/></div></div>
      <label className="field"><span>Tags</span><input aria-label="Tags (comma separated)" maxLength={720} value={tags} onChange={e=>setTags(e.target.value)} placeholder="tea, groceries, trip"/></label>
      {['expense','refund','income','transfer'].includes(kind)&&<div className="field"><span>Workspace</span><Seg label="Workspace" value={scope} options={[['personal','Personal'],['business','Business']]} onChange={setScope}/></div>}
      <label className="field"><span>Note</span><textarea aria-label="Note" rows={2} maxLength={2000} value={note} onChange={e=>setNote(e.target.value)}/></label></div>}
    {t?.needsReview&&!draft&&<Toggle label="I’ve checked this entry" sub={t.reviewReasons.join(' · ')} checked={reviewed} onChange={setReviewed}/>}
    {ctx.error&&<p className="form-error" role="alert">{ctx.error}</p>}
    {existing&&!t.deleted&&<button type="button" className="btn danger block" disabled={ctx.busy} onClick={async()=>{if(await ctx.mutate({action:'delete',id:t.id},'Transaction deleted',t.id))close();}}><Trash2 size={18}/>Delete transaction</button>}
  </Sheet>;
}
