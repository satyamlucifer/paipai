import { postgresDb, type DB } from '@/server/db';
import { runtimeEnv } from '@/server/env';
import { checkDatabase, healthResponse } from '@/server/health';

export const runtime='nodejs';
export const dynamic='force-dynamic';
let db:DB|undefined,checkedUntil=0,pending:Promise<void>|undefined;
// Cache only successful probes briefly; concurrent requests share a single check.
export async function GET(){
  return healthResponse(async()=>{
    const env=runtimeEnv();if(Date.now()<checkedUntil)return;
    db??=postgresDb(env.DATABASE_URL);
    pending??=checkDatabase(db).then(()=>{checkedUntil=Date.now()+15000;}).finally(()=>{pending=undefined;});
    await pending;
  });
}
