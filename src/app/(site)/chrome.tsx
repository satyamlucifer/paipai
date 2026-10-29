import Link from 'next/link';
import { LogoMark } from '../ui/logo';

// Shared by the landing page and the privacy policy. The tracker lives at /app under its own root layout,
// so links to it are plain anchors (a full page load either way).
export const APP=process.env.NEXT_PUBLIC_APP_URL||'/app',EMAIL='satyamrajarya@gmail.com';

export const Brand=()=><Link href="/" className="brand" aria-label="PaiPai home"><span className="brand-icon"><LogoMark size={22} color="#fff"/></span><span className="word">Pai<span>Pai</span></span></Link>;

export const Header=()=><header className="nav"><div className="wrap nav-in"><Brand/>
  <nav aria-label="Site"><Link href="/#features">Features</Link><Link href="/#privacy">Privacy</Link><Link href="/#faq">FAQ</Link></nav>
  <a className="btn small" href={APP}>Open web app</a></div></header>;

export const Footer=()=><footer className="foot"><div className="wrap foot-in">
  <div><Brand/><p>Every rupee, accounted for.</p></div>
  <nav aria-label="Footer"><a href={APP}>Web app</a><a href="/privacy">Privacy policy</a><a href="/delete-account">Delete account</a><a href={`mailto:${EMAIL}`}>Contact</a></nav>
  <small>© 2026 PaiPai · Made in India</small></div></footer>;
