import { convertMinor, foreignShare, fxSchema, parseMinor, invertRate, minorText } from './currency';
import { preferencesSchema, type Preferences } from './preferences';
import { personalSchema, defaultCategories, defaultPersonal, personalActions, updatePersonal, type PersonalState } from './personal';
import { z } from 'zod';
import { parseMoney, peopleOf, postingsFor, type Category, type Transaction } from './ledger';
import { statementMatches, statementRowSchema } from '../imports/statement';
import { possibleDuplicates } from './duplicates';
import { ASSET_KINDS, holdingSchema, importStatement, parseUnits, portfolioSchema, type Portfolio } from './portfolio';
import { makeTransaction } from './validation';
import { defaultCapture, fingerprint, type CaptureState } from '../capture/sms';

export interface HistoryMonth {rows:number;first_date:string;last_date:string;recorded_paise:number;consumption_paise:number;groups:Record<string,number>;categories:Record<string,number>}
export interface Snapshot {version?:1|2;personal?:PersonalState;preferences?:Preferences;imports?:{seen:string[]};portfolio?:Portfolio;capture?:CaptureState;transactions:Transaction[];categories:Category[];candidates:{transaction:Transaction;possibleMatch:string;reason:string}[];analysis:{months:Record<string,HistoryMonth>}}

const amountSchema=z.number().int().min(0).max(100_000_000_000);
const dateSchema=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value=>{
  const date=new Date(value+'T12:00:00Z');
  return !Number.isNaN(date.getTime())&&date.toISOString().slice(0,10)===value;
},'Use a real date.');
const transactionSchema=z.object({
  id:z.string().min(1),date:dateSchema,description:z.string().min(1),
  kind:z.enum(['expense','income','savings','transfer','deposit','card_payment','settle_up','refund']),
  category:z.string().nullable(),group:z.string().nullable(),amount:amountSchema,share:amountSchema,
  splitCount:z.number().int().min(1).max(20),oneTime:z.boolean(),needsReview:z.boolean(),account:z.string().min(1),
  destination:z.string(),person:z.string().nullable(),note:z.string(),source:z.string(),confidence:z.string(),
  lateNight:z.boolean(),fee:amountSchema,paidVia:z.string(),deleted:z.boolean().optional(),reviewReasons:z.array(z.string()),
});
export const extendedTransactionSchema=transactionSchema.extend({fx:fxSchema.optional(),bankReference:z.string().max(120).optional(),keepSeparate:z.array(z.string().min(1).max(100)).max(50).optional(),updatedAt:z.number().int().min(0).optional(),item:z.string().max(120).optional(),location:z.string().max(80).optional(),tags:z.array(z.string().max(60)).max(12).optional(),scope:z.enum(['personal','business']).optional(),incomeStream:z.string().max(100).optional(),essential:z.boolean().optional(),captureId:z.string().regex(fingerprint).optional(),splitWith:z.array(z.string().min(1).max(40)).max(19).optional(),payeeId:z.string().min(1).max(200).optional()});
export const snapshotSchema=z.object({version:z.union([z.literal(1),z.literal(2)]).optional(),personal:personalSchema.optional(),preferences:preferencesSchema.optional(),imports:z.object({seen:z.array(z.string().regex(fingerprint)).max(100000)}).optional(),portfolio:portfolioSchema.optional(),
  capture:z.object({since:dateSchema,seen:z.array(z.string().regex(fingerprint)).max(100000),accounts:z.record(z.string().regex(/^XX\d{3,4}$/),z.string().min(1).max(100))}).optional(),transactions:z.array(extendedTransactionSchema),
  categories:z.array(z.object({name:z.string().min(1),group:z.string().min(1),kind:z.enum(['expense','savings','income']),monthly_budget_paise:amountSchema,legacy_names:z.array(z.string())})),
  candidates:z.array(z.object({transaction:extendedTransactionSchema,possibleMatch:z.string(),reason:z.string()})),
  analysis:z.object({months:z.record(z.string(),z.object({rows:z.number(),first_date:z.string(),last_date:z.string(),recorded_paise:z.number(),consumption_paise:z.number(),groups:z.record(z.string(),z.number()),categories:z.record(z.string(),z.number())}).passthrough())}).passthrough(),
});
export const emptySnapshot=():Snapshot=>({version:2,transactions:[],categories:defaultCategories(),candidates:[],analysis:{months:{}}});
export function validateSnapshot(value:unknown):Snapshot {
  const result=snapshotSchema.parse(value);
  // Older versions split with fixed, unnamed shares: name them after the people you settled up with, once.
  const known=peopleOf(result.transactions);
  for(const t of [...result.transactions,...result.candidates.map(c=>c.transaction)])
    if(t.splitCount>1&&!t.splitWith)t.splitWith=Array.from({length:t.splitCount-1},(_,i)=>known[i]||`Person ${i+2}`);
  const pref=result.preferences;
  if(pref){
    if(pref.baseCurrency!=='INR'&&(!pref.budgetQuote||pref.budgetQuote.from!=='INR'||pref.budgetQuote.to!==pref.baseCurrency))throw new Error('Missing reporting currency conversion.');
    for(const [key,q] of Object.entries(pref.rates))if(key!==`${q.from}:${q.to}:${q.requestedDate}`)throw new Error('Invalid saved exchange-rate key.');
  }
  const ids=new Set<string>();
  const categories=new Map<string,Category>();
  for(const category of result.categories){
    if(categories.has(category.name))throw new Error('Duplicate category in saved data.');
    categories.set(category.name,category);
  }
  // Held candidates must be as usable as posted records: resolving one later must
  // not silently drop a colliding identifier or introduce an invalid ledger row.
  for(const t of [...result.transactions,...result.candidates.map(c=>c.transaction)]){
    if(ids.has(t.id))throw new Error('Duplicate transaction identifier in saved data.');
    ids.add(t.id);
    if(t.amount===0||t.share>t.amount)throw new Error('Invalid transaction amount in saved data.');
    const splitAllowed=['expense','refund','deposit'].includes(t.kind);
    if(!splitAllowed&&(t.splitCount!==1||t.share!==t.amount))throw new Error('Invalid split in saved data.');
    if(t.splitCount>1&&t.splitWith?.length!==t.splitCount-1)throw new Error('Invalid split in saved data.');
    if(t.kind==='settle_up'&&!t.person)throw new Error('Missing person in saved data.');
    if(['transfer','card_payment'].includes(t.kind)&&(!t.destination||t.destination===t.account))throw new Error('Invalid destination account in saved data.');
    const categorized=['expense','refund','income','savings'].includes(t.kind);
    if(t.category!==null){
      const category=categories.get(t.category);
      const kind=t.kind==='refund'?'expense':t.kind;
      if(!categorized||!category||category.group!==t.group||category.kind!==kind)throw new Error('Inconsistent transaction category in saved data.');
    }else if(t.group!==null||t.kind==='savings')throw new Error('Missing transaction category in saved data.');
    if(t.fx&&(t.fx.currency!==t.fx.quote.from||t.fx.quote.to!=='INR'||t.fx.quote.requestedDate!==t.date||convertMinor(t.fx.minor,t.fx.currency,'INR',t.fx.quote.rate)!==t.amount))throw new Error('Invalid currency conversion in saved data.');
    if(t.fx&&t.share!==foreignShare(t.amount,t.fx.minor,t.splitCount))throw new Error('Invalid currency split in saved data.');
    postingsFor(t);
  }
  return result;
}
/** Reads a JSON export from PaiPai (computer or phone). Throws without side effects when the file is unusable. */
export function parseBackup(text:string):Snapshot {
  let value:unknown;
  try{value=JSON.parse(text);}catch{throw new Error('That file is not a PaiPai backup. Choose the .json file exported from PaiPai.');}
  try{return validateSnapshot(value);}catch{throw new Error('That backup could not be read. It may be damaged or from another version. Nothing was changed.');}
}

/** Applies one change. Every transaction it touches is stamped with `now`, which sync and learned payees use to find the latest edit. */
export function applyLocalChange(current:Snapshot,input:unknown,now=Date.now()):Snapshot {
  const data:Snapshot=structuredClone(current);
  const action=z.object({action:z.string()}).parse(input).action;
  if(action==='preferences'){
    const r=z.object({preferences:preferencesSchema}).parse(input);data.preferences={...r.preferences,rates:{...data.preferences?.rates,...r.preferences.rates}};
    if(r.preferences.baseCurrency!=='INR'&&(!r.preferences.budgetQuote||r.preferences.budgetQuote.from!=='INR'||r.preferences.budgetQuote.to!==r.preferences.baseCurrency))throw new Error('A reporting currency needs its saved budget conversion.');
  }else if(action==='onboarding'){
    const r=z.object({preferences:preferencesSchema,income:z.string().default(''),ceiling:z.string().default(''),habits:z.array(z.enum(['gym','steps','healthy-food'])).max(3).default([])}).parse(input);
    const p=r.preferences,code=p.baseCurrency,convert=(text:string)=>code==='INR'?parseMinor(text||'0','INR'):convertMinor(parseMinor(text||'0',code),code,'INR',invertRate(p.budgetQuote!.rate));
    if(code!=='INR'&&(!p.budgetQuote||p.budgetQuote.from!=='INR'||p.budgetQuote.to!==code))throw new Error('A reporting currency needs its saved budget conversion.');
    const personal=data.personal||defaultPersonal();if(r.income.trim())personal.plan.income=convert(r.income);if(r.ceiling.trim())personal.plan.ceiling=convert(r.ceiling);personal.plan.goal=Math.min(personal.plan.goal,personal.plan.ceiling);
    const habits={gym:{name:'Gym',target:1,unit:'visit'},steps:{name:'Steps',target:8000,unit:'steps'},'healthy-food':{name:'Healthy meals',target:2,unit:'meals'}};
    for(const id of r.habits)if(!personal.habits.some(h=>h.id===`setup-${id}`))personal.habits.push({id:`setup-${id}`,...habits[id]});
    data.personal=personalSchema.parse(personal);data.preferences={...p,onboarding:{version:1,completedAt:now}};
  }else if(personalActions.includes(action)){
    let payload=input;const p=data.preferences;if(action==='monthly-budget'&&p&&p.baseCurrency!=='INR'){const r=z.object({amount:z.string()}).passthrough().parse(input);if(!p.budgetQuote)throw new Error('Set up a currency first.');payload={...r,amount:minorText(convertMinor(parseMinor(r.amount,p.baseCurrency),p.baseCurrency,'INR',invertRate(p.budgetQuote.rate)),'INR')};}
    Object.assign(data,updatePersonal(data.personal||defaultPersonal(),data.categories,payload));}
  else if(action==='save') {
    const {id}=z.object({id:z.string().min(1)}).parse(input);
    if(data.candidates.some(c=>c.transaction.id===id))throw new Error('Resolve the held transaction before using its identifier.');
    const i=data.transactions.findIndex(t=>t.id===id);
    const t=makeTransaction(input,data.categories,i<0?undefined:data.transactions[i]);
    postingsFor(t);t.updatedAt=now;
    if(i<0)data.transactions.push(t);else data.transactions[i]=t;
  }else if(action==='delete'||action==='restore') {
    const {id}=z.object({id:z.string()}).parse(input);
    const t=data.transactions.find(t=>t.id===id);if(!t)throw new Error('Transaction not found.');t.deleted=action==='delete';t.updatedAt=now;
  }else if(action==='budget') {
    const r=z.object({category:z.string(),amount:z.string()}).parse(input);
    const c=data.categories.find(c=>c.name===r.category);if(!c)throw new Error('Category not found.');c.monthly_budget_paise=parseMoney(r.amount);
  }else if(action==='candidate') {
    const r=z.object({id:z.string(),decision:z.enum(['duplicate','separate'])}).parse(input);
    const c=data.candidates.find(c=>c.transaction.id===r.id);if(!c)throw new Error('This candidate was already resolved.');
    if(r.decision==='separate'){
      if(data.transactions.some(t=>t.id===r.id))throw new Error('A saved transaction already uses this identifier. Nothing was changed.');
      postingsFor(c.transaction);data.transactions.push({...c.transaction,updatedAt:now});
    }
    data.candidates=data.candidates.filter(c=>c.transaction.id!==r.id);
  }else if(action==='statement-import') {
    const r=z.object({items:z.array(z.object({row:statementRowSchema,decision:z.enum(['add','link','skip']),matchId:z.string().optional(),entry:z.unknown().optional()})).min(1).max(500)}).parse(input);
    const seen=new Set(data.imports?.seen||[]);
    for(const item of r.items){
      const row=item.row;if(seen.has(row.key))continue;
      if(item.decision==='link'){
        const t=statementMatches(row,data).find(t=>t.id===item.matchId);
        if(!t)throw new Error('The matching entry changed. Preview the statement again.');
        // Keep all user edits, splits and categories; only add missing bank evidence.
        if(!t.bankReference&&row.reference)t.bankReference=row.reference;
        t.updatedAt=now;
      }else if(item.decision==='add'){
        const id=`csv-${row.key}`;
        if(data.transactions.some(t=>t.id===id)||data.candidates.some(c=>c.transaction.id===id))throw new Error('This statement row already exists.');
        const entry=z.object({}).passthrough().parse(item.entry);
        const incomingTransfer=row.direction==='credit'&&['transfer','card_payment'].includes(String(entry.kind));
        const t=makeTransaction({...entry,action:'save',id,date:row.date,amount:(row.amount/100).toFixed(2),account:incomingTransfer?entry.destination:row.account,destination:incomingTransfer?row.account:entry.destination,description:row.description,reviewed:true},data.categories);
        if(!incomingTransfer&&['income','refund','settle_up'].includes(t.kind)!==(row.direction==='credit'))throw new Error('The chosen type does not match the bank debit or credit. Link incoming transfers to their outgoing entry.');
        t.source='statement';t.bankReference=row.reference||undefined;t.updatedAt=now;postingsFor(t);data.transactions.push(t);
      }
      seen.add(row.key);
    }
    if(seen.size>100000)throw new Error('Import history is full. Export a backup before continuing.');
    data.imports={seen:[...seen]};
  }else if(action==='merge-duplicate') {
    // One payment recorded twice: keep the chosen entry, give it the other's bank details, move the other to Recently deleted.
    const r=z.object({keep:z.string(),drop:z.string()}).parse(input);
    const keep=data.transactions.find(t=>t.id===r.keep&&!t.deleted),drop=data.transactions.find(t=>t.id===r.drop&&!t.deleted);
    if(!keep||!drop||keep===drop||!possibleDuplicates([keep,drop]).length)throw new Error('These entries are not the same payment. Nothing was changed.');
    keep.fx||=drop.fx;keep.bankReference||=drop.bankReference;keep.payeeId||=drop.payeeId;keep.captureId||=drop.captureId;
    keep.tags=[...new Set([...(keep.tags||[]),...(drop.tags||[])])];keep.updatedAt=now;drop.deleted=true;drop.updatedAt=now;
  }else if(action==='keep-separate') {
    const ids=z.object({ids:z.tuple([z.string(),z.string()])}).parse(input).ids,[a,b]=ids.map(id=>data.transactions.find(t=>t.id===id));
    if(!a||!b||a===b)throw new Error('Transaction not found.');
    for(const [t,other] of [[a,b],[b,a]]){t.keepSeparate=[...new Set([...(t.keepSeparate||[]),other.id])];t.updatedAt=now;}
  }else if(action.startsWith('portfolio-')) {
    // Funds by AMFI scheme code (valued with the day's NAV), other assets valued by you.
    const p=data.portfolio??{funds:[],assets:[]};
    if(action==='portfolio-fund'){
      const r=z.object({code:z.string().regex(/^\d{1,8}$/),name:z.string().trim().min(1).max(200),units:z.string(),invested:z.string().default('')}).parse(input);
      p.funds=[...p.funds.filter(f=>f.code!==r.code),{code:r.code,name:r.name,units:parseUnits(r.units),invested:r.invested.trim()?parseMoney(r.invested):0,updatedAt:now}];
    }else if(action==='portfolio-fund-remove'){const code=z.object({code:z.string()}).parse(input).code;p.funds=p.funds.filter(f=>f.code!==code);p.removed??={funds:{},assets:{}};p.removed.funds[code]=now;}
    else if(action==='portfolio-asset'){
      const r=z.object({id:z.string().min(1).max(60),name:z.string().trim().min(1).max(80),kind:z.enum(ASSET_KINDS),value:z.string(),asOf:dateSchema}).parse(input);
      p.assets=[...p.assets.filter(a=>a.id!==r.id),{id:r.id,name:r.name,kind:r.kind,value:parseMoney(r.value),asOf:r.asOf,updatedAt:now}];
    }else if(action==='portfolio-asset-remove'){const id=z.object({id:z.string()}).parse(input).id;p.assets=p.assets.filter(a=>a.id!==id);p.removed??={funds:{},assets:{}};p.removed.assets[id]=now;}
    else if(action==='portfolio-cas'){
      const r=z.object({asOf:dateSchema,keys:z.array(z.string().min(1).max(120)).min(1).max(100),holdings:z.array(holdingSchema).max(2000),dropFunds:z.array(z.string().regex(/^\d{1,8}$/)).max(200)}).parse(input);
      const imported=importStatement(p,r);if(imported!==p&&r.dropFunds.length){imported.removed??={funds:{},assets:{}};for(const code of r.dropFunds)imported.removed.funds[code]=now;}data.portfolio=portfolioSchema.parse(imported);
    }else throw new Error('Unknown portfolio change.');
    if(action!=='portfolio-cas')data.portfolio=portfolioSchema.parse(p);
  }else if(action.startsWith('capture-')) {
    // SMS handling is atomic: a failure anywhere leaves the clone, and the saved data, untouched.
    const cap:CaptureState=structuredClone(data.capture||defaultCapture()),seen=new Set(cap.seen);
    const ids=z.array(z.string().regex(fingerprint)).min(1).max(500);
    if(action==='capture-settings')cap.since=z.object({since:dateSchema}).parse(input).since;
    else if(action==='capture-dismiss')z.object({captureIds:ids}).parse(input).captureIds.forEach(id=>seen.add(id));
    else if(action==='capture-link'){
      const r=z.object({captureIds:ids,id:z.string()}).parse(input);
      const t=data.transactions.find(t=>t.id===r.id&&!t.deleted);if(!t)throw new Error('Transaction not found.');
      if(t.captureId)throw new Error('That entry is already linked to an SMS.');
      t.captureId=r.captureIds[0];t.updatedAt=now;r.captureIds.forEach(id=>seen.add(id));
    }else if(action==='capture-accept'){
      const r=z.object({items:z.array(z.object({captureIds:ids,masked:z.string().regex(/^XX\d{3,4}$/).nullable().optional(),entry:z.object({id:z.string().min(1)}).passthrough()})).min(1).max(500)}).parse(input);
      for(const item of r.items){
        if(item.captureIds.some(id=>seen.has(id)))throw new Error('This SMS was already handled. Nothing was changed.');
        if(data.transactions.some(t=>t.id===item.entry.id)||data.candidates.some(c=>c.transaction.id===item.entry.id))throw new Error('Duplicate transaction identifier. Nothing was changed.');
        const t:Transaction={...makeTransaction({...item.entry,action:'save'},data.categories),source:'sms',confidence:'From SMS',captureId:item.captureIds[0],updatedAt:now};
        postingsFor(t);data.transactions.push(t);item.captureIds.forEach(id=>seen.add(id));
        // Learn "XX1234 is this bank account" only where the masked number is the paying account.
        if(item.masked&&t.account!=='Unspecified payment account'&&!['transfer','card_payment'].includes(t.kind))cap.accounts[item.masked]=t.account;
      }
    }else throw new Error('Unknown action.');
    cap.seen=[...seen];data.capture=cap;
  }else throw new Error('Unknown action.');
  if(data.transactions.some(t=>t.fx)){const p=data.preferences||{baseCurrency:'INR',recentCurrencies:[],rates:{}};data.preferences={...p,recentCurrencies:[...new Set([...data.transactions.filter(t=>t.fx).sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0)).map(t=>t.fx!.currency),...p.recentCurrencies])].slice(0,12)};}
  data.transactions.sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
  return data;
}
