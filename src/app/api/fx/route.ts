import { exchangeRates } from '@/server/fx';
import { cors } from '@/server/http';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const fx=exchangeRates();
const handle=(request:Request)=>cors(request,()=>fx(new URL(request.url)));
export const GET=handle,OPTIONS=handle;
