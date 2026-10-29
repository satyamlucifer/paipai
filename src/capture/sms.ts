import { defaultAccounts, parseMoney, peopleOf, type Kind, type Transaction } from '../lib/ledger';
import { hintCategory, payeeKey, remembered, vpaIn, type CommunityHint } from '../lib/payees';
import { suggestCategory } from '../lib/personal';
import type { Snapshot } from '../lib/mobile-store';

/* Generic tokens (currency amounts, debit/credit verbs, masked numbers, references, "to/at/from/by" payees)
 * plus payee shapes confirmed by a masked analysis of the owner's own money SMS on 29 Oct 2026 (ICICI, SBI UPI,
 * IDFC FIRST, Axis cards, SBI Card, Amazon Pay). Add a shape only after seeing it in a real message.
 * Every result waits for the user's tap. */
export interface RawSms {id:string;address:string;body:string;date:number}
export interface CaptureState {since:string;seen:string[];accounts:Record<string,string>}
export type Direction='debit'|'credit';
type Read={ok:true;amount:number;direction:Direction;masked:string|null;ref:string|null;payee:string;vpa:string|null};
export type Parsed=Read|{ok:false;reason:string};
export interface Suggestion {ids:string[];time:number;date:string;sender:string;issuer:string;body:string;amount:number;direction:Direction;kind:Kind;payee:string;masked:string|null;ref:string|null;category:string|null;account:string;destination:string;person:string|null;match:Transaction|null;
  /** UPI ID or payee name; with what you chose for it last time (memory) or what other users agree on (community). */
  payeeId:string;description:string|null;tags:string[];item:string;hint:'memory'|'community'|null;hintUsers:number}
export type Hints=Record<string,CommunityHint>;
type IssuerType='bank'|'card'|'wallet';

export const fingerprint=/^[0-9a-f]{16}$/;
/** A new install reads messages from the start of last month. */
export const defaultCapture=(now=Date.now()):CaptureState=>{const d=new Date(istDate(now)+'T12:00:00Z');d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-1);return {since:d.toISOString().slice(0,10),seen:[],accounts:{}};};
const UNKNOWN='Unspecified payment account';
/** DLT sender IDs ("JD-ICICIT-S") name the issuer. Other senders (exchanges, telecoms, shops) are ignored:
 * they repeat a payment the bank already reported, or are not payments at all. */
const ISSUERS:[RegExp,string,IssuerType][]=[
  [/SBICRD|MYSBIC|SBICAR/,'SBI Card','card'],[/ICICI/,'ICICI','bank'],[/HDFC/,'HDFC','bank'],[/SBI/,'SBI','bank'],[/AXIS/,'Axis','bank'],[/IDFC/,'IDFC FIRST','bank'],
  [/KOTAK/,'Kotak','bank'],[/YESB/,'Yes Bank','bank'],[/PNB/,'PNB','bank'],[/CANB/,'Canara','bank'],[/UNIONB|UBOI/,'Union Bank','bank'],[/BOB|BARODA/,'Bank of Baroda','bank'],
  [/INDUS/,'IndusInd','bank'],[/FEDBNK|FEDFIB/,'Federal','bank'],[/RBL/,'RBL','bank'],[/AUBANK|AUSFB/,'AU','bank'],[/IDBI/,'IDBI','bank'],[/SSFB/,'Suryoday','bank'],
  [/AMEX/,'Amex','card'],[/ONECRD|ONECARD/,'OneCard','card'],[/JTEDGE|JUPITR/,'Jupiter','card'],
  [/QCAMZN|AMZNPY/,'Amazon Pay','wallet'],[/PAYTM/,'Paytm','wallet'],[/PHONPE/,'PhonePe','wallet'],[/MOBIKW/,'MobiKwik','wallet'],
  [/BNK|BANK|CARD|CRD/,'','bank'],
];
const BODY_ISSUERS:[RegExp,string][]=[[/\bICICI\b/i,'ICICI'],[/\bHDFC\b/i,'HDFC'],[/\bSBI\b/i,'SBI'],[/\bAxis\b/i,'Axis'],[/\bIDFC\b/i,'IDFC FIRST'],[/\bKotak\b/i,'Kotak']];
export function senderInfo(address:string):{issuer:string;type:IssuerType}|null{
  const header=address.toUpperCase().replace(/^[A-Z]{2}-/,'').replace(/-[A-Z]$/,'');
  const hit=ISSUERS.find(([rule])=>rule.test(header));
  return hit?{issuer:hit[1],type:hit[2]}:null;
}
function issuerOf(sms:RawSms):{issuer:string;type:IssuerType}{
  const info=senderInfo(sms.address);if(info?.issuer)return info;
  return {issuer:BODY_ISSUERS.find(([rule])=>rule.test(sms.body))?.[1]||'',type:info?.type||'bank'};
}
const CURRENCY=/(?:₹|\bRs\.?|\bINR)\s*(\d[\d,]*(?:\.\d+)?)/gi;
const NOT_PAYMENT=/(bal|balance|limit|lmt|available|outstanding)\b[\s:.-]*(is\s*)?$/i;
const FUTURE=/\b(will|to|shall|can) be (debited|credited|deducted|charged|paid|sent|transferred|refunded)\b/gi;
const DONE=/\b(debited|credited|spent|withdrawn|deducted|received|sent|paid|transferred|purchased?|refunded|reversed|successful(ly)?)\b/i;
const DEBIT=/\b(debited|debit|spent|sent|paid|withdrawn|purchased?|transferred|deducted|dr)\b/i;
const CREDIT=/\b(credited|credit|received|deposited|refunded|refund|reversed|reversal|cashback|cr)\b/i;
// Collect requests and bill reminders say "received" or "ignore if paid", so these never count as payments.
const NEVER:[RegExp,string][]=[
  [/collect request|\bhas requested\b|\brequested (money|payment)\b/i,'Payment request, not a payment'],
  [/\bis due\b|\bdue on\b|\b(min(imum)?|total) (amt|amount) due\b/i,'Reminder or future payment'],
];
// Applied only when no completed-payment verb is present, so a "Never share your OTP" footer on a real debit still counts.
const SKIPS:[RegExp,string][]=[
  [/\bOTP\b|one[- ]time password|verification code|\bpasscode\b/i,'One-time password'],
  [/will be (debited|deducted|charged|credited|refunded)|\bdue (by|date)\b|bill (is )?generated|statement|\breminder\b|\bscheduled\b|\binitiated\b/i,'Reminder or future payment'],
  [/\brequested\b|\brequest from\b/i,'Payment request, not a payment'],
  [/\boffers?\b|cashback (of )?up ?to|pre-?approved|\beligible\b|apply now|\bwin\b|\bvoucher\b|limit (increase|enhance)/i,'Offer or promotion'],
];
// Payee shapes seen in real messages, most specific first, each for one direction (null: either).
const SHAPES:[RegExp,Direction|null][]=[
  [/;\s*([^;]{2,60}?)\s+credited\b/i,'debit'],                                    // ICICI, IDFC FIRST UPI: "on 28-Oct-26; NAME credited."
  [/\bon\s+\d{1,2}-?[A-Za-z]{3}-?\d{2,4}\s+on\s+(.{2,60}?)(?:\.\s|\s+Avl\b)/i,'debit'],  // ICICI card: "on 28-Oct-26 on MERCHANT. Avl Limit"
  [/\b\d{1,2}:\d{2}(?::\d{2})?\s+(?:IST\s+)?(.{2,60}?)\s+Avl\b/i,'debit'],         // Axis card: "28-10-26 10:20:30 MERCHANT Avl Limit"
  [/\bUPI\/(?:P2[AM]|CR|DR)\/\d+\/([^/]{2,40})/i,null],                            // NPCI narration: "UPI/P2M/ref/NAME"
];
const PAYEE=/\b(to|at|towards|from|by)\s+(?=((?:vpa\s+)?[\w@&'/-]+(?:[ .][\w@&'/-]+){0,5}))/gi;
const STOP=new Set(['on','via','ref','refno','upi','using','thru','through','with','avl','bal','txn','is','has','was','dated','date','and','in','of','for','info','rrn','imps','neft','not','if','call','to','from','at','by','your','a/c']);
const istDate=(ms:number)=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(ms));
const normal=(body:string)=>body.replace(/\s+/g,' ').trim(); // Axis and others split one alert over several lines.

function amountOf(text:string):number|null{
  for(const m of text.matchAll(CURRENCY)){
    if(NOT_PAYMENT.test(text.slice(Math.max(0,m.index-25),m.index)))continue;
    try{const n=parseMoney(m[1]);if(n>0)return n;}catch{/* Not a plain rupee amount; try the next one. */}
  }
  const bare=/\b(?:debited|credited)\s+by\s+(\d[\d,]*(?:\.\d+)?)\b/i.exec(text); // SBI UPI: "debited by 450.0", no currency sign
  try{return bare?parseMoney(bare[1])||null:null;}catch{return null;}
}
function directionOf(text:string):Direction|null{
  const clean=text.replace(/\b(credit|debit)\s+card\b/gi,'card').replace(/\bcredit\s+limit\b/gi,'limit');
  const d=clean.search(DEBIT),c=clean.search(CREDIT);
  if(d<0&&c<0)return /\bpayment of\b.*\bsuccessful/i.test(clean)?'debit':null; // Wallets: "Payment of Rs 120 ... is successful at SHOP"
  return d>=0&&(c<0||d<c)?'debit':'credit';
}
const maskedOf=(b:string)=>{const m=/(?:[xX*]{2,}|(?:a\/c|acct|account|card)\s*(?:no\.?\s*)?[xX*]+)\s?(\d{3,6})\b/i.exec(b)||/\bending(?: with)?\s*(\d{4})\b/i.exec(b);return m?'XX'+m[1].slice(-4):null;};
const refOf=(b:string)=>/\b(?:UPI|IMPS|NEFT|RTGS|RRN|Ref(?:erence)?|Txn)\b[^\d]{0,20}(\d{9,18})\b/i.exec(b)?.[1]||null;
function tidy(raw:string){
  let name=raw.trim().replace(/[.,;:]+$/,'');
  if(name.includes('@'))name=name.split('@')[0].replace(/[._-]+/g,' ').trim();
  if(!name||name.length>60||/^(your|a\/?c|ac|acct|account|card|bank|beneficiary|merchant|rs|inr|[x*]+\d*|\d+)\b/i.test(name))return '';
  return name===name.toUpperCase()||name===name.toLowerCase()?name.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()):name;
}
function cleanPayee(raw:string){
  const words:string[]=[];
  for(const word of raw.replace(/^vpa\s+/i,'').split(/\s+/)){
    const bare=word.replace(/[.,;:]+$/,'');
    if(!bare||STOP.has(bare.toLowerCase())||/^\d{1,2}[-/]/.test(bare))break;
    words.push(bare);if(bare!==word)break; // Punctuation ended the phrase.
  }
  return tidy(words.join(' '));
}
function payeeOf(text:string,direction:Direction){
  for(const [rule,dir] of SHAPES){if(dir&&dir!==direction)continue;const m=rule.exec(text),name=m?tidy(m[1]):'';if(name)return name;}
  const found=[...text.matchAll(PAYEE)].map(m=>({key:m[1].toLowerCase(),name:cleanPayee(m[2])})).filter(f=>f.name);
  const preferred=direction==='debit'?['to','at','towards']:['from','by'],hit=(found.find(f=>preferred.includes(f.key))||found[0])?.name;
  if(hit)return hit;
  const vpa=/\b[a-z0-9._-]{2,}@[a-z]{2,}\b/i.exec(text);return vpa?tidy(vpa[0]):'';
}

export function parseSms(body:string):Parsed{
  const text=normal(body),amount=amountOf(text);if(amount===null)return {ok:false,reason:'No amount'};
  for(const [rule,reason] of NEVER)if(rule.test(text))return {ok:false,reason};
  const done=text.replace(FUTURE,' ');
  if(/\b(failed|declined|unsuccessful)\b/i.test(text)&&!/\b(credited|refunded|reversed)\b/i.test(text))return {ok:false,reason:'Failed or declined payment'};
  if(!DONE.test(done))for(const [rule,reason] of SKIPS)if(rule.test(text))return {ok:false,reason};
  const direction=directionOf(done);if(!direction)return {ok:false,reason:'No debit or credit word'};
  return {ok:true,amount,direction,masked:maskedOf(text),ref:refOf(text),payee:payeeOf(text,direction),vpa:vpaIn(text)};
}

type Data=Pick<Snapshot,'transactions'|'categories'|'capture'>;
function classify(p:Read,body:string,data:Data):Pick<Suggestion,'kind'|'category'|'destination'|'person'>{
  const b=body.toLowerCase(),named=(kind:string,rule:RegExp)=>data.categories.find(c=>c.kind===kind&&rule.test(c.name))?.name;
  const learned=(kind:string)=>p.payee&&suggestCategory(p.payee,data.transactions,data.categories,kind)||null;
  const as=(kind:Kind,category:string|null=null,destination='',person:string|null=null)=>({kind,category,destination,person});
  if(/upi ?lite/.test(b))return as('transfer',null,'UPI Lite');
  if(/credit card|card (bill|payment|dues)/.test(b)&&/payment|bill|towards|dues/.test(b)&&!/\b(spent|purchase)/.test(b))return as('card_payment',null,'Credit card');
  if(p.direction==='debit'){
    const sip=named('savings',/\bsip\b|mutual/i),rd=named('savings',/^rd\b|recurring/i);
    if(/\bsip\b|mutual fund|\bmf\b/.test(b)&&sip)return as('savings',sip);
    if(/\brd\b|recurring deposit/.test(b)&&rd)return as('savings',rd);
    return as('expense',learned('expense')||(/\bemi\b|\bloan\b/.test(b)&&named('expense',/\bemi\b|loan/i))||null);
  }
  // Money from someone you split with is them settling up. Every word of their name must appear in the payee.
  const words=p.payee.toLowerCase().split(/\s+/),person=peopleOf(data.transactions).find(f=>f.toLowerCase().split(/\s+/).every(w=>words.includes(w)))||null;
  const salary=named('income',/salary/i),interest=named('income',/interest/i),rd=named('savings',/^rd\b|recurring/i);
  if(/salary|\bsal\b|payroll/.test(b)&&salary)return as('income',salary);
  if(/\binterest\b/.test(b)&&interest)return as('income',interest);
  if(/deposit a\/c|recurring deposit|fixed deposit/.test(b)&&rd)return as('savings',rd);
  if(person)return as('settle_up',null,'',person);
  if(/refund|revers/.test(b))return as('refund',learned('refund'));
  const cashback=named('income',/cashback|reward/i);
  if(/cashback|reward/.test(b)&&cashback)return as('income',cashback);
  return as('income',learned('income')||named('income',/^other income$|^income \/ other$/i)||null);
}
/** The account an SMS speaks for: your earlier choice for that masked number, else your only matching account
 * at that issuer (an HDFC debit → your one HDFC account), else a new name. */
function accountFor(issuer:string,type:IssuerType,card:boolean,masked:string|null,data:Data){
  if(!issuer)return UNKNOWN;
  const key=issuer.toLowerCase().split(' ')[0],digits=masked?.slice(2);
  const mine=[...new Set([...defaultAccounts,...data.transactions.map(t=>t.account)])].filter(a=>a!==UNKNOWN&&a.toLowerCase().includes(key)&&/card/i.test(a)===card);
  const pick=mine.length===1?mine[0]:mine.find(a=>digits&&a.includes(digits));if(pick)return pick;
  const tail=digits?` ••${digits}`:'';
  return type==='wallet'?`${issuer} balance`:/card/i.test(issuer)?`${issuer}${tail}`:`${issuer} ${card?'Credit Card':'A/c'}${tail}`;
}
/** Your last choice for this payee, else what other users agree on (payments only), else nothing. */
function learnedFor(p:Read,c:Pick<Suggestion,'kind'|'category'>,data:Data,hints:Hints):Pick<Suggestion,'payeeId'|'description'|'tags'|'item'|'hint'|'hintUsers'|'category'>{
  const payeeId=payeeKey(p.vpa,p.payee),mine=remembered(payeeId,data.transactions),none={payeeId,description:null,tags:[],item:'',hint:null,hintUsers:0,category:c.category};
  const usable=(name:string|null)=>!!name&&data.categories.some(x=>x.name===name&&x.kind===(c.kind==='refund'?'expense':c.kind));
  if(mine&&mine.kind===c.kind)return {...none,description:mine.description,tags:mine.tags,item:mine.item,hint:'memory',category:usable(mine.category)?mine.category:c.category};
  const shared=p.vpa&&c.kind==='expense'?hints[p.vpa]:undefined;
  if(shared)return {...none,tags:shared.tags,hint:'community',hintUsers:shared.users,category:hintCategory(shared,data.categories,c.kind)??c.category};
  return none;
}
function suggestion(sms:RawSms,p:Read,data:Data,cap:CaptureState,hints:Hints={}):Suggestion{
  const c=classify(p,sms.body,data),text=normal(sms.body),{issuer,type}=issuerOf(sms);
  const card=type==='card'||/credit card/i.test(text)||/\bcard\b/i.test(text)&&/\b(avl|available)\.?\s*(limit|lmt)\b/i.test(text);
  const own=(p.masked&&cap.accounts[p.masked])||accountFor(issuer,type,card,p.masked,data);
  const cardSide=c.kind==='card_payment'&&p.direction==='credit'; // The masked number is the card being paid.
  return {ids:[sms.id],time:sms.date,date:istDate(sms.date),sender:sms.address,issuer,body:sms.body,amount:p.amount,direction:p.direction,payee:p.payee,masked:p.masked,ref:p.ref,match:null,
    ...c,...learnedFor(p,c,data,hints),account:cardSide?UNKNOWN:own,destination:cardSide?(own!==UNKNOWN?own:c.destination):c.destination};
}
/** One payment can produce two SMS: the same reference, a debit and credit between your own accounts minutes apart, or both sides of a card bill. */
function mergeInto(out:Suggestion[],s:Suggestion){
  const twin=out.find(p=>p.amount===s.amount&&(!!s.ref&&p.ref===s.ref||p.sender!==s.sender&&(Math.abs(p.time-s.time)<=6e5||p.kind==='card_payment'&&s.kind==='card_payment'&&Math.abs(p.time-s.time)<=2592e5)));
  if(!twin){out.push(s);return;}
  twin.ids.push(...s.ids);twin.payee||=s.payee;
  if(!twin.hint&&s.hint)Object.assign(twin,{payeeId:s.payeeId,description:s.description,tags:s.tags,item:s.item,hint:s.hint,hintUsers:s.hintUsers,category:twin.category??s.category});
  const debit=[twin,s].find(x=>x.direction==='debit'),credit=[twin,s].find(x=>x.direction==='credit');
  if(twin.kind==='card_payment'||s.kind==='card_payment'){Object.assign(twin,{kind:'card_payment',category:null,person:null});if(debit)twin.account=debit.account;if(credit?.kind==='card_payment')twin.destination=credit.destination;}
  else if([twin,s].some(x=>x.kind==='savings'))Object.assign(twin,{kind:'savings',category:[twin,s].find(x=>x.kind==='savings')!.category,person:null,direction:'debit',account:debit?.account??twin.account,destination:''});
  else if(debit&&credit)Object.assign(twin,{kind:'transfer',category:null,person:null,direction:'debit',account:debit.account,destination:credit.account!==UNKNOWN&&credit.account!==debit.account?credit.account:'Other account'});
}
const inflow=(kind:string)=>['income','settle_up','refund'].includes(kind);
export function buildInbox(raw:RawSms[],data:Data,hints:Hints={}):{ready:Suggestion[];skipped:{sms:RawSms;reason:string}[]}{
  const cap=data.capture||defaultCapture(),from=Date.parse(cap.since+'T00:00:00+05:30');
  const handled=new Set([...cap.seen,...data.transactions.flatMap(t=>t.captureId?[t.captureId]:[])]);
  const merged:Suggestion[]=[],skipped:{sms:RawSms;reason:string}[]=[];
  for(const sms of [...raw].sort((a,b)=>a.date-b.date)){
    if(sms.date<from||!senderInfo(sms.address))continue; // Not a bank, card or wallet.
    const p=parseSms(sms.body);
    if(p.ok)mergeInto(merged,suggestion(sms,p,data,cap,hints));else if(p.reason!=='No amount'&&!handled.has(sms.id))skipped.push({sms,reason:p.reason});
  }
  // A group is handled when any of its messages was added, linked or ignored.
  const open=merged.filter(s=>!s.ids.some(id=>handled.has(id))),used=new Set<string>();
  for(const s of open){
    s.match=data.transactions.find(t=>!t.deleted&&!t.captureId&&!used.has(t.id)&&t.amount===s.amount&&inflow(t.kind)===inflow(s.kind)&&Math.abs(Date.parse(t.date)-Date.parse(s.date))<=864e5)||null;
    if(s.match)used.add(s.match.id);
  }
  return {ready:open.reverse(),skipped:skipped.reverse()};
}
const categorized=(kind:string)=>['expense','refund','income','savings'].includes(kind);
export const isReady=(s:Suggestion)=>!s.match&&s.account!==UNKNOWN&&s.destination!==s.account&&(!categorized(s.kind)||!!s.category);
const describe=(s:Suggestion)=>s.description||s.payee||(s.kind==='card_payment'?'Card bill payment':s.kind==='transfer'?`Transfer to ${s.destination}`:`${s.direction==='debit'?'Payment':'Money received'} · ${s.sender}`);
/** The `save` payload for a suggestion, validated again by makeTransaction. */
export function entryFor(s:Suggestion,id:string){
  return {action:'save',id,date:s.date,description:describe(s),amount:(s.amount/100).toFixed(2),kind:s.kind,category:categorized(s.kind)?s.category:null,account:s.account,destination:s.destination,person:s.person,splitCount:1,oneTime:false,note:`From SMS · ${s.sender}`,reviewed:true,
    item:s.item||undefined,tags:s.tags,payeeId:s.payeeId||undefined};
}
export function draftFor(s:Suggestion,id:string):Transaction{
  return {id,date:s.date,description:describe(s),kind:s.kind,category:s.category,group:null,amount:s.amount,share:s.amount,splitCount:1,oneTime:false,needsReview:false,account:s.account,destination:s.destination,person:s.person,
    note:`From SMS · ${s.sender}`,source:'sms',confidence:'From SMS',lateNight:false,fee:0,paidVia:'',reviewReasons:[],item:s.item,tags:s.tags,payeeId:s.payeeId||undefined};
}
/** Stable 64-bit FNV-1a fingerprint of shared or pasted text, so the same SMS is never added twice. */
export function textFingerprint(text:string){
  let h=0xcbf29ce484222325n;
  for(const byte of new TextEncoder().encode(text.trim())){h^=BigInt(byte);h=h*0x100000001b3n&0xffffffffffffffffn;}
  return h.toString(16).padStart(16,'0');
}
/** A suggestion from SMS text the user shared from Messages or pasted: no SMS permission involved. */
export function fromText(text:string,data:Data,now=Date.now(),hints:Hints={}):Suggestion{
  const body=text.trim().slice(0,2000),sms:RawSms={id:textFingerprint(body),address:'Shared SMS',body,date:now},p=parseSms(body);
  return p.ok?suggestion(sms,p,data,data.capture||defaultCapture(),hints):rescue(sms,data,hints);
}
/** Best-effort draft for a skipped message the user wants to add anyway. */
export function rescue(sms:RawSms,data:Data,hints:Hints={}):Suggestion{
  const text=normal(sms.body),direction=directionOf(text.replace(FUTURE,' '))||'debit';
  return suggestion(sms,{ok:true,amount:amountOf(text)||0,direction,masked:maskedOf(text),ref:refOf(text),payee:payeeOf(text,direction),vpa:vpaIn(text)},data,data.capture||defaultCapture(),hints);
}
