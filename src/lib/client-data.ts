import { z } from 'zod';
import { applyLocalChange, emptySnapshot, validateSnapshot, type Snapshot } from './mobile-store';
import { canonicalPayload, prepareReporting } from './reporting';
import { getRate } from './fx-client';
import { fingerprint, type RawSms } from '../capture/sms';

declare global {
  interface Window {PaisaNative?:{readSnapshot:()=>string;writeSnapshot:(data:string)=>string;exportFile:(name:string,mime:string,content:string)=>void;importFile:()=>void;chooseBackupFolder?:()=>void;backupStatus?:()=>string;smsStatus?:()=>string;requestSms?:()=>void;scanSms?:(since:string)=>void;openAppSettings?:()=>void;launchTarget?:()=>string;sharedText?:()=>string;
    /** Sign-in: the server address this build talks to, Google's account picker, and the session kept encrypted on the phone. */
    apiOrigin?:()=>string;dataOwner?:()=>string;claimDataOwner?:(id:string)=>string;signInWithGoogle?:(clientId:string,nonce:string)=>void;readAuth?:()=>string;saveAuth?:(token:string)=>void;clearAuth?:()=>void;
    /** The evening reminder: its settings (JSON), turning it on or off, and the summary it is built from. */
    reminder?:()=>string;setReminder?:(on:boolean,hour:number,minute:number)=>void;setReminderSummary?:(json:string)=>void};paisaBack?:()=>boolean;paisaImportResult?:(text:string,error:string)=>void;
    paipaiSms?:(json:string)=>void;paipaiSignIn?:(json:string)=>void;paipaiSmsPermission?:()=>void;paipaiResume?:()=>void;paipaiOpen?:()=>void;paipaiReminder?:()=>void}
}
export const isPhoneApp=()=>typeof window!=='undefined'&&!!window.PaisaNative;
const BROWSER_KEY='paipai-data';
/** The phone stores data natively; a browser keeps it in this browser's local storage. Sync reads and writes through this too. */
export const deviceStore={
  read():Snapshot{
    const raw=JSON.parse(isPhoneApp()?window.PaisaNative!.readSnapshot():localStorage.getItem(BROWSER_KEY)??JSON.stringify(emptySnapshot()));
    if(raw.error)throw new Error(raw.error);return validateSnapshot(raw);
  },
  write(next:Snapshot){
    const text=JSON.stringify({...next,version:2});
    if(isPhoneApp()){const result=JSON.parse(window.PaisaNative!.writeSnapshot(text));if(!result.ok)throw new Error(result.error||'Could not save on this phone. Your previous data is unchanged.');return;}
    try{localStorage.setItem(BROWSER_KEY,text);}catch{throw new Error('This browser could not save. Your previous data is unchanged.');}
  },
};
export async function readData():Promise<Snapshot> {return deviceStore.read();}
/** Reads, validates, changes and writes in one synchronous step, so two changes cannot interleave. */
let changes:Promise<unknown>=Promise.resolve();
/** Rates are fetched before the atomic write. If sync changed the ledger meanwhile, recalculate against its latest copy. */
export function changeData(payload:unknown):Promise<Snapshot> {
  const run=changes.then(async()=>{
    for(let attempt=0;attempt<5;attempt++){
      const before=deviceStore.read(),r=payload as {action?:string};
      const next=r.action==='ensure-reporting'?structuredClone(before):applyLocalChange(before,canonicalPayload(payload,before));
      const code=next.preferences?.baseCurrency||'INR';
      if(code!=='INR')next.preferences=await prepareReporting(next,code,getRate);
      if(JSON.stringify(deviceStore.read())!==JSON.stringify(before))continue;
      deviceStore.write(next);return next;
    }
    throw new Error('Your data changed while rates loaded. Please try saving again.');
  });
  changes=run.catch(()=>{});return run;
}
/** Phone app only: opens Android's file picker. Resolves with the file's text, or null when nothing was chosen. */
export function chooseBackupFile():Promise<string|null> {
  return new Promise((resolve,reject)=>{
    if(window.paisaImportResult){reject(new Error('A file picker is already open.'));return;}
    window.paisaImportResult=(text,error)=>{delete window.paisaImportResult;if(error)reject(new Error(error));else resolve(text||null);};
    try{window.PaisaNative!.importFile();}catch(e){delete window.paisaImportResult;reject(e);}
  });
}
/** Replaces everything stored here with an already validated backup. */
export async function replaceData(next:Snapshot):Promise<Snapshot> {next=validateSnapshot(next);deviceStore.write(next);return next;}
export function saveExport(filename:string,mime:string,content:string) {
  if(isPhoneApp()){window.PaisaNative!.exportFile(filename,mime,content);return;}
  const url=URL.createObjectURL(new Blob([content],{type:mime}));
  const a=document.createElement('a');a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url);
}
/** supported: this build can read SMS (the standard build cannot). blocked: Android will not show the prompt again (denied twice, or a restricted setting for a sideloaded app). */
export interface SmsStatus {supported:boolean;granted:boolean;asked:boolean;blocked:boolean;notifications:boolean;version:string}
export function smsStatus():SmsStatus {
  const off={supported:false,granted:false,asked:false,blocked:false,notifications:false,version:''};
  if(!isPhoneApp()||!window.PaisaNative!.smsStatus)return off;
  try{
    const s=JSON.parse(window.PaisaNative!.smsStatus()),granted=s.granted===true,asked=s.asked===true;
    return {supported:s.available!==false,granted,asked,blocked:asked&&!granted&&s.rationale!==true,notifications:s.notifications===true,version:String(s.version||'')};
  }catch{return {...off,supported:true};}
}
const smsList=z.array(z.object({id:z.string().regex(fingerprint),address:z.string().max(64),body:z.string().max(2000),date:z.number().int()})).max(5000);
let pendingScan:Promise<RawSms[]>|null=null;
/** Phone app only: business-sender SMS with an amount, received on or after the IST date. Parsing happens in src/capture/sms.ts. */
export function scanSms(since:string):Promise<RawSms[]> {
  if(pendingScan)return pendingScan;
  pendingScan=new Promise<RawSms[]>((resolve,reject)=>{
    window.paipaiSms=json=>{delete window.paipaiSms;try{const value=JSON.parse(json);if(value.error)throw new Error(value.error);resolve(smsList.parse(value));}catch(e){reject(e);}};
    try{window.PaisaNative!.scanSms!(String(Date.parse(since+'T00:00:00+05:30')));}catch(e){delete window.paipaiSms;reject(e);}
  }).finally(()=>{pendingScan=null;});
  return pendingScan;
}
