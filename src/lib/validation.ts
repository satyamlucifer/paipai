import { convertMinor, foreignShare, fxSchema } from './currency';
import { z } from 'zod';
import { parseMoney, splitAmount, type Category, type Transaction } from './ledger';

export const entrySchema=z.object({
  action:z.literal('save'), id:z.string().min(1).max(100),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(d=>{const dt=new Date(d+'T12:00:00Z');return !isNaN(dt.getTime())&&dt.toISOString().slice(0,10)===d;},'Use a real date.'),
  description:z.string().trim().min(1).max(240),amount:z.string().max(25),
  kind:z.enum(['expense','income','savings','transfer','deposit','card_payment','settle_up','refund']),
  category:z.string().max(100).nullable(),account:z.string().trim().min(1).max(100),
  destination:z.string().max(100).default(''),person:z.string().trim().min(1).max(40).nullable().default(null),
  splitCount:z.number().int().min(1).max(20).default(1),splitWith:z.array(z.string().trim().min(1).max(40)).max(19).optional(),payeeId:z.string().trim().min(1).max(200).optional(),oneTime:z.boolean(),note:z.string().max(2000).default(''),
  fx:fxSchema.nullable().optional(),
  bankReference:z.string().max(120).optional(),
  reviewed:z.boolean().default(false),
  item:z.string().trim().max(120).optional(),location:z.string().trim().max(80).optional(),tags:z.array(z.string().trim().min(1).max(60)).max(12).optional(),scope:z.enum(['personal','business']).optional(),incomeStream:z.string().trim().max(100).optional(),essential:z.boolean().optional(),
});
export function makeTransaction(input:unknown,categories:Category[],existing?:Transaction):Transaction {
  const r=entrySchema.parse(input); const amount=parseMoney(r.amount);
  const fx=r.fx===undefined?existing?.fx:r.fx??undefined;
  if(fx&&(fx.quote.from!==fx.currency||fx.quote.to!=='INR'||fx.quote.requestedDate!==r.date||convertMinor(fx.minor,fx.currency,'INR',fx.quote.rate)!==amount))throw new Error('The saved conversion does not match the original amount or payment date. Refresh or enter the exchange rate.');
  if(amount===0) throw new Error('Amount must be greater than zero.');
  const category=categories.find(c=>c.name===r.category);
  if(['expense','refund','income','savings'].includes(r.kind)&&!category) throw new Error('Choose a category.');
  if(category && ['expense','refund'].includes(r.kind)&&['Savings','Income'].includes(category.group)) throw new Error('Choose an expense category.');
  if(r.kind==='savings'&&category?.group!=='Savings') throw new Error('Choose a savings category.');
  if(r.kind==='income'&&category?.group!=='Income') throw new Error('Choose an income category.');
  if(r.kind==='settle_up'&&!r.person) throw new Error('Choose the person who paid you.');
  if(['transfer','card_payment'].includes(r.kind)&&(!r.destination||r.destination===r.account)) throw new Error('Choose a different destination account.');
  // A split names everyone else who shares it; an older payload that only says how many shares keeps the names it had.
  const splittable=['expense','refund','deposit'].includes(r.kind),others=splittable?r.splitWith??(r.splitCount>1?existing?.splitWith??[]:[]):[];
  if(splittable&&!r.splitWith&&r.splitCount>1&&others.length!==r.splitCount-1) throw new Error('Choose who you split with.');
  if(new Set(others.map(n=>n.toLowerCase())).size!==others.length) throw new Error('Each person can share a split only once.');
  const splitCount=others.length+1;
  if(r.scope==='business'&&(splitCount!==1||!['expense','refund','income','transfer'].includes(r.kind)))throw new Error('Business supports income, expenses, refunds and transfers without splits.');
  const categorized=['expense','refund','income','savings'].includes(r.kind);
  return {...existing,id:r.id,date:r.date,description:r.description,kind:r.kind,category:categorized?category!.name:null,group:categorized?category!.group:null,
    amount,fx,share:fx?foreignShare(amount,fx.minor,splitCount):splitAmount(amount,Array(splitCount).fill(1))[0],splitCount,splitWith:others.length?others:undefined,payeeId:r.payeeId??existing?.payeeId,bankReference:r.bankReference??existing?.bankReference,oneTime:r.oneTime,
    needsReview:r.reviewed?false:existing?.needsReview||false,reviewReasons:r.reviewed?[]:existing?.reviewReasons||[],
    item:r.item??existing?.item??'',location:r.location??existing?.location??'',tags:r.tags??existing?.tags??[],scope:r.scope??existing?.scope??'personal',incomeStream:r.incomeStream??existing?.incomeStream??'',essential:r.essential??existing?.essential??false,
    account:r.account,destination:r.destination,person:r.person,note:r.note,
    source:existing?.source||'manual',confidence:r.reviewed?'Confirmed':existing?.confidence||'Confirmed',
    lateNight:existing?.lateNight||false,fee:existing?.fee||0,
    paidVia: existing && existing.account===r.account ? existing.paidVia : /card/i.test(r.account)?'Credit card':r.account,
  };
}
