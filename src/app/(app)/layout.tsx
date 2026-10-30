import type { Metadata, Viewport } from 'next';
import '../globals.css';
// The tracker's own root layout (the landing page and privacy policy use (site)/layout.tsx).
// Installable from the browser (public/app.webmanifest, offline via public/sw.js); the landing page is not.
export const metadata:Metadata={title:'PaiPai',description:'Your spending, budgets and shared money.',robots:{index:false},manifest:'/app.webmanifest',
  appleWebApp:{capable:true,title:'PaiPai',statusBarStyle:'default'}};
export const viewport:Viewport={themeColor:'#F3F5F2'};
export default function AppLayout({children}:{children:React.ReactNode}) {
  return <html lang="en"><body>{children}</body></html>;
}
