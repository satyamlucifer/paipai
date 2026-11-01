'use client';
import { currencySymbol, minorText, parseMinor } from '@/lib/currency';
import { useMoney } from './money';
import { useState, type ReactNode } from 'react';
import { Briefcase, Check, Landmark, ChevronLeft, Download, FileUp, Footprints, FolderLock, Lock, MessageSquareText, Plus, Repeat, RotateCcw, ShieldCheck, Tag, Target, Trash2, Upload, Users, X, ChevronRight } from 'lucide-react';
import { istToday, peopleOf, summarize } from '@/lib/ledger';
import { defaultPersonal, spending } from '@/lib/personal';
import { isPhoneApp, smsStatus } from '@/lib/client-data';
import { newTransactionId } from '@/lib/transaction-id';
import type { Ctx } from '../tracker';
import { CurrencySettings, ConverterPage } from './currency-settings';
import { MoneyProvider } from './money';
import { AccountPage, syncLine } from './account';
import { CatIcon, Empty, Ring, Row, Section, Seg, Sheet, TxRow, monthName, shortDate, useBack, useBackup } from './kit';
import { StatementPage } from './statement';
import { PortfolioPage } from './portfolio';
import { RecurringPage, useRecurring } from './recurring';
import { ReminderRow } from './reminder';
import { InstallRow } from './install';
import { ReviewPage } from './review';

export type Page='currency'|'converter'|'statement'|'portfolio'|'recurring'|'account'|'review'|'habits'|'income'|'people'|'plan'|'categories'|'backup'|'deleted'|'privacy';
const personalOf=(ctx:Ctx)=>ctx.data.personal||defaultPersonal();

export function MoreScreen({ctx}:{ctx:Ctx}){
  const {money}=useMoney();
  const backup=useBackup(),state=personalOf(ctx),pending=ctx.sms.inbox.ready.length,sms=ctx.sms.status,deleted=ctx.data.transactions.filter(t=>t.deleted).length;
  const recurring=useRecurring(ctx),perMonth=recurring.reduce((n,r)=>n+r.perMonth,0);
  return <div className="screen">
    <header className="appbar"><h1>More</h1></header>
    <button className="card profile tap" onClick={()=>ctx.open('account')}><span className="avatar">{ctx.cloud.account?(ctx.cloud.account.name||ctx.cloud.account.email)[0]?.toUpperCase():'₹'}</span>
      <div><strong>{ctx.cloud.account?.name||'Account & sync'}</strong><small>{ctx.cloud.account?syncLine(ctx.cloud):'Sign in to back up and sync'}</small></div><ChevronRight size={18}/></button>
    <InstallRow/>
    <Section title="Add payments"><div className="card list"><Row icon={<MessageSquareText size={20}/>} tone="green" title="Review & SMS capture" badge={pending||undefined} onClick={()=>ctx.open('review')}
      sub={!sms.supported?(isPhoneApp()?'Share or paste bank SMS':'Paste bank SMS text'):sms.granted?`Capture on · ${pending} to review`:sms.blocked?'Blocked by Android · tap to fix':'Off · tap to set up'}/>
      <Row icon={<FileUp size={20}/>} tone="blue" title="Import statement" sub="From your bank's CSV, checked for duplicates" onClick={()=>ctx.open('statement')}/><ReminderRow/></div></Section>
    <Section title="Track"><div className="card list">
      <Row icon={<Footprints size={20}/>} tone="teal" title="Habits & tasks" sub={`${state.habits.filter(h=>!h.archived).length} habits · ${state.tasks.filter(t=>!t.done).length} open tasks`} onClick={()=>ctx.open('habits')}/>
      <Row icon={<Briefcase size={20}/>} tone="blue" title="Income & business" sub="Salary, freelance and sales streams" onClick={()=>ctx.open('income')}/>
      <Row icon={<Users size={20}/>} tone="amber" title="People & splits" sub={peopleOf(ctx.data.transactions).join(', ')||'Split bills and see who owes you'} onClick={()=>ctx.open('people')}/></div></Section>
    <Section title="Plan"><div className="card list">
      <Row icon={<Target size={20}/>} tone="green" title="Savings plan" sub={state.plan.ceiling||state.plan.rd||state.plan.sip?`${money(state.plan.ceiling)} ceiling · ${monthName(state.plan.start,'short')} – ${monthName(state.plan.end,'short')}`:'Not set up · a monthly ceiling and savings goals'} onClick={()=>ctx.open('plan')}/>
      <Row icon={<Repeat size={20}/>} tone="teal" title="Repeating payments" sub={recurring.length?`${recurring.length} found · about ${money(perMonth)} a month`:'Rent, subscriptions, SIPs and recharges'} onClick={()=>ctx.open('recurring')}/>
      <Row icon={<Landmark size={20}/>} tone="blue" title="Portfolio" sub={(()=>{const p=ctx.data.portfolio,n=(p?.funds.length||0)+(p?.assets.length||0);return n?`${n} holding${n===1?'':'s'} · net worth`:'Mutual funds, FDs, EPF and more';})()} onClick={()=>ctx.open('portfolio')}/>
      <Row icon={<Tag size={20}/>} tone="purple" title="Categories" sub={`${ctx.data.categories.length} categories`} onClick={()=>ctx.open('categories')}/></div></Section>
    <Section title="Data & privacy"><div className="card list">
      <Row icon={<Landmark size={20}/>} title="Currency & setup" sub={`Reporting in ${ctx.currency}`} onClick={()=>ctx.open('currency')}/>
      <Row icon={<Landmark size={20}/>} title="Currency converter" sub="Historical rates and offline conversions" onClick={()=>ctx.open('converter')}/>
      <Row icon={<ShieldCheck size={20}/>} tone={backup.protected?'green':'amber'} title="Backup & restore" sub={!isPhoneApp()?'Export a JSON copy any time':backup.protected?`Last copy ${backup.lastSuccess?new Date(backup.lastSuccess).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}):'pending'}`:'Not protected yet'} onClick={()=>ctx.open('backup')}/>
      <Row icon={<Download size={20}/>} title="Export this month (CSV)" right={null} onClick={()=>ctx.exportData('csv')}/>
      <Row icon={<Trash2 size={20}/>} title="Recently deleted" sub={`${deleted} entr${deleted===1?'y':'ies'}`} onClick={()=>ctx.open('deleted')}/>
      <Row icon={<Lock size={20}/>} title="Privacy" sub="What PaiPai can and cannot access" onClick={()=>ctx.open('privacy')}/></div></Section>
    <p className="version">PaiPai {smsStatus().version||'web'} · Your money, private to you</p>
  </div>;
}

export const PAGE_TITLES:Record<Page,string>={currency:'Currency & setup',converter:'Currency converter',statement:'Import statement',portfolio:'Portfolio',recurring:'Repeating payments',account:'Account & sync',review:'Review',habits:'Habits & tasks',income:'Income & business',people:'People & splits',plan:'Savings plan',categories:'Categories',backup:'Backup & restore',deleted:'Recently deleted',privacy:'Privacy'};
/** A More page's content, without the phone's back bar: the desktop layout shows it in its own frame. */
export function PageBody({page,ctx}:{page:Page;ctx:Ctx}){
  const body:Record<Page,()=>ReactNode>={currency:()=><CurrencySettings ctx={ctx}/>,converter:()=><ConverterPage ctx={ctx}/>,statement:()=><StatementPage ctx={ctx}/>,portfolio:()=><PortfolioPage ctx={ctx}/>,recurring:()=><RecurringPage ctx={ctx}/>,account:()=><AccountPage ctx={ctx}/>,review:()=><ReviewPage ctx={ctx}/>,habits:()=><HabitsPage ctx={ctx}/>,income:()=><IncomePage ctx={ctx}/>,people:()=><PeoplePage ctx={ctx}/>,plan:()=><PlanPage ctx={ctx}/>,
    categories:()=><CategoriesPage ctx={ctx}/>,backup:()=><BackupPage ctx={ctx}/>,deleted:()=><DeletedPage ctx={ctx}/>,privacy:()=><PrivacyPage/>};
  if(['review','statement','portfolio'].includes(page)){const raw={...ctx,data:ctx.rawData,currency:'INR'};const content=page==='review'?<ReviewPage ctx={raw}/>:page==='statement'?<StatementPage ctx={raw}/>:<PortfolioPage ctx={raw}/>;return <MoneyProvider currency="INR"><p className="foot-note">Amounts on this screen are in INR.</p>{content}</MoneyProvider>;}
  return <>{body[page]()}</>;
}
export function PageView({page,ctx,close}:{page:Page;ctx:Ctx;close:()=>void}){
  useBack(true,close);
  return <div className="screen page"><header className="appbar page-bar"><button className="icon-btn" aria-label="Back" onClick={close}><ChevronLeft size={22}/></button><h1>{PAGE_TITLES[page]}</h1></header><PageBody page={page} ctx={ctx}/></div>;
}

/* ---------- Habits & tasks ---------- */
function HabitsPage({ctx}:{ctx:Ctx}){
  const state=personalOf(ctx),today=istToday(),[day,setDay]=useState(today),[task,setTask]=useState(''),[adding,setAdding]=useState(false);
  const week=Array.from({length:7},(_,i)=>{const d=new Date(today+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-6+i);return d.toISOString().slice(0,10);});
  const habits=state.habits.filter(h=>!h.archived),allDone=(d:string)=>habits.length>0&&habits.every(h=>(state.habitLogs[d]?.[h.id]||0)>=h.target);
  const tasks=state.tasks.filter(t=>t.date===day||t.date<day&&!t.done);
  return <>
    <div className="week-strip">{week.map(d=><button key={d} className={d===day?'on':''} aria-pressed={d===day} onClick={()=>setDay(d)}><small>{new Date(d+'T12:00:00Z').toLocaleDateString('en-IN',{weekday:'short',timeZone:'UTC'})}</small><b>{Number(d.slice(8))}</b><i className={allDone(d)?'done':''}/></button>)}</div>
    <div className="stack">{habits.map(h=>{const v=state.habitLogs[day]?.[h.id]||0;return <HabitCard key={`${h.id}-${day}-${v}`} ctx={ctx} habit={h} day={day} value={v} logs={state.habitLogs}/>;})}</div>
    {!habits.length&&<Empty icon={<Footprints size={26}/>} title="No habits yet" text="Add gym, steps or healthy meals to check in daily."/>}
    <button className="btn ghost block" onClick={()=>setAdding(true)}><Plus size={18}/>Add a habit</button>
    <Section title={day===today?'Today’s tasks':`Tasks for ${shortDate(day)}`}>
      <form className="task-add" onSubmit={async e=>{e.preventDefault();if(task.trim()&&await ctx.mutate({action:'task',task:{id:newTransactionId(),title:task,date:day,done:false}},'Task added'))setTask('');}}>
        <input aria-label="New task" maxLength={160} value={task} onChange={e=>setTask(e.target.value)} placeholder="Pay EMI, reconcile UPI, meal prep"/><button className="btn primary" disabled={ctx.busy||!task.trim()}>Add task</button></form>
      {tasks.length>0&&<div className="card list">{tasks.map(t=><div className="task-row" key={t.id}><label><input type="checkbox" checked={t.done} disabled={ctx.busy} onChange={()=>ctx.mutate({action:'task',task:{...t,done:!t.done}},t.done?'Task reopened':'Task done')}/><span>{t.title}</span></label>
        {t.date<day&&<small className="note warn">From {shortDate(t.date)}</small>}<button className="icon-btn" aria-label={`Remove ${t.title}`} disabled={ctx.busy} onClick={()=>ctx.mutate({action:'task-delete',id:t.id},'Task removed')}><X size={16}/></button></div>)}</div>}</Section>
    {state.habits.some(h=>h.archived)&&<Section title="Archived habits"><div className="card list">{state.habits.filter(h=>h.archived).map(h=><Row key={h.id} icon={<RotateCcw size={18}/>} title={h.name} sub="History kept" right={<span className="link">Restore</span>} onClick={()=>ctx.mutate({action:'habit',habit:{...h,archived:false}},'Habit restored')}/>)}</div></Section>}
    {adding&&<HabitSheet ctx={ctx} close={()=>setAdding(false)}/>}
  </>;
}
type Habit=ReturnType<typeof defaultPersonal>['habits'][number];
function HabitCard({ctx,habit:h,day,value,logs}:{ctx:Ctx;habit:Habit;day:string;value:number;logs:Record<string,Record<string,number>>}){
  const [v,setV]=useState(value),step=h.target>=1000?500:1;
  let streak=0;for(const d=new Date(day+'T12:00:00Z');(logs[d.toISOString().slice(0,10)]?.[h.id]||0)>=h.target;d.setUTCDate(d.getUTCDate()-1))streak++;
  return <article className="card habit-card"><Ring value={v} max={h.target} size={62} stroke={7} tone="teal"><b>{h.target?Math.min(100,Math.round(v/h.target*100)):0}%</b></Ring>
    <div className="habit-main"><div className="spread"><h3>{h.name}</h3><button className="link quiet" disabled={ctx.busy} onClick={()=>ctx.mutate({action:'habit',habit:{...h,archived:true}},'Habit archived; history kept')}>Archive</button></div>
      <small>Target {h.target.toLocaleString('en-IN')} {h.unit}{streak>1?` · ${streak}-day streak`:''}</small>
      <form className="stepper" onSubmit={async e=>{e.preventDefault();await ctx.mutate({action:'habit-log',id:h.id,date:day,value:v},'Check-in saved');}}>
        <button type="button" aria-label={`Less ${h.name}`} onClick={()=>setV(Math.max(0,v-step))}>−</button><input aria-label={`${h.name} value`} type="number" inputMode="numeric" min={0} max={100000} value={v} onChange={e=>setV(Math.max(0,Math.min(100000,Math.floor(Number(e.target.value)||0))))}/>
        <button type="button" aria-label={`More ${h.name}`} onClick={()=>setV(Math.min(100000,v+step))}>+</button><button className="btn primary sm" disabled={ctx.busy}>Save check-in</button></form></div></article>;
}
function HabitSheet({ctx,close}:{ctx:Ctx;close:()=>void}){
  const [name,setName]=useState(''),[target,setTarget]=useState('1'),[unit,setUnit]=useState('times');
  return <Sheet title="New habit" onClose={close} footer={<button className="btn primary block" disabled={ctx.busy||!name.trim()} onClick={async()=>{if(await ctx.mutate({action:'habit',habit:{id:newTransactionId(),name,target:Math.max(1,Number(target)||1),unit}},'Habit added'))close();}}>Add habit</button>}>
    <label className="field"><span>Name</span><input autoFocus maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder="Read, stretch, cook at home"/></label>
    <div className="grid-2"><label className="field"><span>Daily target</span><input inputMode="numeric" value={target} onChange={e=>setTarget(e.target.value.replace(/\D/g,''))}/></label><label className="field"><span>Unit</span><input maxLength={20} value={unit} onChange={e=>setUnit(e.target.value)}/></label></div></Sheet>;
}

/* ---------- Income, people, plan ---------- */
function IncomePage({ctx}:{ctx:Ctx}){
  const {money}=useMoney();
  const [scope,setScope]=useState<'personal'|'business'>('personal'),rows=ctx.data.transactions.filter(t=>!t.deleted&&t.date.startsWith(ctx.month)&&(t.scope||'personal')===scope);
  const income=rows.filter(t=>t.kind==='income'),revenue=income.reduce((n,t)=>n+t.amount,0),cost=rows.reduce((n,t)=>n+spending(t),0),streams:Record<string,number>={};
  for(const t of income){const k=t.incomeStream||t.category||'Unlabelled';streams[k]=(streams[k]||0)+t.amount;}
  return <><Seg label="Workspace" value={scope} options={[['personal','Personal'],['business','Small business']]} onChange={setScope}/>
    <section className="card stat-row"><div><small>{scope==='business'?'Revenue':'Income'}</small><b className="in">{money(revenue)}</b></div><div><small>{scope==='business'?'Costs':'Spent'}</small><b>{money(cost)}</b></div><div><small>Net</small><b>{money(revenue-cost)}</b></div></section>
    <Section title={`Streams · ${monthName(ctx.month)}`}>{income.length?<div className="card list">{Object.entries(streams).sort((a,b)=>b[1]-a[1]).map(([name,v])=><div className="payee" key={name}><CatIcon category={name} kind="income"/><span className="row-main"><strong>{name}</strong><small>{Math.round(v/revenue*100)}% of {scope==='business'?'revenue':'income'}</small></span><b className="tabular in">{money(v)}</b></div>)}</div>
      :<Empty icon={<Briefcase size={26}/>} title="No income recorded" text="Add an entry with type Income and name its stream: salary, consulting or shop sales."/>}</Section>
    <p className="foot-note">Cash-based tracking, not tax accounting. Business entries stay out of personal budgets.</p></>;
}
function PeoplePage({ctx}:{ctx:Ctx}){
  const {money}=useMoney();
  const s=summarize(ctx.data.transactions,ctx.data.categories,ctx.month).shared;
  return <><section className="hero small"><div className="hero-top"><span>Net with people · {monthName(ctx.month)}</span></div><span className="amount-big">{money(s.net)}</span><p className="hero-note">{money(s.fronted)} you paid for others − {money(s.received)} received</p></section>
    {!Object.keys(s.people).length&&<Empty icon={<Users size={26}/>} title="No splits this month" text="When you add an expense, choose who you split it with. Settle-ups from them show here too."/>}
    {Object.keys(s.people).length>0&&<div className="card list">{Object.keys(s.people).map(p=>{const v=s.people[p]||0;return <div className="payee" key={p}><span className="avatar sm">{p[0]}</span><span className="row-main"><strong>{p}</strong><small>{v<0?'Has paid you more':v>0?'Owes you, per these records':'Settled'}</small></span><b className={`tabular ${v<0?'in':''}`}>{money(Math.abs(v))}</b></div>;})}</div>}
    {s.depositShare>0&&<section className="card stat-row"><div><small>Your refundable deposit share</small><b>{money(s.depositShare)}</b></div></section>}
    <p className="foot-note">Splits are equal shares. Confirm who paid for whom before asking anyone to settle.</p></>;
}
function PlanPage({ctx}:{ctx:Ctx}){
  const {money}=useMoney();
  const state=personalOf(ctx),[form,setForm]=useState(()=>Object.fromEntries((['income','goal','ceiling','rd','sip'] as const).map(k=>[k,minorText(state.plan[k],ctx.currency)])) as Record<'income'|'goal'|'ceiling'|'rd'|'sip',string>);
  const [start,setStart]=useState(state.plan.start),[end,setEnd]=useState(state.plan.end),[problem,setProblem]=useState('');
  const fields:[keyof typeof form,string][]=[['income','Take-home income'],['ceiling','Spending ceiling'],['goal','Stretch goal'],['rd','RD each month'],['sip','SIP each month']];
  async function save(){try{const plan={...state.plan,start,end};for(const [k] of fields)plan[k]=parseMinor(form[k]||'0',ctx.currency);setProblem('');await ctx.mutate({action:'plan',plan},'Plan saved');}catch(e){setProblem((e as Error).message);}}
  const emergency=(()=>{try{return Math.max(0,parseMinor(form.income||'0',ctx.currency)-parseMinor(form.ceiling||'0',ctx.currency)-parseMinor(form.rd||'0',ctx.currency)-parseMinor(form.sip||'0',ctx.currency));}catch{return 0;}})();
  return <><section className="card"><p className="muted">Plan a stretch of months: spend at most the ceiling, aim for the goal, and send the rest to RD, SIP and the emergency fund.</p>
    {fields.map(([k,label])=><label className="field" key={k}><span>{label}</span><div className="money-input"><b>{currencySymbol(ctx.currency)}</b><input inputMode="decimal" aria-label={label} value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value.replace(/[^\d.,]/g,'')})}/></div></label>)}
    <div className="grid-2"><label className="field"><span>From</span><input type="month" value={start} onChange={e=>setStart(e.target.value)}/></label><label className="field"><span>To</span><input type="month" value={end} onChange={e=>setEnd(e.target.value)}/></label></div>
    <div className="callout"><ShieldCheck size={18}/><span>Left for your emergency fund each month: <b>{money(emergency)}</b></span></div>
    {problem&&<p className="form-error" role="alert">{problem}</p>}{ctx.error&&<p className="form-error" role="alert">{ctx.error}</p>}
    <button className="btn primary block" disabled={ctx.busy} onClick={save}>Save plan</button></section></>;
}

/* ---------- Categories, backup, deleted, privacy ---------- */
const GROUPS=['Everyday','Fixed living','Family','Commitments','Savings','Income'];
function CategoriesPage({ctx}:{ctx:Ctx}){
  const [name,setName]=useState(''),[group,setGroup]=useState('Everyday');
  return <div className="cat-page"><section className="card"><label className="field"><span>New category</span><input aria-label="New category" maxLength={100} value={name} onChange={e=>setName(e.target.value)} placeholder="Food / Vegetables"/></label>
    <label className="field"><span>Group</span><select aria-label="Group" value={group} onChange={e=>setGroup(e.target.value)}>{GROUPS.map(g=><option key={g}>{g}</option>)}</select></label>
    <button className="btn primary block" disabled={ctx.busy||!name.trim()} onClick={async()=>{if(await ctx.mutate({action:'category',name,group},'Category added'))setName('');}}>Add category</button></section>
    {GROUPS.filter(g=>ctx.data.categories.some(c=>c.group===g)).map(g=><Section key={g} title={g}><div className="card list">{ctx.data.categories.filter(c=>c.group===g).map(c=><div className="payee" key={c.name}><CatIcon category={c.name} kind={c.kind}/><span className="row-main"><strong>{c.name}</strong></span></div>)}</div></Section>)}</div>;
}
function BackupPage({ctx}:{ctx:Ctx}){
  const b=useBackup(),phone=isPhoneApp();
  return <><section className={`card status-card ${b.protected?'ok':'warn'}`}><span className="status-icon">{b.protected?<Check size={22}/>:<FolderLock size={22}/>}</span><div><strong>{!phone?'Saved on this computer':b.error?'Last backup failed':b.enabled?'Your data is protected':'Not protected against uninstall'}</strong>
    <small>{!phone?'Export a JSON copy to move data to your phone.':b.error||(b.enabled?`Seven recent copies are kept. Last verified copy ${b.lastSuccess?new Date(b.lastSuccess).toLocaleString('en-IN'):'pending'}.`:'Android deletes app data on uninstall or Clear data. A backup folder keeps copies outside the app.')}</small></div></section>
    {phone&&<button className="btn primary block" onClick={()=>window.PaisaNative?.chooseBackupFolder?.()}><FolderLock size={18}/>{b.enabled?'Change backup folder':'Choose backup folder'}</button>}
    <div className="card list"><Row icon={<Upload size={20}/>} tone="blue" title="Export full JSON backup" sub="Everything: entries, budgets, habits, SMS decisions" right={null} onClick={()=>ctx.exportData('json')}/>
      {phone&&<Row icon={<FileUp size={20}/>} tone="amber" title="Restore backup" sub="Replace this phone’s data from a PaiPai file" right={null} onClick={ctx.restore}/>}
      <Row icon={<Download size={20}/>} title="Export this month (CSV)" sub="Opens in Excel or Google Sheets" right={null} onClick={()=>ctx.exportData('csv')}/></div>
    {phone&&<p className="foot-note">After a reinstall: Restore backup, pick the newest PaiPai file in your backup folder, then choose the folder again.</p>}</>;
}
function DeletedPage({ctx}:{ctx:Ctx}){
  const rows=ctx.data.transactions.filter(t=>t.deleted);
  return rows.length?<div className="card list">{rows.map(t=><div className="deleted-row" key={t.id}><TxRow t={t} onClick={()=>ctx.edit(t)}/><button className="btn ghost sm" disabled={ctx.busy} onClick={()=>ctx.mutate({action:'restore',id:t.id},'Entry restored')}>Restore</button></div>)}</div>
    :<Empty icon={<Trash2 size={26}/>} title="Nothing deleted" text="Deleted entries stay here until you restore them."/>;
}
function PrivacyPage(){
  const facts:[ReactNode,string,string][]=[[<Lock key="l" size={20}/>,'Nothing leaves without an account','Signed out, your data stays on this device. Signed in, your entries sync to your private PaiPai account, and only you can see them.'],
    [<MessageSquareText key="m" size={20}/>,'SMS text never leaves your device','You share or paste each message yourself. PaiPai reads it on this device, and only the entry you save syncs.'],
    [<ShieldCheck key="s" size={20}/>,'You approve every entry','SMS become suggestions. Nothing is added until you tap Add.'],
    [<FolderLock key="f" size={20}/>,'Backups go where you choose',isPhoneApp()?'Copies are written only to the folder you pick, and verified after each save.':'Export a file any time from Backup & export. Nothing is saved anywhere else.']];
  return <div className="card list">{facts.map(([icon,title,text])=><div className="fact" key={title}><span className="cat-icon t-green">{icon}</span><span className="row-main"><strong>{title}</strong><small>{text}</small></span></div>)}</div>;
}
