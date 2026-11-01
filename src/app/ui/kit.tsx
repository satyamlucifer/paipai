'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeftRight, Bike, Briefcase, Building2, Bus, ChevronLeft, ChevronRight, Coffee, Coins, CreditCard, Droplets, Dumbbell, Egg, Film, Flame, Fuel, Gift, GraduationCap, HeartHandshake, HeartPulse, House, KeyRound, Landmark, Laptop, LifeBuoy, Lock, Milk, Percent, PiggyBank, Plane, Receipt, RotateCcw, Scissors, Shapes, ShieldCheck, Shirt, ShoppingBag, ShoppingBasket, Smartphone, Sofa, Sparkles, Store, TrendingUp, Trophy, Umbrella, Users, Utensils, Wheat, Wifi, Wrench, X, Zap, type LucideIcon } from 'lucide-react';
import { formatMinor } from '@/lib/currency';
import { useMoney } from './money';
import { currency, istToday, type Transaction } from '@/lib/ledger';
import { isPhoneApp } from '@/lib/client-data';

/* ---------- Formatting ---------- */
export const money=(n:number)=>currency(n,n%100?2:0);
export function short(n:number){
  const r=Math.abs(n)/100,f=(v:number,u:string)=>`${Number(v.toFixed(v>=100?0:1))}${u}`;
  return `${n<0?'−':''}₹${r>=1e7?f(r/1e7,'Cr'):r>=1e5?f(r/1e5,'L'):r>=1e3?f(r/1e3,'K'):Math.round(r)}`;
}
export const monthName=(m:string,style:'long'|'short'='long')=>new Date(m+'-01T12:00:00Z').toLocaleDateString('en-IN',{month:style,year:'numeric',timeZone:'UTC'});
export const shortDate=(d:string)=>new Date(d+'T12:00:00Z').toLocaleDateString('en-IN',{day:'numeric',month:'short',timeZone:'UTC'});
export function dayLabel(d:string,today=istToday()){
  const diff=Math.round((Date.parse(today)-Date.parse(d))/864e5);
  return diff===0?'Today':diff===1?'Yesterday':new Date(d+'T12:00:00Z').toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
}
export const kindLabel:Record<string,string>={expense:'Expense',income:'Income',savings:'Savings',transfer:'Transfer',deposit:'Deposit',card_payment:'Card bill',settle_up:'Settle-up',refund:'Refund'};
export const inflow=(kind:string)=>['income','settle_up','refund'].includes(kind);
export const neutralKind=(kind:string)=>['transfer','card_payment','savings','deposit'].includes(kind);

/** Large amount with the paise set smaller, the way banking apps show balances. */
export function Amount({value,testId}:{value:number;testId?:string}){
  const {money}=useMoney();
  return <span className="amount-big" data-testid={testId}>{money(value)}</span>;
}

/* ---------- Category icons ---------- */
// Specific rules first: "Housing / Gas" must hit Gas before Housing, "Student Loan" before Loan.
const RULES:[RegExp,LucideIcon,string][]=[
  [/wi-?fi|internet/i,Wifi,'slate'],[/\bgas\b|lpg/i,Flame,'orange'],[/electric/i,Zap,'amber'],[/rent|housing|flat maint/i,House,'slate'],[/society|maintenance/i,Building2,'slate'],[/mobile|recharge/i,Smartphone,'slate'],
  [/grocer|fruit|vegetable/i,ShoppingBasket,'green'],[/paneer|egg/i,Egg,'amber'],[/oats/i,Wheat,'amber'],[/whey|protein|supplement|shake|lassi|juice/i,Milk,'teal'],
  [/tea|snack|coffee|chai/i,Coffee,'orange'],[/dine|swiggy|zomato|lunch|breakfast|restaurant|food/i,Utensils,'orange'],[/cricket|match|nets|bowling|\bsports?\b|badminton/i,Trophy,'teal'],[/gym|fitness/i,Dumbbell,'teal'],
  [/transport|commute|cab|taxi|metro/i,Bus,'blue'],[/petrol|fuel/i,Fuel,'blue'],[/scooty|bike|vehicle/i,Bike,'blue'],[/flight|travel/i,Plane,'blue'],
  [/medic|health/i,HeartPulse,'pink'],[/saloon|groom/i,Scissors,'pink'],[/toiletr|personal care/i,Droplets,'pink'],[/repair/i,Wrench,'slate'],[/furniture/i,Sofa,'slate'],
  [/gift|festival/i,Gift,'pink'],[/shopping/i,ShoppingBag,'pink'],[/cloth|shoe|apparel/i,Shirt,'pink'],[/entertain|movie/i,Film,'purple'],[/\bai\b|technology/i,Sparkles,'purple'],
  [/student|education/i,GraduationCap,'purple'],[/emi|loan/i,Landmark,'purple'],[/insurance/i,Umbrella,'purple'],
  [/sip|investment|\bmf\b/i,TrendingUp,'green'],[/\brd\b|fixed deposit/i,PiggyBank,'green'],[/emergency/i,LifeBuoy,'green'],
  [/family|parents/i,HeartHandshake,'amber'],[/salary/i,Briefcase,'green'],[/freelance/i,Laptop,'green'],[/sales|business/i,Store,'green'],
  [/interest/i,Percent,'green'],[/cashback|reward/i,Gift,'green'],[/income/i,Coins,'green'],[/misc/i,Shapes,'slate'],
];
const KINDS:Record<string,[LucideIcon,string]>={transfer:[ArrowLeftRight,'blue'],card_payment:[CreditCard,'purple'],deposit:[KeyRound,'slate'],settle_up:[Users,'green'],income:[Coins,'green'],savings:[PiggyBank,'green'],refund:[RotateCcw,'green'],expense:[Receipt,'slate']};
export function catVisual(category:string|null,kind:string){
  const hit=category?RULES.find(([rule])=>rule.test(category)):undefined;
  if(hit)return {Icon:hit[1],tone:hit[2]};
  const [Icon,tone]=KINDS[kind]||KINDS.expense;return {Icon,tone};
}
export function CatIcon({category,kind='expense',size=40}:{category:string|null;kind?:string;size?:number}){
  const {Icon,tone}=catVisual(category,kind);
  return <span className={`cat-icon t-${tone}`} style={{width:size,height:size}} aria-hidden="true"><Icon size={Math.round(size*0.5)}/></span>;
}

/* ---------- Building blocks ---------- */
export function Ring({value,max,size=56,stroke=6,tone='brand',children}:{value:number;max:number;size?:number;stroke?:number;tone?:string;children?:ReactNode}){
  const r=(size-stroke)/2,c=2*Math.PI*r,p=max>0?Math.min(1,Math.max(0,value/max)):0;
  return <span className="ring" style={{width:size,height:size}}><svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true"><circle cx={size/2} cy={size/2} r={r} className="ring-track" strokeWidth={stroke}/>
    <circle cx={size/2} cy={size/2} r={r} className={`ring-fill ${tone}`} strokeWidth={stroke} strokeDasharray={c} strokeDashoffset={c*(1-p)} transform={`rotate(-90 ${size/2} ${size/2})`}/></svg><span>{children}</span></span>;
}
export function Bar({value,max,tone='brand'}:{value:number;max:number;tone?:string}){
  return <span className={`bar ${tone}`}><i style={{width:`${max>0?Math.max(0,Math.min(100,value/max*100)):0}%`}}/></span>;
}
export function Section({title,action,children}:{title:string;action?:ReactNode;children:ReactNode}){
  return <section className="section"><div className="section-h"><h2>{title}</h2>{action}</div>{children}</section>;
}
export function Row({icon,tone='slate',title,sub,right,badge,onClick}:{icon:ReactNode;tone?:string;title:string;sub?:string;right?:ReactNode;badge?:number;onClick?:()=>void}){
  return <button className="row" onClick={onClick}><span className={`cat-icon t-${tone}`} aria-hidden="true">{icon}</span><span className="row-main"><strong>{title}</strong>{sub&&<small>{sub}</small>}</span>
    {badge?<span className="badge">{badge}</span>:null}{right===undefined?<ChevronRight size={18} className="chev"/>:right}</button>;
}
export function Empty({icon,title,text,action}:{icon:ReactNode;title:string;text:string;action?:ReactNode}){
  return <div className="empty"><span className="empty-icon">{icon}</span><h3>{title}</h3><p>{text}</p>{action}</div>;
}
export function Seg<T extends string>({value,options,onChange,label}:{value:T;options:[T,string][];onChange:(v:T)=>void;label:string}){
  return <div className="seg" role="radiogroup" aria-label={label}>{options.map(([v,l])=><button type="button" key={v} role="radio" aria-checked={value===v} className={value===v?'on':''} onClick={()=>onChange(v)}>{l}</button>)}</div>;
}
export function Toggle({label,sub,checked,onChange,disabled}:{label:string;sub?:string;checked:boolean;onChange:(v:boolean)=>void;disabled?:boolean}){
  return <label className="toggle"><span><strong>{label}</strong>{sub&&<small>{sub}</small>}</span><input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={e=>onChange(e.target.checked)}/><i aria-hidden="true"/></label>;
}
export function TxRow({t,onClick}:{t:Transaction;onClick:()=>void}){
  const {money,currency:code}=useMoney();
  const amount=['expense','refund'].includes(t.kind)?t.share:t.amount,isIn=inflow(t.kind),neutral=neutralKind(t.kind);
  const meta=[t.item,t.category||kindLabel[t.kind],t.account!=='Unspecified payment account'&&t.account,t.splitCount>1&&'Split 4 ways',t.source==='sms'&&'SMS'].filter(Boolean).join(' · ');
  return <button className="tx" onClick={onClick}><CatIcon category={t.category} kind={t.kind}/><span className="tx-main"><strong>{t.description}</strong><small>{meta}</small></span>
    <span className={`tx-amt ${isIn?'in':neutral?'neutral':''}`}>{isIn?'+':neutral?'':'−'}{money(amount)}{t.fx&&t.fx.currency!==code&&<small>{formatMinor(t.fx.minor,t.fx.currency)} {t.fx.currency}</small>}{t.needsReview&&<em>Check</em>}</span></button>;
}
export function MonthSwitch({months,month,setMonth}:{months:string[];month:string;setMonth:(m:string)=>void}){
  const i=months.indexOf(month);
  return <div className="month-switch"><button className="icon-btn" aria-label="Previous month" disabled={i>=months.length-1} onClick={()=>setMonth(months[i+1])}><ChevronLeft size={20}/></button>
    <strong aria-live="polite">{monthName(month)}</strong><button className="icon-btn" aria-label="Next month" disabled={i<=0} onClick={()=>setMonth(months[i-1])}><ChevronRight size={20}/></button></div>;
}

/* ---------- Android back: sheets and pages close before the app leaves ---------- */
const backStack:(()=>void)[]=[];
export function useBack(active:boolean,close:()=>void){
  const latest=useRef(close);
  useEffect(()=>{latest.current=close;});
  useEffect(()=>{if(!active)return;const fn=()=>latest.current();backStack.push(fn);return()=>{const i=backStack.lastIndexOf(fn);if(i>=0)backStack.splice(i,1);};},[active]);
}
export function goBack(){const top=backStack.at(-1);if(!top)return false;top();return true;}

export function Sheet({title,onClose,children,footer}:{title:string;onClose:()=>void;children:ReactNode;footer?:ReactNode}){
  useBack(true,onClose);
  useEffect(()=>{const old=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=old;};},[]);
  return <div className="sheet-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
    <section className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title"><div className="grab" aria-hidden="true"/>
      <header className="sheet-head"><h2 id="sheet-title">{title}</h2><button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><X size={20}/></button></header>
      <div className="sheet-body">{children}</div>{footer&&<footer className="sheet-foot">{footer}</footer>}</section></div>;
}

/* ---------- Trust: backup state is always one glance away ---------- */
export interface BackupState {enabled?:boolean;lastSuccess?:string;error?:string}
export function useBackup():BackupState&{protected:boolean}{
  const [s,setS]=useState<BackupState>({});
  useEffect(()=>{if(!isPhoneApp())return;const read=()=>{try{setS(JSON.parse(window.PaisaNative?.backupStatus?.()||'{}'));}catch{setS({error:'Backup status unavailable'});}};
    const first=setTimeout(read),timer=setInterval(read,4000);return()=>{clearTimeout(first);clearInterval(timer);};},[]);
  return {...s,protected:!isPhoneApp()||(!!s.enabled&&!s.error)};
}
export function TrustChip({onClick}:{onClick:()=>void}){
  const b=useBackup(),phone=isPhoneApp();
  return <button className={`trust-chip ${b.protected?'ok':'warn'}`} onClick={onClick}>{phone?<ShieldCheck size={15}/>:<Lock size={15}/>}{!phone?'On this computer':b.protected?'Backed up':'Not backed up'}</button>;
}
