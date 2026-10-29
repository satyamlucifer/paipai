import type { Metadata } from 'next';
import '../globals.css';
// The tracker's own root layout (the landing page and privacy policy use (site)/layout.tsx).
export const metadata:Metadata={title:'PaiPai',description:'Your spending, budgets and shared money.',robots:{index:false}};
export default function AppLayout({children}:{children:React.ReactNode}) {
  return <html lang="en"><body>{children}</body></html>;
}
