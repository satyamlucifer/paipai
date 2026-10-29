import { build } from 'vite';
import fs from 'node:fs/promises';
import path from 'node:path';
const root=process.cwd();
const output=path.join(root,'android/app/src/main/assets');
await build({configFile:false,root:path.join(root,'android/web'),base:'./',
  resolve:{alias:{'@':path.join(root,'src'),'next/link':path.join(root,'android/web/link.tsx')}},
  build:{outDir:output,emptyOutDir:true,target:'es2022',sourcemap:false},
});
// New installs start with the generic categories in src/lib/default-categories.json, never anyone's own data.
const categories=JSON.parse(await fs.readFile('src/lib/default-categories.json','utf8')).map(([name,group,kind])=>({name,group,kind,monthly_budget_paise:0,legacy_names:[]}));
await fs.writeFile(path.join(output,'empty-snapshot.json'),JSON.stringify({version:2,transactions:[],categories,candidates:[],analysis:{months:{}}}));
// The page may call only the PaiPai server (same variable as the app's BuildConfig.API_ORIGIN).
const api=new URL(process.env.PAIPAI_API||'https://paipai-web.vercel.app').origin,page=path.join(output,'index.html');
const html=await fs.readFile(page,'utf8');if(!html.includes("connect-src 'none'"))throw new Error('index.html CSP changed: update build-android-ui.mjs');
await fs.writeFile(page,html.replace("connect-src 'none'",`connect-src ${api}`));
console.log('Bundled the offline Android UI with generic default categories. No personal data is embedded in the APK.');
