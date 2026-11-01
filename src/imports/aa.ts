import { z } from 'zod';
import { textFingerprint } from '../capture/sms';
import { parseMoney } from '../lib/ledger';
import { statementRowSchema, type StatementRow } from './statement';

/* Account Aggregator data, as Setu returns a completed data session (GET /sessions/:id): fips → accounts → data →
 * account, with ReBIT "deposit" transactions inside. Every transaction becomes a statement row, so it goes through the
 * same review (add, link or skip) and the same bank-reference matching as CSV statements and SMS. */
const transaction=z.object({txnId:z.string().min(1),type:z.enum(['DEBIT','CREDIT']),amount:z.union([z.string(),z.number()]),
  narration:z.string().optional(),reference:z.string().optional(),transactionTimestamp:z.string().optional(),valueDate:z.string().optional()});
const account=z.object({type:z.string(),maskedAccNumber:z.string().default(''),linkedAccRef:z.string().default(''),
  transactions:z.object({transaction:z.array(z.unknown()).default([])}).optional()});
const session=z.object({fips:z.array(z.object({fipID:z.string().optional(),accounts:z.array(z.object({data:z.object({account:z.unknown()}).optional()}))}))});

const istDay=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'});
function dayOf(t:z.infer<typeof transaction>){
  const at=t.transactionTimestamp?new Date(t.transactionTimestamp):null;
  if(at&&!isNaN(at.getTime()))return istDay.format(at);
  if(t.valueDate&&/^\d{4}-\d{2}-\d{2}/.test(t.valueDate))return t.valueDate.slice(0,10);
  throw new Error('no date');
}
const defaultName=(masked:string)=>`Bank ••${masked.replace(/\D/g,'').slice(-4)||'AA'}`;

/** Statement rows for every deposit-account transaction in a completed session. `nameFor` maps the masked account
 *  number to the account name used in PaiPai. Keys come from the bank's transaction id, so a refetch is a replay. */
export function aaRows(payload:unknown,nameFor:(masked:string)=>string=()=>''):StatementRow[]{
  const parsed=session.safeParse(payload);
  if(!parsed.success)throw new Error('This is not Account Aggregator data PaiPai can read.');
  const rows:StatementRow[]=[];
  for(const fip of parsed.data.fips)for(const linked of fip.accounts){
    const a=account.safeParse(linked.data?.account);
    if(!a.success||a.data.type.toLowerCase()!=='deposit')continue;
    const {maskedAccNumber:masked,linkedAccRef}=a.data,name=nameFor(masked).trim()||defaultName(masked);
    if(!linkedAccRef)throw new Error('Missing stable bank account identity. Reconnect the account before importing.');
    (a.data.transactions?.transaction||[]).forEach((raw,i)=>{
      const id=(raw as {txnId?:unknown})?.txnId;
      try{
        const t=transaction.parse(raw);
        rows.push(statementRowSchema.parse({key:textFingerprint(`aa:${fip.fipID||''}:${linkedAccRef}:${t.txnId}`),line:i+1,date:dayOf(t),
          description:(t.narration||'').trim().slice(0,240)||'Bank transaction',amount:parseMoney(String(t.amount)),direction:t.type==='DEBIT'?'debit':'credit',
          account:name,reference:(t.reference||'').trim().toUpperCase().slice(0,120)}));
      }catch{throw new Error(`Could not read bank transaction ${typeof id==='string'?id:i+1} from ${name}.`);}
    });
  }
  return rows;
}
