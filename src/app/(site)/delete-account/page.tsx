import type { Metadata } from 'next';
import { APP, EMAIL, Footer, Header } from '../chrome';

export const metadata:Metadata={title:'Delete your account',description:'How to request deletion of your PaiPai account and synced data.'};
export default function DeleteAccount(){
  return <><Header/><main className="wrap doc"><h1>Delete your PaiPai account</h1>
    <p>You can delete your account in PaiPai, or request deletion here without reinstalling the Android app.</p>
    <h2>Delete it yourself</h2><ol><li><a href={APP}>Open the web app</a> and sign in with the Google account you used for PaiPai.</li><li>Open <b>Account &amp; sync</b> from Settings on desktop, or More on mobile.</li><li>Choose <b>Delete account</b> and confirm. If asked, sign out and sign back in first.</li></ol>
    <h2>Can’t sign in?</h2><p>Email <a href={`mailto:${EMAIL}?subject=PaiPai%20account%20deletion%20request`}>{EMAIL}</a> from the Google email address linked to your PaiPai account, with the subject “PaiPai account deletion request”. We may ask you to verify ownership before deleting anything. Never send your password, bank details or OTP.</p>
    <h2>What gets deleted</h2><p>Your account, sessions, synced entries and settings, and your community contributions are removed from the active database. Copies in provider backups remain until the configured retention period expires.</p>
    <p>Local entries and exported recovery files remain on your own devices. Clear PaiPai’s app data or the browser’s site data, and delete any exported files if you want to remove those too. Export anything you need before deleting your account.</p>
    <p><a href="/privacy">Read the full privacy policy</a>.</p></main><Footer/></>;
}
