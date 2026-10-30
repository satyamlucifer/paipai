import { currency } from './ledger';
import type { Snapshot } from './mobile-store';
import { recurringPayments } from './recurring';

/** What the phone's evening reminder needs, saved natively whenever data changes so the notification never starts the
 *  WebView. The phone decides at notification time whether "today" has an entry and which payments fall due tomorrow. */
export interface ReminderSummary {lastEntry:string;toCheck:number;upcoming:{name:string;amount:string;date:string}[]}

const WEEK=7*864e5;
export function reminderSummary(s:Snapshot,today:string):ReminderSummary{
  const live=s.transactions.filter(t=>!t.deleted),until=new Date(Date.parse(today)+WEEK).toISOString().slice(0,10);
  const lastEntry=live.reduce((max,t)=>t.date<=today&&t.date>max?t.date:max,'');
  const toCheck=live.filter(t=>t.needsReview||t.kind==='expense'&&!t.category).length+s.candidates.length;
  const upcoming=recurringPayments(s.transactions,today,s.personal?.notRecurring).filter(r=>r.next>=today&&r.next<=until)
    .map(r=>({name:r.name.slice(0,60),amount:currency(r.amount,r.amount%100?2:0),date:r.next}));
  return {lastEntry,toCheck,upcoming:upcoming.slice(0,5)};
}
