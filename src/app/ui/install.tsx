'use client';
import { useEffect, useState } from 'react';
import { Share, Smartphone } from 'lucide-react';
import { isPhoneApp } from '@/lib/client-data';
import { Row, Sheet } from './kit';

// Installing the web app (paipai-web) and opening it offline. The Android app ships its own copy of the UI and skips this.
type InstallOffer=Event&{prompt:()=>Promise<void>;userChoice:Promise<{outcome:'accepted'|'dismissed'}>};
let offer:InstallOffer|null=null;
const listeners=new Set<()=>void>(),changed=()=>listeners.forEach(f=>f());

/** Registers the service worker (public/sw.js) and keeps Chrome's install offer for the Install row. Browser only. */
export function startWebApp(){
  window.addEventListener('beforeinstallprompt',e=>{offer=e as InstallOffer;changed();});
  window.addEventListener('appinstalled',()=>{offer=null;changed();});
  if(!('serviceWorker' in navigator))return;
  navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready)
    .then(r=>r.active?.postMessage({keep:location.pathname})).catch(()=>{/* Offline launch is a bonus; the app works without it. */});
}

const standalone=()=>matchMedia('(display-mode: standalone)').matches||(navigator as {standalone?:boolean}).standalone===true;
const iPhone=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;

/** More: "Install PaiPai" where the browser can install it (Chrome's prompt) or on iPhone (Share → Add to Home Screen). */
export function InstallRow(){
  const [,render]=useState(0),[help,setHelp]=useState(false);
  const [env]=useState(()=>typeof window==='undefined'||isPhoneApp()||standalone()?null:{ios:iPhone()});
  useEffect(()=>{const f=()=>render(n=>n+1);listeners.add(f);return()=>{listeners.delete(f);};},[]);
  if(!env||!offer&&!env.ios)return null;
  const install=async()=>{const o=offer;if(!o){setHelp(true);return;}offer=null;await o.prompt().catch(()=>{});changed();};
  return <div className="card list">
    <Row icon={<Smartphone size={20}/>} tone="green" title="Install PaiPai" sub="On your home screen, and it opens offline" onClick={install}/>
    {help&&<Sheet title="Add PaiPai to your Home Screen" onClose={()=>setHelp(false)} footer={<button className="btn primary" onClick={()=>setHelp(false)}>Done</button>}>
      <ol className="install-steps"><li>In Safari, tap <b>Share</b> <Share size={16} aria-label="the Share icon"/> in the toolbar.</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li>
        <li>Open PaiPai from its icon: it runs full screen and works without a connection. Sign in once to sync with your phone.</li></ol>
    </Sheet>}
  </div>;
}
