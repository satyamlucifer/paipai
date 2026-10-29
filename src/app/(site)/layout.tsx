import type { Metadata, Viewport } from 'next';
import './site.css';

// Root layout for the public pages (landing and privacy). The tracker at /app has its own in (app)/layout.tsx.
// Manrope is bundled in site.css so builds work without Google Fonts access.
export const metadata:Metadata={
  metadataBase:new URL('https://getpaipai.vercel.app'),
  title:{default:'PaiPai · Expense tracker for India',template:'%s · PaiPai'},
  description:'PaiPai turns bank SMS into tidy entries, remembers who you pay over UPI, and shows where your money goes. Free and private, on Android and the web.',
  openGraph:{siteName:'PaiPai',type:'website',locale:'en_IN'},
};
export const viewport:Viewport={themeColor:'#F6F8F5'};
export default function SiteLayout({children}:{children:React.ReactNode}){
  return <html lang="en-IN"><body>{children}</body></html>;
}
