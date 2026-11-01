'use client';
import { useMoney } from '../ui/money';
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';

/* Desktop charts. Colours passed the dataviz validator against the white card (contrast, colour-blind separation):
 * this month PaiPai green, the comparison month blue. Text never wears a series colour; lines are 2px, end dots 4px
 * with a 2px surface ring, gridlines hairline, bars at most 24px with 4px rounded ends. */
export const SERIES={now:'#0B7A55',before:'#2a78d6'};

function useWidth<T extends HTMLElement>(){
  const ref=useRef<T>(null),[width,setWidth]=useState(0);
  useLayoutEffect(()=>{const el=ref.current;if(!el)return;const ro=new ResizeObserver(([e])=>setWidth(Math.round(e.contentRect.width)));ro.observe(el);return()=>ro.disconnect();},[]);
  return [ref,width] as const;
}
/** Round tick values (₹0, ₹20K, ₹40K…) that cover `max`. */
function ticks(max:number,count=4,scale=100){
  const raw=Math.max(max,scale)/count,pow=10**Math.floor(Math.log10(raw)),step=[1,2,2.5,5,10].map(m=>m*pow).find(s=>s>=raw)!;
  return Array.from({length:count+1},(_,i)=>i*step);
}
export const Legend=({items}:{items:[string,string,'line'|'rect'][]})=><div className="chart-legend">{items.map(([label,color,shape])=>
  <span key={label}><i className={shape} style={{background:color}}/>{label}</span>)}</div>;

interface LineProps {days:number;now:number[];before:number[];beforeName:string;budget?:number;label:(day:number)=>string}
/** Cumulative spending through the month: this month (to today), the previous month, and a straight budget line. */
export function SpendLine({days,now,before,beforeName,budget,label}:LineProps){
  const {money,short,scale}=useMoney();
  const [ref,w]=useWidth<HTMLDivElement>(),[hover,setHover]=useState<number|null>(null);
  const h=260,L=56,R=84,T=14,B=28,max=Math.max(...now,...before,budget||0,1),grid=ticks(max,4,scale),top=grid.at(-1)!;
  const x=(i:number)=>L+(days>1?i/(days-1):0)*Math.max(w-L-R,1),y=(v:number)=>T+(1-v/top)*(h-T-B);
  const path=(vals:number[])=>vals.map((v,i)=>`${i?'L':'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const last=now.length-1,prev=Math.min(before.length,days)-1;
  const pick=(e:PointerEvent<SVGSVGElement>)=>{const r=e.currentTarget.getBoundingClientRect();setHover(Math.max(0,Math.min(days-1,Math.round((e.clientX-r.left-L)/Math.max(w-L-R,1)*(days-1)))));};
  const key=(e:KeyboardEvent)=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();setHover(i=>Math.max(0,Math.min(days-1,(i??last)+(e.key==='ArrowRight'?1:-1))));}};
  const endsClash=last>=0&&prev>=0&&Math.abs(y(now[last])-y(before[prev]))<16&&Math.abs(x(last)-x(prev))<60;
  return <div className="chart" ref={ref}>
    <Legend items={[['This month',SERIES.now,'line'],[beforeName,SERIES.before,'line'],...(budget?[['Budget',"var(--muted)",'line'] as [string,string,'line']]:[])]}/>
    {w>0&&<svg width={w} height={h} role="img" aria-label="Cumulative spending this month and last month" tabIndex={0}
      onPointerMove={pick} onPointerLeave={()=>setHover(null)} onFocus={()=>setHover(last>=0?last:0)} onBlur={()=>setHover(null)} onKeyDown={key}>
      {grid.map(v=><g key={v}><line x1={L} x2={w-R} y1={y(v)} y2={y(v)} className="grid"/><text x={L-8} y={y(v)+4} textAnchor="end" className="tick">{short(v)}</text></g>)}
      {[1,8,15,22,days].map(d=><text key={d} x={x(d-1)} y={h-8} textAnchor="middle" className="tick">{d}</text>)}
      {budget?<g><line x1={x(0)} y1={y(0)} x2={x(days-1)} y2={y(budget)} className="ref"/><text x={x(days-1)+8} y={y(budget)+4} className="end muted">Budget {short(budget)}</text></g>:null}
      {prev>=0&&<path d={path(before.slice(0,days))} className="series" stroke={SERIES.before}/>}
      {last>=0&&<><path d={`${path(now)}L${x(last)},${y(0)}L${x(0)},${y(0)}Z`} fill={SERIES.now} opacity={0.1}/><path d={path(now)} className="series" stroke={SERIES.now}/></>}
      {prev>=0&&<circle cx={x(prev)} cy={y(before[prev])} r={4} fill={SERIES.before} className="dot"/>}
      {last>=0&&<circle cx={x(last)} cy={y(now[last])} r={4} fill={SERIES.now} className="dot"/>}
      {last>=0&&<text x={x(last)+8} y={y(now[last])+4} className="end">{short(now[last])}</text>}
      {prev>=0&&!endsClash&&<text x={x(prev)+8} y={y(before[prev])+4} className="end muted">{short(before[prev])}</text>}
      {hover!==null&&<line x1={x(hover)} x2={x(hover)} y1={T} y2={h-B} className="cross"/>}
    </svg>}
    {hover!==null&&w>0&&<div className="tip" style={{left:Math.min(x(hover)+12,w-190),top:T}}>
      <small>{label(hover+1)}</small>
      {hover<=last&&<span><i style={{background:SERIES.now}}/><b>{money(now[hover])}</b> this month</span>}
      {hover<=prev&&<span><i style={{background:SERIES.before}}/><b>{money(before[hover])}</b> {beforeName}</span>}
      {budget?<span><i style={{background:'var(--muted)'}}/><b>{money(Math.round(budget*(hover+1)/days))}</b> budget pace</span>:null}
    </div>}
    <table className="sr-only"><caption>Spending to date by day</caption><thead><tr><th>Day</th><th>This month</th><th>{beforeName}</th></tr></thead>
      <tbody>{Array.from({length:days},(_,i)=><tr key={i}><td>{i+1}</td><td>{i<=last?money(now[i]):''}</td><td>{i<=prev?money(before[i]):''}</td></tr>)}</tbody></table>
  </div>;
}

/** Ranked amounts as thin horizontal bars, every value labelled at the bar's end. */
export function BarList({items,onPick}:{items:{key:string;label:ReactNode;value:number;note?:string}[];onPick?:(key:string)=>void}){
  const {money}=useMoney();
  const max=Math.max(...items.map(i=>i.value),1);
  return <ul className="barlist">{items.map(i=><li key={i.key}><button type="button" disabled={!onPick} onClick={()=>onPick?.(i.key)}>
    <span className="bl-label">{i.label}</span><span className="bl-track"><i style={{width:`${Math.max(2,i.value/max*100)}%`}}/></span>
    <b className="tabular">{money(i.value)}</b></button>{i.note&&<small>{i.note}</small>}</li>)}</ul>;
}

/** One value per month as columns, the latest highlighted and labelled; the others show on hover or focus. */
export function Columns({items}:{items:{label:string;value:number}[]}){
  const {money,short,scale}=useMoney();
  const [ref,w]=useWidth<HTMLDivElement>(),[hover,setHover]=useState<number|null>(null);
  const h=220,L=56,R=12,T=24,B=28,grid=ticks(Math.max(...items.map(i=>i.value),1),4,scale),top=grid.at(-1)!;
  const band=(w-L-R)/Math.max(items.length,1),bw=Math.min(24,band*0.5),y=(v:number)=>T+(1-v/top)*(h-T-B);
  const col=(i:number,v:number)=>{const x0=L+band*i+(band-bw)/2,y0=y(v),base=y(0),r=Math.min(4,base-y0);
    return `M${x0},${base}V${y0+r}Q${x0},${y0} ${x0+r},${y0}H${x0+bw-r}Q${x0+bw},${y0} ${x0+bw},${y0+r}V${base}Z`;};
  const shown=hover??items.length-1;
  return <div className="chart" ref={ref}>{w>0&&<svg width={w} height={h} role="img" aria-label="Spending by month">
    {grid.map(v=><g key={v}><line x1={L} x2={w-R} y1={y(v)} y2={y(v)} className="grid"/><text x={L-8} y={y(v)+4} textAnchor="end" className="tick">{short(v)}</text></g>)}
    {items.map((it,i)=><g key={it.label} tabIndex={0} onPointerEnter={()=>setHover(i)} onPointerLeave={()=>setHover(null)} onFocus={()=>setHover(i)} onBlur={()=>setHover(null)}>
      <rect x={L+band*i} y={T} width={band} height={h-T-B} fill="transparent"/>
      {it.value>0&&<path d={col(i,it.value)} fill={SERIES.now} opacity={i===shown?1:0.55}/>}
      <text x={L+band*i+band/2} y={h-8} textAnchor="middle" className="tick">{it.label}</text>
      {i===shown&&<text x={L+band*i+band/2} y={y(it.value)-8} textAnchor="middle" className="end">{short(it.value)}</text>}
    </g>)}
  </svg>}
  <table className="sr-only"><caption>Spending by month</caption><tbody>{items.map(i=><tr key={i.label}><td>{i.label}</td><td>{money(i.value)}</td></tr>)}</tbody></table></div>;
}
