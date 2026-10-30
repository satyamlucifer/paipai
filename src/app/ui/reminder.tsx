'use client';
import { useEffect, useState } from 'react';
import { BellRing } from 'lucide-react';
import { Row, Sheet, Toggle } from './kit';

type Settings={enabled:boolean;hour:number;minute:number;allowed:boolean};
const read=():Settings|null=>{try{const r=window.PaisaNative?.reminder?.();return r?{enabled:false,hour:21,minute:0,allowed:true,...JSON.parse(r)}:null;}catch{return null;}};
const TIMES=Array.from({length:12},(_,i)=>[18+(i>>1),i%2*30] as const); // 6:00 pm to 11:30 pm
const timeText=(h:number,m:number)=>new Date(Date.UTC(2026,0,1,h,m)).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit',timeZone:'UTC'});

/** Phone only: the evening reminder's row in More and its settings sheet. The notification itself is native (ReminderReceiver). */
export function ReminderRow(){
  const [s,setS]=useState<Settings|null>(null),[open,setOpen]=useState(false);
  useEffect(()=>{
    const refresh=()=>setS(read());refresh();
    window.paipaiReminder=refresh;window.addEventListener('paipai-resume',refresh); // after the permission prompt or Settings
    return()=>{delete window.paipaiReminder;window.removeEventListener('paipai-resume',refresh);};
  },[]);
  if(!s)return null;
  const set=(on:boolean,h=s.hour,m=s.minute)=>{window.PaisaNative?.setReminder?.(on,h,m);setS(read());};
  return <>
    <Row icon={<BellRing size={20}/>} tone="amber" title="Evening reminder" sub={!s.enabled?'Off · a nudge to log the day':s.allowed?`On · ${timeText(s.hour,s.minute)}`:'On, but notifications are off'} onClick={()=>setOpen(true)}/>
    {open&&<Sheet title="Evening reminder" onClose={()=>setOpen(false)} footer={<button className="btn primary" onClick={()=>setOpen(false)}>Done</button>}>
      <p className="note">One notification in the evening, only when something needs you: nothing logged today, entries to check, or a repeating payment due tomorrow. PaiPai builds it on this phone and sends nothing anywhere.</p>
      <Toggle label="Remind me" checked={s.enabled} onChange={v=>set(v)}/>
      <label className="field"><span>Time</span><select aria-label="Reminder time" value={`${s.hour}:${s.minute}`} disabled={!s.enabled} onChange={e=>{const [h,m]=e.target.value.split(':').map(Number);set(true,h,m);}}>
        {TIMES.map(([h,m])=><option key={`${h}:${m}`} value={`${h}:${m}`}>{timeText(h,m)}</option>)}</select></label>
      {s.enabled&&!s.allowed&&<p className="note warn">Notifications are off for PaiPai, so the reminder can’t show. <button className="link" onClick={()=>window.PaisaNative?.openAppSettings?.()}>Open app settings</button></p>}
    </Sheet>}
  </>;
}
