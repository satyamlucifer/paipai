import type { Auth } from './auth';
import { lookup, setSharing, sharing, voteOnWrite } from './community';
import type { DB } from './db';
import { cors } from './http';
import { pushPull, SyncError } from './sync';

/** PaiPai's API entry points, built from their dependencies so tests can run them on PGlite.
 *  `secret` keys the hashes of UPI IDs in the community directory. */
export function createServer({db,auth,secret,pullLimit}:{db:DB;auth:Auth;secret:string;pullLimit?:number}){
  /** Signed-in JSON endpoint: 401 without a session, 4xx for bad input. */
  const signedIn=(run:(userId:string,body:unknown,req:Request)=>Promise<unknown>)=>(req:Request)=>cors(req,async()=>{
    const session=await auth.api.getSession({headers:req.headers});
    if(!session)return Response.json({error:'Sign in first.'},{status:401});
    try{
      const expected=req.headers.get('x-paipai-account');
      if(expected&&expected!==session.user.id)throw new SyncError('The signed-in account changed. Sign in again before syncing.',409);
      return Response.json(await run(session.user.id,req.method==='GET'?undefined:await req.json(),req));}
    catch(e){
      if(e instanceof SyncError)return Response.json({error:e.message},{status:e.status});
      if(e instanceof SyntaxError)return Response.json({error:'Invalid JSON.'},{status:400});
      throw e;
    }
  });
  return {
    auth:(req:Request)=>cors(req,()=>auth.handler(req)),
    sync:signedIn((userId,body)=>{const now=Date.now();return pushPull(db,userId,body,{pullLimit,now,beforeWrite:voteOnWrite(secret,now)});}),
    /** GET: are you sharing? POST {share}: opt in or out of the community directory. */
    community:signedIn((userId,body,req)=>req.method==='GET'?sharing(db,userId):setSharing(db,userId,body,secret)),
    lookup:signedIn((userId,body)=>lookup(db,userId,body,secret)),
  };
}
