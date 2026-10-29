import { fundPrices } from '@/server/funds';
import { cors } from '@/server/http';

// Mutual fund NAVs for the portfolio (src/server/funds.ts). Public data: no account needed.
export const runtime='nodejs';
export const dynamic='force-dynamic';
const funds=fundPrices();
const handle=(request:Request)=>cors(request,()=>funds(new URL(request.url)));
export const GET=handle,OPTIONS=handle;
