import Image from 'next/image';
import { ArrowRight, BadgeCheck, Ban, BellRing, BookUser, Coffee, CopyCheck, FileUp, KeyRound, Landmark, Lock, MessageSquareText, RefreshCw, Repeat, Smartphone, Split, Target, Trash2, Users, UtensilsCrossed } from 'lucide-react';
import { APP, EMAIL, Footer, Header } from './chrome';
// Screenshots use made-up data and all come from `npm run store:images` (the laptop one at 2× so it stays sharp).
import desktop from './shots/desktop.png';
import home from './shots/home.jpg';
import budgets from './shots/budgets.jpg';
import insights from './shots/insights.jpg';
import share from './shots/share.jpg';

const FEATURES=[
  [MessageSquareText,'Bank SMS to entries','Share or paste a bank SMS and PaiPai drafts the entry: amount, account and who you paid. The message is read on your device and its text is never uploaded.'],
  [BookUser,'Remembers who you pay','Name a UPI ID once, say Raja’s tea stall · Snacks, and every later payment to it arrives already named and categorised.'],
  [Users,'Smarter together','Opt in, and PaiPai suggests a category for a new UPI ID once at least 5 people agree on it. Only a scrambled ID, the category and tags are shared.'],
  [Target,'Budgets and insights','Monthly budgets by category, what’s left with a daily allowance, and clear charts of where your money went.'],
  [Split,'Split with anyone','Split a bill with friends or flatmates, count only your share, and settle up later.'],
  [RefreshCw,'Phone and web, in sync','Sign in with Google and pick up on your laptop where you left off on your phone. Works offline and syncs when you’re back.'],
  [FileUp,'Import bank statements','Bring in a month from your bank’s CSV. You check every row before it is added.'],
  [CopyCheck,'Never counted twice','The same payment from an SMS, a statement and your own typing is flagged, and merges in one tap.'],
  [Landmark,'Your assets in one place','Import your CDSL statement for shares and funds in one go, valued at AMFI’s daily NAV, alongside FDs, EPF, gold and more.'],
  [Repeat,'Know what’s due','Rent, subscriptions, SIPs and recharges that repeat are spotted for you, with what’s still due this month.'],
  [BellRing,'An evening nudge','One optional reminder a day on Android, only when nothing is logged, something needs a check or a payment is due tomorrow.'],
  [Smartphone,'Install it anywhere','On an iPhone or a laptop, add the web app to your home screen. It opens full screen, even offline.'],
] as const;

const SHOTS=[[home,'Home','Today and this month at a glance'],[share,'Share an SMS','The entry is drafted for you'],[budgets,'Budgets','What’s left in each category'],[insights,'Insights','Where your money went']] as const;

const FAQ=[
  ['Is PaiPai free?','Yes. There are no ads and no paid plan.'],
  ['Does PaiPai connect to my bank account?','No. PaiPai never asks for bank logins. It works from the SMS your bank already sends you, and from what you add yourself.'],
  ['Which banks does it understand?','PaiPai reads transaction SMS from many Indian banks and cards. If it can’t read one, it says so, and you can add the entry in a few taps.'],
  ['Is there an iPhone app?','Not yet. In Safari, open the web app and tap Share → Add to Home Screen: it opens full screen like an app and works offline.'],
  ['What does “Help others categorise payments” share?','Only if you turn it on: a scrambled version of each UPI ID you pay, with the category and tags you gave it. Never amounts, names or notes. A suggestion appears only when at least 5 people agree.'],
  ['How do I delete my data?','Open Account & sync and choose Delete account. Everything synced to your account is deleted. Export a backup first if you want a copy.'],
];

export default function Landing(){
  return <>
    <Header/>
    <main>
      <section className="hero"><div className="wrap">
        <div className="hero-copy">
          <p className="eyebrow">Expense tracker for India</p>
          <h1>Every rupee, <em>accounted for.</em></h1>
          <p className="lead">PaiPai turns bank SMS into tidy entries, remembers who you pay over UPI, and shows where your money goes. On your Android phone and on the web.</p>
          <div className="cta"><a className="btn" href={APP}>Open the web app<ArrowRight/></a><span className="soon"><Smartphone/>Android app coming soon on Google Play</span></div>
          <ul className="trust"><li><BadgeCheck/>Free, no ads</li><li><Lock/>SMS text stays on your device</li><li><RefreshCw/>Phone and web in sync</li></ul>
        </div>
        <div className="hero-visual">
          <div className="browser"><div className="bar" aria-hidden="true"><i/><i/><i/><span>paipai-web.vercel.app</span></div>
            <Image src={desktop} alt="PaiPai on a laptop: this month’s spending against the budget, a spending chart and top categories" priority sizes="(min-width: 1088px) 1040px, 100vw" quality={90}/></div>
          <div className="phone"><Image src={home} alt="PaiPai on a phone: today and this month at a glance" sizes="(min-width: 1088px) 232px, 30vw" quality={90}/></div>
        </div>
      </div></section>

      <section id="features" className="section"><div className="wrap">
        <div className="section-head"><p className="eyebrow">What it does</p><h2>Your money, sorted without the busywork.</h2>
          <p>Add a payment in seconds, let PaiPai fill in the rest, and see the month clearly.</p></div>
        <div className="features">{FEATURES.map(([Icon,title,text])=><article key={title} className="feature"><span className="ic"><Icon/></span><h3>{title}</h3><p>{text}</p></article>)}</div>
      </div></section>

      <section className="section tint"><div className="wrap spot">
        <div className="spot-copy"><p className="eyebrow">Made for UPI</p><h2>Tag a UPI ID once. PaiPai remembers.</h2>
          <p>Most UPI payments show up as a bare ID. Tell PaiPai who it is the first time, and every later payment to that ID arrives named, categorised and tagged, ready to save.</p>
          <p>Paying someone new? If enough PaiPai users have tagged that ID, you’ll see their suggestion. Your own tags always come first.</p></div>
        <div className="mocks" aria-hidden="true">
          <div className="mock"><div className="mock-top"><span className="mock-ic"><Coffee/></span><div><b>Raja’s tea stall</b><small>raja••••@oksbi · Bank ••4821</small></div><b className="amt">−₹40</b></div>
            <div className="chips"><span>Snacks</span><span>#chai</span></div><p className="hint mem"><BadgeCheck/>Remembered from your last payment</p></div>
          <div className="mock"><div className="mock-top"><span className="mock-ic"><UtensilsCrossed/></span><div><b>Annapurna Tiffins</b><small>annapurna••••@ybl · Bank ••4821</small></div><b className="amt">−₹120</b></div>
            <div className="chips"><span>Eating out</span><span>#lunch</span></div><p className="hint com"><Users/>Suggested by 14 PaiPai users</p></div>
        </div>
      </div></section>

      <section className="section"><div className="wrap">
        <div className="section-head center"><p className="eyebrow">On your phone</p><h2>Quick to add, calm to read.</h2></div>
        <div className="shots">{SHOTS.map(([src,title,text])=><figure key={title}><div className="frame"><Image src={src} alt={`${title}: ${text}`} sizes="(min-width: 960px) 220px, 60vw" quality={90}/></div>
          <figcaption>{title}<small>{text}</small></figcaption></figure>)}</div>
      </div></section>

      <section id="privacy" className="section band"><div className="wrap">
        <div className="section-head"><p className="eyebrow">Privacy</p><h2>Private by design.</h2><p>PaiPai only keeps what it needs to sync your entries, and you can delete all of it.</p></div>
        <ul className="facts">
          <li><MessageSquareText/><div><b>SMS text stays on your device.</b>Messages are read on your phone or in your browser. Only the entries you keep are synced.</div></li>
          <li><KeyRound/><div><b>No bank logins.</b>PaiPai never asks for net-banking passwords, card PINs or OTPs.</div></li>
          <li><Ban/><div><b>No ads, no selling your data.</b>And no third-party analytics or trackers.</div></li>
          <li><Trash2/><div><b>Delete everything, any time.</b>Delete account removes your account and everything synced to it.</div></li>
        </ul>
        <a className="more" href="/privacy">Read the privacy policy<ArrowRight/></a>
      </div></section>

      <section id="faq" className="section"><div className="wrap faq">
        <div className="section-head"><p className="eyebrow">FAQ</p><h2>Questions, answered.</h2><p>Something else? Write to <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.</p></div>
        <div className="qs">{FAQ.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
      </div></section>

      <section className="wrap"><div className="final">
        <h2>Start your hisaab today.</h2><p>Free and private, ready on the web now. The Android app is coming soon to Google Play.</p>
        <a className="btn light" href={APP}>Open the web app<ArrowRight/></a>
      </div></section>
    </main>
    <Footer/>
  </>;
}
