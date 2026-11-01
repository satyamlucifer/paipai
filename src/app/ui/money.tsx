'use client';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { currencySymbol, formatMinor, minorDigits, minorScale } from '@/lib/currency';
const MoneyContext=createContext('INR');
export function MoneyProvider({currency,children}:{currency:string;children:ReactNode}){return <MoneyContext value={currency}>{children}</MoneyContext>;}
export function useMoney(){
  const code=useContext(MoneyContext);
  return useMemo(()=>({currency:code,scale:minorScale(code),digits:minorDigits(code),symbol:currencySymbol(code),money:(n:number)=>formatMinor(n,code,true),short:(n:number)=>{
    const r=Math.abs(n)/minorScale(code),f=(v:number,u:string)=>`${Number(v.toFixed(v>=100?0:1))}${u}`;
    if(code!=='INR'&&r<1000)return formatMinor(n,code,true);
    const value=code==='INR'?(r>=1e7?f(r/1e7,'Cr'):r>=1e5?f(r/1e5,'L'):r>=1e3?f(r/1e3,'K'):String(Math.round(r))):(r>=1e9?f(r/1e9,'B'):r>=1e6?f(r/1e6,'M'):r>=1e3?f(r/1e3,'K'):String(Math.round(r)));
    return `${n<0?'−':''}${currencySymbol(code)}${value}`;
  }}),[code]);
}
