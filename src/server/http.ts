import { APP_ORIGIN } from './auth';

const ALLOW={'access-control-allow-origin':APP_ORIGIN,'access-control-allow-methods':'GET, POST, OPTIONS',
  'access-control-allow-headers':'authorization, content-type, x-paipai-account','access-control-expose-headers':'set-auth-token','access-control-max-age':'600'};

/** CORS for the phone app's WebView only. The web tracker calls its own origin and needs none. */
export async function cors(req:Request,run:()=>Promise<Response>):Promise<Response>{
  const app=req.headers.get('origin')===APP_ORIGIN;
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:app?{...ALLOW,vary:'Origin'}:{vary:'Origin'}});
  const res=await run();
  if(!app)return res;
  const out=new Response(res.body,res);
  for(const [k,v] of Object.entries(ALLOW))out.headers.set(k,v);
  out.headers.append('vary','Origin');
  return out;
}
