import type { Snapshot } from '../../src/lib/mobile-store';

/** A valid expense with made-up values, for sync and server tests. */
export const tx=(id:string,amount=10000,extra:Record<string,unknown>={})=>({id,date:'2026-10-28',description:'Tea stall',kind:'expense' as const,category:'Grocery',group:'Everyday',
  amount,share:amount,splitCount:1 as const,oneTime:false,needsReview:false,account:'Cash',destination:'',person:null,note:'',source:'manual',confidence:'high',
  lateNight:false,fee:0,paidVia:'UPI',reviewReasons:[] as string[],...extra});

export const snap=(...transactions:ReturnType<typeof tx>[]):Snapshot=>({version:2,transactions,
  categories:[{name:'Grocery',group:'Everyday',kind:'expense',monthly_budget_paise:0,legacy_names:[]}],candidates:[],analysis:{months:{}}});
