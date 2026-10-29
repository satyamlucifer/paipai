import type { DB } from './db';
import * as schema from './db/schema';

/** Zero-row queries check connectivity and all expected columns without reading anyone's records. */
export async function checkDatabase(db:DB):Promise<void>{
  await Promise.all(Object.values(schema).map(table=>db.select().from(table).limit(0)));
}
export async function healthResponse(check:()=>Promise<void>):Promise<Response>{
  try{await check();return Response.json({service:'paipai',status:'ready'},{headers:{'Cache-Control':'no-store'}});}
  catch{return Response.json({service:'paipai',status:'unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});}
}
