// Checks the deployed Next backend, not just a successful landing-page build. Never sends credentials.
const input=process.argv[2];
if(!input){console.error('Usage: npm run check:deployment -- https://paipai-web.vercel.app');process.exit(1);}
const origin=new URL(input);
if(origin.origin!==input||!(origin.protocol==='https:'||['localhost','127.0.0.1'].includes(origin.hostname))){throw new Error('Supply an HTTPS origin, or localhost.');}
let failed=false;
for(const [path,method,expected,valid] of [
  ['/api/health','GET',200,b=>b.service==='paipai'&&b.status==='ready'],
  ['/api/auth/get-session','GET',200,b=>b===null],
  ['/api/sync','POST',401,b=>typeof b.error==='string'],
]){
  try{
    const r=await fetch(input+path,{method,redirect:'error',signal:AbortSignal.timeout(20000),headers:{'content-type':'application/json'},...(method==='POST'?{body:'{"cursor":0,"changes":[]}'}:{})});
    const ok=r.status===expected&&valid(await r.json());console.log(`${ok?'PASS':'FAIL'} ${path} (HTTP ${r.status})`);if(!ok)failed=true;
  }catch{console.log(`FAIL ${path} (unreachable, redirect, timeout or non-JSON response)`);failed=true;}
}
console.log('Google consent, signed-in two-device sync and native recovery still require end-to-end verification.');
process.exitCode=failed?1:0;
