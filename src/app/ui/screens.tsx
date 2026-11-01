'use client';
import { useMoney } from './money';
import { minorText, minorScale, currencySymbol } from '@/lib/currency';
import { originalText } from '@/lib/reporting';
import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, ChevronRight, Download, Footprints, Lock, MessageSquareText, ReceiptText, Search, ShieldAlert, Sparkles, X } from 'lucide-react';
import { istToday, summarize, type Category, type Transaction } from '@/lib/ledger';
import { DuplicatesNotice } from './duplicates';
import { NetWorthCard } from './portfolio';
import { DueThisMonth } from './recurring';
import { defaultPersonal, effectiveCategories, insights } from '@/lib/personal';
import { budgetStatus, compareMonths, dailySeries, dayGroups, monthPace, topPayees, weekdayPattern } from '@/lib/insights';
import { LogoMark } from './logo';
import { isPhoneApp } from '@/lib/client-data';
import type { Ctx } from '../tracker';
import { Amount, Bar, CatIcon, Empty, MonthSwitch, Ring, Section, Sheet, TrustChip, TxRow, dayLabel, monthName, shortDate, useBackup } from './kit';

const personalOf=(ctx:Ctx)=>ctx.data.personal||defaultPersonal();
const Switch=({ctx}:{ctx:Ctx})=><MonthSwitch months={ctx.months} month={ctx.month} setMonth={ctx.setMonth}/>;

/* ---------- Home ---------- */
export function HomeScreen({ctx}:{ctx:Ctx}){
  const {money,short}=useMoney();
  const {data,month}=ctx,state=personalOf(ctx),plan=state.plan,today=istToday(),current=month===today.slice(0,7);
  const budgets=summarize(data.transactions,effectiveCategories(data.categories,state,month),month).budgets;
  // As on the desktop overview: the plan's ceiling, else the sum of category budgets. With neither, nothing is "over".
  const ceiling=plan.ceiling||budgets.filter(c=>c.group!=='Savings').reduce((n,c)=>n+c.monthly_budget_paise,0),word=plan.ceiling?'ceiling':'budget';
  const s=insights(data.transactions,month,state,ctx.currency),pace=monthPace(s.rows,ceiling,month,today),over=ceiling>0&&pace.remaining<0;
  const watch=budgets.filter(c=>c.group==='Everyday'&&c.monthly_budget_paise>0).map(c=>({c,st:budgetStatus(c.actual,c.monthly_budget_paise,c.group,month,today)}))
    .filter(x=>x.st.tone!=='ok').sort((a,b)=>b.c.actual/b.c.monthly_budget_paise-a.c.actual/a.c.monthly_budget_paise).slice(0,3);
  const recent=data.transactions.filter(t=>!t.deleted&&t.date.startsWith(month)).slice(0,5);
  const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'numeric',hourCycle:'h23'}).format(new Date()));
  const daily=money(Math.floor((pace.perDay||0)/minorScale(ctx.currency))*minorScale(ctx.currency)); // whole rupees: an allowance shouldn't show paise
  const note=!ceiling?'No monthly budget yet · set one in Budgets':over?`${money(-pace.remaining)} over your ${short(ceiling)} ${word}`
    :current?`${money(pace.remaining)} left · ${daily}/day for ${pace.daysLeft} day${pace.daysLeft===1?'':'s'}`
    :pace.daysLeft?`Not started · ${daily}/day keeps you under ${short(ceiling)}`:`Finished ${money(pace.remaining)} under your ${short(ceiling)} ${word}`;
  return <div className="screen">
    <header className="home-top"><div className="brand"><span className="logo"><LogoMark size={21} color="#fff"/></span>PaiPai</div><TrustChip onClick={()=>ctx.open('backup')}/></header>
    <h1 className="greet">{hour<12?'Good morning':hour<17?'Good afternoon':'Good evening'}{(data.preferences?.displayName||ctx.cloud.account?.name)?`, ${(data.preferences?.displayName||ctx.cloud.account!.name).split(' ')[0]}`:''}</h1>
    <Switch ctx={ctx}/>
    <section className="hero" aria-label="This month">
      <div className="hero-top"><span>{current?'Spent this month':`Spent in ${monthName(month).split(' ')[0]}`}</span>{current&&<span className="pill">Day {pace.day} of {pace.total}</span>}</div>
      <Amount value={s.spent} testId="personal-spending"/>
      <div className="hero-bar"><i className={over?'over':''} style={{width:`${ceiling?Math.min(100,s.spent/ceiling*100):0}%`}}/></div>
      <p className="hero-note">{note}</p>
      <div className="hero-stats"><div><small>Income</small><b>{short(s.income)}</b></div><div><small>Saved</small><b>{short(s.saved)}</b></div><div><small>{pace.projected!==null?'At this pace':ceiling?'Budget':'Spent'}</small><b>{short(pace.projected??(ceiling||s.spent))}</b></div></div>
    </section>
    <CaptureBanner ctx={ctx}/><BackupBanner ctx={ctx}/>
    {watch.length>0&&<Section title="Watch these" action={<button className="link" onClick={()=>ctx.go('budgets')}>Budgets</button>}><div className="card list">{watch.map(({c,st})=><div className="watch" key={c.name}>
      <CatIcon category={c.name}/><span className="budget-main"><span className="spread"><strong>{c.name}</strong><span className="tabular">{money(c.actual)} <small>/ {money(c.monthly_budget_paise)}</small></span></span>
      <Bar value={c.actual} max={c.monthly_budget_paise} tone={st.tone}/><small className={`note ${st.tone}`}>{st.tone==='over'?`${money(c.actual-c.monthly_budget_paise)} over budget`:`On pace for ${money(st.projected||0)}`}</small></span></div>)}</div></Section>}
    {current&&<DueThisMonth ctx={ctx}/>}
    <Section title="Recent" action={recent.length?<button className="link" onClick={()=>ctx.go('activity')}>See all</button>:undefined}>{recent.length?<div className="card list">{recent.map(t=><TxRow key={t.id} t={t} onClick={()=>ctx.edit(t)}/>)}</div>
      :<Empty icon={<ReceiptText size={26}/>} title="Nothing recorded yet" text="Tap + to add your first expense, or turn on SMS capture." />}</Section>
    {month>=plan.start&&month<=plan.end&&(plan.rd>0||plan.sip>0||s.plannedEmergency>0)&&<Section title="Savings plan" action={<button className="link" onClick={()=>ctx.open('plan')}>Plan</button>}>
      <div className="card rings">{([['RD',s.rd,plan.rd],['SIP',s.sip,plan.sip],['Emergency',s.emergency,s.plannedEmergency]] as [string,number,number][]).map(([label,v,goal])=><div key={label}>
        <Ring value={v} max={goal} size={66} stroke={7} tone="green"><b>{goal?Math.round(Math.min(1,v/goal)*100):0}%</b></Ring><strong>{label}</strong><small>{short(v)} of {short(goal)}</small></div>)}</div></Section>}
    <NetWorthCard ctx={ctx}/>
    <HabitsToday ctx={ctx}/>
    <p className="foot-note"><Lock size={13}/>{isPhoneApp()?'Stored on this phone':'Stored in this browser'}{ctx.cloud.account?' · synced to your account':''}</p>
  </div>;
}
function CaptureBanner({ctx}:{ctx:Ctx}){
  const {status,inbox}=ctx.sms;
  if(!status.supported)return isPhoneApp()&&!ctx.data.transactions.some(t=>t.source==='sms')?<button className="banner-card" onClick={()=>ctx.open('review')}><span className="cat-icon t-green"><MessageSquareText size={20}/></span>
    <span><strong>Add payments from SMS</strong><small>Share any bank alert to PaiPai. No SMS permission needed.</small></span><span className="btn-mini">How</span></button>:null;
  if(!status.granted)return <button className="banner-card" onClick={()=>ctx.open('review')}><span className="cat-icon t-green"><MessageSquareText size={20}/></span>
    <span><strong>Capture payments from SMS</strong><small>Bank alerts become entries in one tap. SMS text never leaves this phone.</small></span><span className="btn-mini">Set up</span></button>;
  const n=inbox.ready.length;if(!n)return null;
  const names=[...new Set(inbox.ready.map(s=>s.payee).filter(Boolean))];
  return <button className="banner-card accent" onClick={()=>ctx.open('review')}><span className="cat-icon t-green"><MessageSquareText size={20}/></span>
    <span><strong>{n} payment{n===1?'':'s'} from SMS</strong><small>{names.slice(0,2).join(', ')||'Bank alerts'}{names.length>2?` and ${names.length-2} more`:''} · tap to review</small></span><ChevronRight size={18}/></button>;
}
function BackupBanner({ctx}:{ctx:Ctx}){
  const b=useBackup();if(b.protected)return null;
  return <button className="banner-card warn" onClick={()=>ctx.open('backup')}><span className="cat-icon t-amber"><ShieldAlert size={20}/></span>
    <span><strong>{b.error?'Last backup failed':'Protect your records'}</strong><small>{b.error?'Reconnect the backup folder in Backup & restore.':'Choose a backup folder so an uninstall can’t erase your data.'}</small></span><ChevronRight size={18}/></button>;
}
function HabitsToday({ctx}:{ctx:Ctx}){
  const state=personalOf(ctx),day=istToday(),habits=state.habits.filter(h=>!h.archived);if(!habits.length)return null;
  return <Section title="Today’s habits" action={<button className="link" onClick={()=>ctx.open('habits')}>Open</button>}><div className="habit-chips">{habits.map(h=>{const v=state.habitLogs[day]?.[h.id]||0;
    return <button key={h.id} className="habit-chip" onClick={()=>ctx.open('habits')}><Ring value={v} max={h.target} size={44} stroke={5} tone="teal">{v>=h.target?'✓':''}</Ring><span><strong>{h.name}</strong><small>{v.toLocaleString('en-IN')} / {h.target.toLocaleString('en-IN')} {h.unit}</small></span></button>;})}</div></Section>;
}

/* ---------- Activity ---------- */
const FILTERS:Record<string,[string,(t:Transaction)=>boolean]>={all:['All',()=>true],spend:['Spending',t=>t.kind==='expense'||t.kind==='refund'],income:['Income',t=>t.kind==='income'||t.kind==='settle_up'],
  moves:['Transfers & bills',t=>['transfer','card_payment','deposit','savings'].includes(t.kind)],sms:['From SMS',t=>t.source==='sms'],business:['Business',t=>t.scope==='business'],review:['To check',t=>t.needsReview],oneTime:['One-time',t=>t.oneTime]};
export function ActivityScreen({ctx}:{ctx:Ctx}){
  const {money}=useMoney();
  const {data,month}=ctx,[query,setQuery]=useState(''),[filter,setFilter]=useState('all'),[searching,setSearching]=useState(false);
  const rows=data.transactions.filter(t=>!t.deleted&&t.date.startsWith(month)),q=query.trim().toLowerCase();
  const shown=rows.filter(t=>FILTERS[filter][1](t)&&(!q||`${t.description} ${t.item||''} ${t.category||''} ${t.note} ${t.account} ${t.location||''} ${(t.tags||[]).join(' ')} ${t.incomeStream||''} ${originalText(t)}`.toLowerCase().includes(q)));
  const s=insights(data.transactions,month,personalOf(ctx),ctx.currency),pending=ctx.sms.inbox.ready.length,groups=dayGroups(shown);
  return <div className="screen"><DuplicatesNotice ctx={ctx}/>
    <header className="appbar"><h1>Activity</h1><div className="appbar-actions"><button className={`icon-btn ${searching?'on':''}`} aria-label="Search transactions" onClick={()=>{setSearching(v=>!v);setQuery('');}}><Search size={20}/></button>
      <button className="icon-btn" aria-label="Export CSV" onClick={()=>ctx.exportData('csv')}><Download size={20}/></button></div></header>
    <Switch ctx={ctx}/>
    {searching&&<label className="search"><Search size={18}/><input autoFocus aria-label="Search" placeholder="Payee, category, note or tag" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button className="icon-btn" aria-label="Clear search" onClick={()=>setQuery('')}><X size={16}/></button>}</label>}
    <div className="summary-strip"><div><small>Spent</small><b>{money(s.spent)}</b></div><div><small>Income</small><b className="in">{money(s.income)}</b></div><div><small>Entries</small><b>{rows.length}</b></div></div>
    <div className="chips" role="group" aria-label="Filter">{Object.entries(FILTERS).map(([id,[label]])=><button key={id} className={`chip ${filter===id?'on':''}`} aria-pressed={filter===id} onClick={()=>setFilter(id)}>{label}</button>)}</div>
    {pending>0&&<button className="banner-card accent" onClick={()=>ctx.open('review')}><span className="cat-icon t-green"><MessageSquareText size={20}/></span><span><strong>{pending} from SMS to review</strong><small>Confirm them to complete this list.</small></span><ChevronRight size={18}/></button>}
    {groups.map(g=><section key={g.date} className="day-group"><div className="day-h"><span>{dayLabel(g.date)}</span><span>{g.spent>0?`−${money(g.spent)}`:g.spent<0?`+${money(-g.spent)}`:''}</span></div>
      <div className="card list">{g.items.map(t=><TxRow key={t.id} t={t} onClick={()=>ctx.edit(t)}/>)}</div></section>)}
    {!groups.length&&<Empty icon={<ReceiptText size={26}/>} title={rows.length?'No matches':'No entries this month'} text={rows.length?'Try another filter or search.':'Tap + to add one in seconds.'}/>}
  </div>;
}

/* ---------- Budgets ---------- */
const SPEND_GROUPS=['Fixed living','Everyday','Family','Commitments'];
export function BudgetsScreen({ctx}:{ctx:Ctx}){
  const {money}=useMoney();
  const {data,month}=ctx,state=personalOf(ctx),today=istToday(),[editing,setEditing]=useState<Category|null>(null),[showAll,setShowAll]=useState(false);
  const budgets=summarize(data.transactions,effectiveCategories(data.categories,state,month),month).budgets;
  const planned=budgets.filter(c=>SPEND_GROUPS.includes(c.group)).reduce((n,c)=>n+c.monthly_budget_paise,0),cap=state.plan.ceiling,limit=cap||planned;
  const s=insights(data.transactions,month,state,ctx.currency),pace=monthPace(s.rows,limit,month,today);
  return <div className="screen">
    <header className="appbar"><h1>Budgets</h1></header><Switch ctx={ctx}/>
    <section className="card budget-hero"><div className="spread"><div><small>Spent</small><b>{money(s.spent)}</b></div><div className="right"><small>{cap?'Monthly ceiling':'Category budgets'}</small><b>{limit?money(limit):'Not set'}</b></div></div>
      {limit>0&&<Bar value={s.spent} max={limit} tone={pace.remaining<0?'over':pace.projected!==null&&pace.projected>limit?'warn':'brand'}/>}
      <p className="muted">{pace.projected!==null?`At this pace: ${money(Math.round(pace.projected/minorScale(ctx.currency))*minorScale(ctx.currency))} by month end. `:''}{!limit?'No budgets yet: tap a category below to set one.':cap?<>Category budgets add up to {money(planned)}{planned>cap?`, ${money(planned-cap)} above your ceiling. Trim them to make the ceiling real.`:'.'}</>:'Set a ceiling in Savings plan to cap the whole month.'}</p></section>
    {[...SPEND_GROUPS,'Savings'].map(group=>{const cats=budgets.filter(c=>c.group===group&&(showAll||c.monthly_budget_paise>0||c.actual!==0));if(!cats.length)return null;
      const spent=cats.reduce((n,c)=>n+c.actual,0),budget=cats.reduce((n,c)=>n+c.monthly_budget_paise,0);
      return <Section key={group} title={group==='Savings'?'Savings goals':group} action={<span className="muted tabular">{money(spent)} / {money(budget)}</span>}><div className="card list">{cats.map(c=><BudgetRow key={c.name} c={c} month={month} onClick={()=>setEditing(c)}/>)}</div></Section>;})}
    <button className="btn ghost block" onClick={()=>setShowAll(v=>!v)}>{showAll?'Hide categories without a budget':'Show all categories'}</button>
    {editing&&<BudgetSheet ctx={ctx} c={editing} close={()=>setEditing(null)}/>}
  </div>;
}
function BudgetRow({c,month,onClick}:{c:Category&{actual:number};month:string;onClick:()=>void}){
  const {money}=useMoney();
  const st=budgetStatus(c.actual,c.monthly_budget_paise,c.group,month),savings=c.group==='Savings',b=c.monthly_budget_paise;
  const note=st.tone==='none'?(c.actual?'No budget set':'No budget'):savings?(c.actual>=b?'Goal reached':`${money(b-c.actual)} to go`)
    :st.tone==='over'?`${money(c.actual-b)} over`:st.projected!==null&&st.projected>b?`On pace for ${money(st.projected)}`:`${money(b-c.actual)} left`;
  return <button className="budget-row" aria-label={`Edit budget for ${c.name}`} onClick={onClick}><CatIcon category={c.name} kind={savings?'savings':'expense'}/>
    <span className="budget-main"><span className="spread"><strong>{c.name}</strong><span className="tabular">{money(c.actual)} <small>/ {money(b)}</small></span></span>
      <Bar value={c.actual} max={b} tone={savings?'green':st.tone}/><small className={`note ${savings?'ok':st.tone}`}>{note}</small></span></button>;
}
export function BudgetSheet({ctx,c,close}:{ctx:Ctx;c:Category;close:()=>void}){
  const [value,setValue]=useState(minorText(c.monthly_budget_paise,ctx.currency));
  return <Sheet title={c.name} onClose={close} footer={<button className="btn primary block" disabled={ctx.busy} onClick={async()=>{if(await ctx.mutate({action:'monthly-budget',month:ctx.month,category:c.name,amount:value||'0'},'Budget updated'))close();}}>Save budget</button>}>
    <label className="field"><span>Budget for {monthName(ctx.month)}</span><div className="money-input"><b>{currencySymbol(ctx.currency)}</b><input autoFocus inputMode="decimal" aria-label={`Budget for ${c.name}`} value={value} onChange={e=>setValue(e.target.value.replace(/[^\d.,]/g,''))}/></div></label>
    <p className="muted">Changes apply to this month only, so you can make real trade-offs month by month.</p>{ctx.error&&<p className="form-error" role="alert">{ctx.error}</p>}</Sheet>;
}

/* ---------- Insights ---------- */
export function InsightsScreen({ctx}:{ctx:Ctx}){
  const {money}=useMoney();
  const {data,month}=ctx,state=personalOf(ctx),s=insights(data.transactions,month,state,ctx.currency),cmp=compareMonths(data.transactions,month);
  const cats=Object.entries(s.categories).filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]),payees=topPayees(s.rows),daily=dailySeries(s.rows,month),week=weekdayPattern(s.rows);
  const delta=cmp.now-cmp.before,locations=Object.entries(s.locations).sort((a,b)=>b[1]-a[1]),locTotal=locations.reduce((n,[,v])=>n+Math.max(0,v),0);
  const history=Object.entries(data.analysis.months).sort((a,b)=>b[0].localeCompare(a[0]));
  return <div className="screen">
    <header className="appbar"><h1>Insights</h1></header><Switch ctx={ctx}/>
    <section className="card compare">{cmp.comparable?<><small>Against {monthName(cmp.previous)}, days 1–{cmp.cutoff}</small>
      <div className={`delta ${delta>0?'up':'down'}`}>{delta>0?<ArrowUpRight size={22}/>:<ArrowDownLeft size={22}/>}<b>{money(Math.abs(delta))}</b><span>{delta>0?'more':'less'} spent</span></div>
      <p className="muted">{money(cmp.now)} this month · {money(cmp.before)} last month</p></>:<><small>Month comparison</small><p>Record two months to see whether you are spending more or less.</p></>}</section>
    <Section title="Where it went">{cats.length?<div className="card"><Donut parts={cats} total={s.spent}/></div>:<Empty icon={<Sparkles size={26}/>} title="No spending yet" text="Insights appear as you record entries."/>}</Section>
    {cats.length>0&&<Section title="Everyday spending by day"><div className="card"><DailyBars values={daily} month={month}/><p className="muted">Rent, EMIs and family support are left out so daily habits stand out.</p></div></Section>}
    {payees.length>0&&<Section title="Top payees"><div className="card list">{payees.map(p=><div className="payee" key={p.name}><CatIcon category={data.transactions.find(t=>t.description.trim()===p.name)?.category||null}/><span className="row-main"><strong>{p.name}</strong><small>{p.count} payment{p.count===1?'':'s'}</small></span><b className="tabular">{money(p.total)}</b></div>)}</div></Section>}
    {week.length===7&&<Section title="By weekday"><div className="card"><div className="weekbars">{week.map((v,i)=><span key={i}><i style={{height:`${Math.max(4,v/Math.max(...week,1)*100)}%`}}/><small>{'MTWTFSS'[i]}</small></span>)}</div></div></Section>}
    <div className="grid-2"><div className="card stat"><small>Small spends ≤ {money(100*minorScale(ctx.currency))}</small><b>{money(s.smallTotal)}</b><span>{s.smallCount} purchase{s.smallCount===1?'':'s'}</span></div>
      <div className="card stat"><small>Saved</small><b>{money(s.saved)}</b><span>{s.income>=s.saved&&s.income>0?`${Math.round(s.saved/s.income*100)}% of recorded income`:'Record your salary to see a savings rate'}</span></div></div>
    {locations.length>1&&<Section title="Where you were"><div className="card">{locations.map(([name,v])=><div className="loc" key={name}><span className="spread"><strong>{name}</strong><b className="tabular">{money(v)}</b></span><Bar value={v} max={locTotal}/></div>)}</div></Section>}
    {history.length>0&&<Section title="From your earlier sheet"><div className="card list">{history.map(([m,h])=><div className="payee" key={m}><span className="row-main"><strong>{monthName(m)}</strong><small>{h.rows} row{h.rows===1?'':'s'} · {money(h.groups.Savings||0)} saved</small></span><b className="tabular">{money(h.consumption_paise)}</b></div>)}</div></Section>}
    <p className="foot-note"><Footprints size={13}/>Built only from your entries. Missing entries make totals look smaller.</p>
  </div>;
}
function Donut({parts,total}:{parts:[string,number][];total:number}){
  const {money,short}=useMoney();
  const segs:[string,number][]=parts.length>5?[...parts.slice(0,5),['Everything else',parts.slice(5).reduce((n,[,v])=>n+v,0)]]:parts;
  const r=54,c=2*Math.PI*r,sum=segs.reduce((n,[,v])=>n+v,0)||1,lens=segs.map(([,v])=>v/sum*c),starts=lens.map((_,i)=>lens.slice(0,i).reduce((a,b)=>a+b,0));
  return <div className="donut-row"><svg viewBox="0 0 140 140" className="donut" role="img" aria-label={`Spent ${money(total)}`}><circle cx="70" cy="70" r={r} className="donut-track"/>
    {segs.map(([name],i)=><circle key={name} cx="70" cy="70" r={r} className={`donut-seg s${i}`} strokeDasharray={`${Math.max(0,lens[i]-1.5)} ${c}`} strokeDashoffset={-starts[i]} transform="rotate(-90 70 70)"/>)}
    <text x="70" y="64" className="donut-label">Spent</text><text x="70" y="86" className="donut-value">{short(total)}</text></svg>
    <ul className="legend">{segs.map(([name,v],i)=><li key={name}><i className={`s${i}`}/><span>{name}</span><b>{Math.round(v/sum*100)}%</b></li>)}</ul></div>;
}
function DailyBars({values,month}:{values:number[];month:string}){
  const {money}=useMoney();
  const today=istToday(),cur=today.slice(0,7)===month?Number(today.slice(8,10)):0,max=Math.max(...values,1);
  const counted=cur||values.length,avg=values.slice(0,counted).reduce((a,b)=>a+b,0)/counted,top=values.indexOf(Math.max(...values));
  return <><div className="bars" role="img" aria-label={`Average ${money(Math.round(avg))} a day`}>{values.map((v,i)=><span key={i} className={i+1===cur?'today':cur&&i+1>cur?'future':''} style={{height:`${v>0?Math.max(5,v/max*100):2}%`}}/>)}</div>
    <div className="spread bars-caption"><span>Avg {money(Math.round(avg))}/day</span>{values[top]>0&&<span>Highest {money(values[top])} on {shortDate(`${month}-${String(top+1).padStart(2,'0')}`)}</span>}</div></>;
}
