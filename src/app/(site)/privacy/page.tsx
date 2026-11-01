import type { Metadata } from 'next';
import { APP, EMAIL, Footer, Header } from '../chrome';

// Keep this true to the code: update it before any release that adds data, permissions, analytics or providers.
export const metadata:Metadata={title:'Privacy policy',description:'What PaiPai collects, why, where it is stored, and how to delete it.'};
const Mail=()=><a href={`mailto:${EMAIL}`}>{EMAIL}</a>;

export default function Privacy(){
  return <>
    <Header/>
    <main className="wrap doc">
      <h1>Privacy policy</h1>
      <p className="updated">Last updated 1 November 2026</p>
      <p>PaiPai is a money manager (spending, budgets and tracked assets) for Android and the web, made by an independent developer in India. This policy explains what PaiPai collects, why, where it is kept, and how to delete it. Exchange-rate lookups send only the currency pair and date to our server and reference-rate providers. Original currency details, saved rates and setup preferences are stored with your entries and sync when you sign in. Questions: <Mail/>.</p>

      <div className="short"><h2>The short version</h2><ul>
        <li>Your entries are yours. When you sign in, they sync to your PaiPai account so you can use them on your phone and on the web.</li>
        <li>Bank SMS are read on your device. The message text is never uploaded.</li>
        <li>No ads. We don’t sell your data or share it for marketing. No third-party analytics or trackers.</li>
        <li>Delete your account in the app and everything synced to it is deleted.</li>
      </ul></div>

      <h2>What PaiPai collects</h2>
      <h3>When you sign in with Google</h3>
      <p>Your name, email address, profile photo link and Google account ID, plus the sign-in tokens Google issues, which we store encrypted. We use them to create your account, sign you in and show who is signed in. PaiPai never gets your Google password, and it can’t see your Gmail, contacts or files.</p>
      <h3>What you keep in PaiPai</h3>
      <p>The entries, categories, budgets, savings plan, habits, tasks and settings you create, and the funds and other assets you add to Portfolio (scheme, units, amount invested, and values you enter). If you import a CDSL Consolidated Account Statement (CAS), the holdings in it also sync: each security’s ISIN and name, quantity, price, value and amount invested, the statement date, and each account as its broker’s name with the last 4 digits of the account or folio number. The PDF itself is read on your device and never uploaded; your name, PAN, address and full account numbers in it are not kept. Entries can include amounts, dates, descriptions, notes, tags, account names, who you paid (including their UPI ID) and the names of people you split costs with. They are stored on your device and, while you’re signed in, synced to your account.</p>
      <h3>Bank SMS</h3>
      <p>When you share or paste a bank SMS into PaiPai, it reads the message on your device to draft an entry. The message text stays on your device. What syncs is the entry you keep, the sender’s name (for example “From SMS · AD-BANK”), the masked account or card number the bank shows (like XX1234) with the account name you gave it, and the IDs or one-way fingerprints of messages already handled, so they aren’t added twice.</p>
      <p>If you turn on the evening reminder in the Android app, the phone keeps a short summary for it (the date of your latest entry, how many entries need a check, and repeating payments due soon) and shows the notification itself. The summary never leaves your phone.</p>
      <h3>Community suggestions</h3>
      <p>If you turn on <b>Help others categorise payments</b>, then for each UPI ID you’ve paid, PaiPai stores a scrambled code made from the UPI ID with a secret key (so the ID itself isn’t stored), together with the category and tags of your latest expense to it. Never amounts, dates, names or notes. It is linked to your account so it can be removed when you turn the setting off or delete your account. Others see a suggestion only when at least 5 people agree on it, and never who contributed.</p>
      <p>When PaiPai meets a UPI ID you haven’t categorised, the app sends that UPI ID to our server to ask for a suggestion. This happens whether or not you share. The server uses it only for that lookup and doesn’t store it.</p>
      <h3>Fund prices</h3>
      <p>To value your mutual funds, the app asks our server for the day’s prices of the scheme codes you hold, or for funds matching a name you search. When you import a CAS, it also sends the ISINs of the funds in it, without amounts, so the server can match them to AMFI’s schemes. The prices come from AMFI’s public NAV file. PaiPai doesn’t store these requests.</p>
      <h3>Technical data</h3>
      <p>When you sign in, we store your session with your IP address and the type of browser or app (user agent), to keep you signed in and protect your account. To prevent abuse, we keep short-lived request counters linked to your IP address. Our hosting provider keeps basic request logs, such as IP address, time and the page requested, for a short time.</p>
      <h3>What we don’t collect</h3>
      <p>No contacts, location, photos or call logs. No advertising IDs. No analytics or crash-reporting tools.</p>

      <h2>How we use it</h2>
      <p>Only to run PaiPai: to sign you in, sync your data between your devices, show suggestions, keep the service secure, and reply when you write to us. We don’t use your data for advertising, don’t sell it, and share it only with the service providers below.</p>

      <h2>Where it’s stored</h2>
      <ul>
        <li><b>Neon</b> runs our database, in Singapore (Amazon Web Services).</li>
        <li><b>Vercel</b> hosts the web app and our server. Requests are processed in Singapore.</li>
        <li><b>Google</b> handles Sign in with Google.</li>
      </ul>
      <p>Data is encrypted in transit (HTTPS) and at rest by these providers. On Android, your sign-in token is encrypted with the Android Keystore. In a browser, your entries are also kept in that browser’s storage on that device.</p>

      <h2>Keeping and deleting your data</h2>
      <ul>
        <li>Synced data stays in your account until you delete it or the account.</li>
        <li><b>Delete your account:</b> in the app or on the web at <a href={APP}>paipai-web.vercel.app</a>, open Account &amp; sync and choose Delete account. This immediately deletes your account, sessions, synced data and community contributions. Copies in provider backups remain until the configured backup retention period expires.</li>
        <li><b>Can’t sign in?</b> See <a href="/delete-account">account deletion instructions</a> or email <Mail/> from the address you signed in with, and we’ll delete your account for you.</li>
        <li>Turning off <b>Help others categorise payments</b> deletes your contributions right away.</li>
        <li>Signing out keeps entries on that device. Uninstalling the app or clearing the browser’s site data removes them from the device.</li>
      </ul>

      <h2>Your choices and rights</h2>
      <p>You can see, correct and export your data in the app (Backup &amp; export downloads CSV or JSON), and delete it as above. For any question or complaint about your data, write to <Mail/>. We reply within 30 days.</p>

      <h2>Children</h2>
      <p>PaiPai is meant for adults. Please don’t use it if you are under 18.</p>

      <h2>Changes</h2>
      <p>If this policy changes, we’ll update this page and the date at the top. For important changes, we’ll also tell you in the app.</p>
    </main>
    <Footer/>
  </>;
}
