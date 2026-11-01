'use client';
import { formatMinor } from '@/lib/currency';
import { originalText } from '@/lib/reporting';
import { useMoney } from '../ui/money';
import { useMemo, useState, type ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, Download, MessageSquareText, Plus, Target } from 'lucide-react';
import { budgetStatus, compareMonths, daysIn, monthPace, topPayees } from '@/lib/insights';
import { istToday, summarize, type Category, type Transaction } from '@/lib/ledger';
import { defaultPersonal, effectiveCategories, insights, spending } from '@/lib/personal';
import type { Ctx } from '../tracker';
import { Bar, CatIcon, inflow, kindLabel, monthName, neutralKind, shortDate } from '../ui/kit';
import { BudgetSheet } from '../ui/screens';
import { DuplicatesNotice } from '../ui/duplicates';
import { NetWorthCard } from '../ui/portfolio';
import { DueThisMonth } from '../ui/recurring';
import { BarList, Columns, SpendLine } from './charts';

export interface TxFilter {category?:string}
const prevMonth=(m:string,back=1)=>{const d=new Date(m+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()-back);return d.toISOString().slice(0,7);};
const personalOf=(ctx:Ctx)=>ctx.data.personal||defaultPersonal();
/** Spending to date for each day of a month. */
function cumulative(rows:Transaction[],month:string){
  const out:number[]=Array(daysIn(month)).fill(0);
  for(const t of rows)out[Number(t.date.slice(8,10))-1]+=spending(t);
  for(let i=1;i<out.length;i++)out[i]+=out[i-1];
  return out;
}
const pct=(a:number,b:number)=>b?Math.round((a-b)/b*100):0;

function Stat({label,value,sub,delta,hero,testId,children}:{label:string;value:string;sub?:ReactNode;delta?:{text:string;good:boolean};hero?:boolean;testId?:string;children?:ReactNode}){
  return <section className={`stat card${hero?' hero-stat':''}`}><span className="stat-label">{label}</span>
    <b className="stat-value" data-testid={testId}>{value}</b>{children}
    {delta&&<span className={`delta ${delta.good?'good':'bad'}`}>{delta.good?<ArrowDownRight size={14}/>:<ArrowUpRight size={14}/>}{delta.text}</span>}
    {sub&&<small className="stat-sub">{sub}</small>}</section>;
}
const Card=({title,action,children,className=''}:{title:string;action?:ReactNode;children:ReactNode;className?:string})=>
  <section className={`card dcard ${className}`}><header><h2>{title}</h2>{action}</header>{children}</section>;

export function Overview({ctx,show}:{ctx:Ctx;show:(f:TxFilter)=>void}){
  const {money}=useMoney();
  const {data,month}=ctx,state=personalOf(ctx),today=istToday(),current=month===today.slice(0,7),prev=prevMonth(month);
  const s=insights(data.transactions,month,state,ctx.currency),p=insights(data.transactions,prev,state,ctx.currency);
  const budgets=summarize(data.transactions,effectiveCategories(data.categories,state,month),month).budgets;
  const planned=budgets.filter(c=>c.group!=='Savings').reduce((n,c)=>n+c.monthly_budget_paise,0),budget=state.plan.ceiling||planned;
  const pace=monthPace(s.rows,budget,month,today),cmp=compareMonths(data.transactions,month,today);
  const days=daysIn(month),upTo=current?Number(today.slice(8,10)):month<today.slice(0,7)?days:0;
  const cats=Object.entries(s.categories).filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]).slice(0,6);
  const watch=budgets.filter(c=>c.monthly_budget_paise>0&&c.group!=='Savings').sort((a,b)=>b.actual/b.monthly_budget_paise-a.actual/a.monthly_budget_paise).slice(0,5);
  const recent=[...data.transactions].filter(t=>!t.deleted).sort((a,b)=>b.date.localeCompare(a.date)||(b.updatedAt||0)-(a.updatedAt||0)).slice(0,8);
  const change=pct(cmp.now,cmp.before),prevName=monthName(prev,'short');
  if(!data.transactions.some(t=>!t.deleted))return <div className="dstack"><Welcome ctx={ctx}/><NetWorthCard ctx={ctx}/></div>;
  return <div className="dgrid">
    <div className="stats">
      <Stat hero label={current?'Spent this month':`Spent in ${monthName(month,'short')}`} value={money(s.spent)} testId="personal-spending"
        delta={cmp.comparable&&cmp.before?{text:`${change>0?'+':''}${change}% vs ${prevName}, days 1–${cmp.cutoff}`,good:change<=0}:undefined}
        sub={!budget?<button className="link" onClick={()=>ctx.go('budgets')}>Set a monthly budget</button>
          :pace.remaining<0?`${money(-pace.remaining)} over your ${money(budget)} budget`
          :current?`${money(pace.remaining)} left of ${money(budget)} · ${money(Math.floor((pace.perDay||0)/100)*100)}/day for ${pace.daysLeft} days`:`${money(pace.remaining)} under your ${money(budget)} budget`}>
        {budget>0&&<Bar value={s.spent} max={budget} tone={pace.remaining<0?'over':pace.projected!==null&&pace.projected>budget?'warn':'brand'}/>}
      </Stat>
      <Stat label="Income" value={money(s.income)} sub={p.income?`${money(p.income)} in ${prevName}`:'Add salary and other income as Income'}/>
      <Stat label="Saved" value={money(s.saved)} sub={s.income?`${Math.round(s.saved/s.income*100)}% of income`:'RD, SIP and other savings'}/>
      <Stat label="Net" value={`${s.income-s.spent<0?'−':''}${money(Math.abs(s.income-s.spent))}`} sub="Income minus spending"/>
    </div>
    <NetWorthCard ctx={ctx}/>
    <DueThisMonth ctx={ctx}/>
    <Card title="Spending through the month" className="span-2">
      {upTo||p.rows.length?<SpendLine days={days} now={cumulative(s.rows,month).slice(0,upTo)} before={cumulative(p.rows,prev)} beforeName={monthName(prev,'short')}
        budget={budget||undefined} label={d=>`${d} ${monthName(month,'short')}`}/>:<p className="muted">Nothing recorded for this month yet.</p>}
    </Card>
    <Card title="Top categories" action={<button className="link" onClick={()=>show({})}>All</button>}>
      {cats.length?<BarList items={cats.map(([name,v])=>({key:name,value:v,label:<><CatIcon category={name} size={26}/>{name}</>}))} onPick={category=>show({category})}/>
        :<p className="muted">Categorised spending shows here.</p>}
    </Card>
    <Card title="Budgets to watch" action={<button className="link" onClick={()=>ctx.go('budgets')}>All budgets</button>}>
      {watch.length?<ul className="watch">{watch.map(c=>{const st=budgetStatus(c.actual,c.monthly_budget_paise,c.group,month,today);return <li key={c.name}>
        <span className="row-main"><strong>{c.name}</strong><small>{money(c.actual)} of {money(c.monthly_budget_paise)}</small></span>
        <Bar value={c.actual} max={c.monthly_budget_paise} tone={st.tone==='over'?'over':st.tone==='warn'?'warn':'brand'}/>
        <small className={`note ${st.tone}`}>{st.tone==='over'?`${money(c.actual-c.monthly_budget_paise)} over`:st.projected!==null&&st.projected>c.monthly_budget_paise?`On pace for ${money(st.projected)}`:`${money(c.monthly_budget_paise-c.actual)} left`}</small></li>;})}</ul>
        :<p className="muted">Give categories a budget to see which ones need attention.</p>}
    </Card>
    <Card title="Recent transactions" className="span-2" action={<button className="link" onClick={()=>show({})}>All transactions</button>}>
      <TxTable rows={recent} ctx={ctx} compact/>
    </Card>
  </div>;
}

function Welcome({ctx}:{ctx:Ctx}){
  return <section className="card welcome"><h2>Welcome to PaiPai</h2><p>Start with what you spent today. Bank SMS, budgets and insights build on it.</p>
    <div className="welcome-steps">
      <button className="card" onClick={()=>ctx.edit()}><Plus size={22}/><strong>Add a transaction</strong><small>Press N any time</small></button>
      <button className="card" onClick={()=>ctx.open('review')}><MessageSquareText size={22}/><strong>Paste a bank SMS</strong><small>PaiPai reads the amount, payee and category</small></button>
      <button className="card" onClick={()=>ctx.go('budgets')}><Target size={22}/><strong>Set budgets</strong><small>See where each month is heading</small></button>
    </div></section>;
}

function TxTable({rows,ctx,compact,sort,onSort}:{rows:Transaction[];ctx:Ctx;compact?:boolean;sort?:{key:'date'|'amount';dir:1|-1};onSort?:(k:'date'|'amount')=>void}){
  const {money}=useMoney();
  const head=(k:'date'|'amount',label:string)=>onSort?<button className="th-sort" onClick={()=>onSort(k)} aria-sort={sort?.key===k?(sort.dir>0?'ascending':'descending'):undefined}>{label}{sort?.key===k?(sort.dir>0?' ↑':' ↓'):''}</button>:label;
  if(!rows.length)return <p className="muted pad">No transactions match.</p>;
  return <table className="dtable"><thead><tr><th>{head('date','Date')}</th><th>Payee</th><th>Category</th>{!compact&&<th>Account</th>}{!compact&&<th>Tags</th>}<th className="num">{head('amount','Amount')}</th></tr></thead>
    <tbody>{rows.map(t=>{const sign=inflow(t.kind)?'+':neutralKind(t.kind)?'':'−',upi=t.payeeId?.includes('@')?t.payeeId:'';
      return <tr key={t.id} tabIndex={0} onClick={()=>ctx.edit(t)} onKeyDown={e=>{if(e.key==='Enter')ctx.edit(t);}}>
        <td className="date">{shortDate(t.date)}</td>
        <td><span className="cell-main"><strong>{t.description}</strong>{(t.item||upi)&&<small>{[t.item,upi].filter(Boolean).join(' · ')}</small>}</span></td>
        <td><span className="cat-cell"><CatIcon category={t.category} kind={t.kind} size={28}/>{t.category||kindLabel[t.kind]}</span></td>
        {!compact&&<td className="muted">{t.account}</td>}
        {!compact&&<td>{(t.tags||[]).slice(0,3).map(tag=><span className="tag" key={tag}>#{tag}</span>)}</td>}
        <td className={`num ${sign==='+'?'in':''}`}>{sign}{money(t.amount)}{t.fx&&<small>{formatMinor(t.fx.minor,t.fx.currency)} {t.fx.currency}</small>}{t.splitCount>1&&<small>your share {money(t.share)}</small>}</td></tr>;})}</tbody></table>;
}

/** All entries for the month in the top bar, or every month while the top bar's search has text. */
export function Transactions({ctx,query,setQuery,filter}:{ctx:Ctx;query:string;setQuery:(q:string)=>void;filter:TxFilter}){
  const {money}=useMoney();
  const {data,month}=ctx,[kind,setKind]=useState('all'),[category,setCategory]=useState(filter.category||'all'),[account,setAccount]=useState('all'),[tag,setTag]=useState('all');
  const [sort,setSort]=useState<{key:'date'|'amount';dir:1|-1}>({key:'date',dir:-1});
  const q=query.trim().toLowerCase();
  // A search looks across every month; otherwise the month in the top bar applies.
  const base=useMemo(()=>data.transactions.filter(t=>!t.deleted&&(q?true:t.date.startsWith(month))),[data.transactions,month,q]);
  const options=(pick:(t:Transaction)=>string[])=>[...new Set(base.flatMap(pick))].filter(Boolean).sort();
  const rows=base.filter(t=>(kind==='all'||t.kind===kind)&&(category==='all'||t.category===category)&&(account==='all'||t.account===account)&&(tag==='all'||(t.tags||[]).includes(tag))
    &&(!q||[t.description,t.item,t.note,t.category,t.account,t.payeeId,originalText(t),...(t.tags||[])].some(v=>v?.toLowerCase().includes(q))))
    .sort((a,b)=>sort.key==='amount'?(a.amount-b.amount)*sort.dir:a.date.localeCompare(b.date)*sort.dir||a.id.localeCompare(b.id));
  const spent=rows.reduce((n,t)=>n+spending(t),0),received=rows.filter(t=>inflow(t.kind)).reduce((n,t)=>n+t.amount,0);
  const select=(label:string,value:string,set:(v:string)=>void,values:string[],name:(v:string)=>string=v=>v)=>
    <label className="filter"><span className="sr-only">{label}</span><select aria-label={label} value={value} onChange={e=>set(e.target.value)}><option value="all">{label}: all</option>{values.map(v=><option key={v} value={v}>{name(v)}</option>)}</select></label>;
  const filtered=kind!=='all'||category!=='all'||account!=='all'||tag!=='all'||!!q;
  return <div className="dstack"><DuplicatesNotice ctx={ctx}/>
    <div className="filters">
      {select('Type',kind,setKind,options(t=>[t.kind]),k=>kindLabel[k])}
      {select('Category',category,setCategory,options(t=>[t.category||'']))}
      {select('Account',account,setAccount,options(t=>[t.account]))}
      {select('Tag',tag,setTag,options(t=>t.tags||[]),t=>`#${t}`)}
      {filtered&&<button className="btn ghost sm" onClick={()=>{setKind('all');setCategory('all');setAccount('all');setTag('all');setQuery('');}}>Clear</button>}
      <span className="grow"/>
      <button className="btn ghost sm" onClick={()=>ctx.exportData('csv')}><Download size={16}/>Export {monthName(month,'short')} CSV</button>
    </div>
    <p className="summary">{rows.length} transaction{rows.length===1?'':'s'}{q?' in all months':` in ${monthName(month)}`} · spent <b>{money(spent)}</b>{received?<> · received <b>{money(received)}</b></>:null}</p>
    <section className="card dcard flush"><TxTable rows={rows} ctx={ctx} sort={sort} onSort={k=>setSort(s=>({key:k,dir:s.key===k?(s.dir===1?-1:1):-1}))}/></section>
  </div>;
}

const GROUPS=['Fixed living','Everyday','Family','Commitments','Savings'];
export function Budgets({ctx}:{ctx:Ctx}){
  const {money}=useMoney();
  const {data,month}=ctx,state=personalOf(ctx),today=istToday(),[editing,setEditing]=useState<Category|null>(null),[showAll,setShowAll]=useState(false);
  const budgets=summarize(data.transactions,effectiveCategories(data.categories,state,month),month).budgets;
  const s=insights(data.transactions,month,state,ctx.currency),planned=budgets.filter(c=>c.group!=='Savings').reduce((n,c)=>n+c.monthly_budget_paise,0),ceiling=state.plan.ceiling||planned;
  return <div className="dstack">
    <section className="card dcard budget-head"><div><span className="stat-label">Spent in {monthName(month)}</span><b className="stat-value">{money(s.spent)}</b>
      <small className="stat-sub">{ceiling?`of ${money(ceiling)} ${state.plan.ceiling?'plan ceiling':'in category budgets'}`:'No budgets yet: click a category to set one'}</small></div>
      {ceiling>0&&<Bar value={s.spent} max={ceiling} tone={s.spent>ceiling?'over':'brand'}/>}
      <button className="btn ghost sm" onClick={()=>ctx.open('plan')}>Savings plan</button></section>
    <section className="card dcard flush"><table className="dtable budgets"><thead><tr><th>Category</th><th className="num">Budget</th><th className="num">Spent</th><th className="num">Left</th><th>Progress</th><th>Status</th></tr></thead>
      {GROUPS.map(g=>{const list=budgets.filter(c=>c.group===g&&(showAll||c.monthly_budget_paise>0||c.actual!==0));if(!list.length)return null;return <tbody key={g}><tr className="group-row"><th colSpan={6}>{g}</th></tr>
        {list.map(c=>{const b=c.monthly_budget_paise,st=budgetStatus(c.actual,b,c.group,month,today);return <tr key={c.name} tabIndex={0} onClick={()=>setEditing(c)} onKeyDown={e=>{if(e.key==='Enter')setEditing(c);}}>
          <td><span className="cat-cell"><CatIcon category={c.name} size={28}/>{c.name}</span></td>
          <td className="num">{b?money(b):<span className="link">Set</span>}</td><td className="num">{money(c.actual)}</td>
          <td className={`num ${b&&c.actual>b?'over':''}`}>{b?`${c.actual>b?'−':''}${money(Math.abs(b-c.actual))}`:'—'}</td>
          <td className="progress-cell">{b?<Bar value={c.actual} max={b} tone={st.tone==='over'?'over':st.tone==='warn'?'warn':'brand'}/>:null}</td>
          <td><small className={`note ${st.tone}`}>{st.tone==='over'?'Over budget':st.tone==='warn'?(st.projected?`On pace for ${money(st.projected)}`:'Close to budget'):st.tone==='ok'?'On track':'No budget'}</small></td></tr>;})}</tbody>;})}
    </table>{budgets.some(c=>!c.monthly_budget_paise&&!c.actual)&&<button className="btn ghost block fold" onClick={()=>setShowAll(v=>!v)}>{showAll?'Hide categories without a budget':`Show ${budgets.filter(c=>!c.monthly_budget_paise&&!c.actual).length} categories without a budget`}</button>}</section>
    {editing&&<BudgetSheet ctx={ctx} c={editing} close={()=>setEditing(null)}/>}
  </div>;
}

export function Insights({ctx}:{ctx:Ctx}){
  const {money}=useMoney();
  const {data,month}=ctx,state=personalOf(ctx),prev=prevMonth(month);
  const s=insights(data.transactions,month,state,ctx.currency),p=insights(data.transactions,prev,state,ctx.currency),pace=monthPace(s.rows,0,month);
  const months=Array.from({length:6},(_,i)=>prevMonth(month,5-i)).map(m=>({label:monthName(m,'short').split(' ')[0],value:insights(data.transactions,m,state,ctx.currency).spent}));
  const names=[...new Set([...Object.keys(s.categories),...Object.keys(p.categories)])].filter(n=>(s.categories[n]||0)>0||(p.categories[n]||0)>0)
    .sort((a,b)=>(s.categories[b]||0)-(s.categories[a]||0)).slice(0,10);
  const payees=topPayees(s.rows,8);
  return <div className="dgrid">
    <Card title="Spending by month" className="span-2"><Columns items={months}/></Card>
    <Card title="Fixed and everyday"><div className="split-stat"><div><span className="stat-label">Fixed</span><b>{money(pace.fixed)}</b><small>Rent, bills, EMIs, family</small></div>
      <div><span className="stat-label">Everyday</span><b>{money(pace.flexible)}</b><small>Food, travel, shopping and the rest</small></div></div></Card>
    <Card title={`Categories: ${monthName(month,'short')} vs ${monthName(prev,'short')}`} className="span-2">
      {names.length?<table className="dtable"><thead><tr><th>Category</th><th className="num">{monthName(month,'short')}</th><th className="num">{monthName(prev,'short')}</th><th className="num">Change</th></tr></thead>
        <tbody>{names.map(n=>{const a=s.categories[n]||0,b=p.categories[n]||0,d=a-b;return <tr key={n}><td><span className="cat-cell"><CatIcon category={n} size={28}/>{n}</span></td>
          <td className="num">{money(a)}</td><td className="num muted">{money(b)}</td>
          <td className={`num ${d>0?'bad':d<0?'good':''}`}>{d?<span className="delta-inline">{d>0?<ArrowUpRight size={14}/>:<ArrowDownRight size={14}/>}{money(Math.abs(d))}</span>:'—'}</td></tr>;})}</tbody></table>
        :<p className="muted">Spend in a category to compare months.</p>}
    </Card>
    <Card title="Top payees">{payees.length?<ul className="payee-list">{payees.map(x=><li key={x.name}><span className="row-main"><strong>{x.name}</strong><small>{x.count} payment{x.count===1?'':'s'}</small></span><b className="tabular">{money(x.total)}</b></li>)}</ul>
      :<p className="muted">Payees you spend with show here.</p>}</Card>
  </div>;
}
