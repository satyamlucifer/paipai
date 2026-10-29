import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { bearer } from 'better-auth/plugins';
import type { DB } from './db';
import * as schema from './db/schema';

/** The phone app's WebView origin. It calls the API cross-origin, with a bearer token instead of cookies. */
export const APP_ORIGIN='https://appassets.androidplatform.net';
type Google={clientId:string;clientSecret:string;verifyIdToken?:(token:string,nonce?:string)=>Promise<boolean>};

/** Google is the only way in. The web uses Google's redirect flow; the phone sends the ID token from
 *  Android's account picker to /api/auth/sign-in/social. Either way, the first sign-in creates the account. */
export function createAuth({db,baseURL,secret,google}:{db:DB;baseURL:string;secret:string;google:Google}){
  return betterAuth({
    baseURL,secret,telemetry:{enabled:false},
    database:drizzleAdapter(db,{provider:'pg',schema}),
    trustedOrigins:[APP_ORIGIN],
    socialProviders:{google:{...google,prompt:'select_account'}},
    plugins:[bearer({requireSignature:true})], // the phone keeps the signed token from the set-auth-token header
    user:{deleteUser:{enabled:true}},
    account:{encryptOAuthTokens:true}, // Google's tokens are only needed at sign-in; keep them unreadable at rest
    session:{expiresIn:60*60*24*90,updateAge:60*60*24}, // 90 days, extended daily while the app is in use
    rateLimit:{storage:'database',window:60,max:60}, // Better Auth turns this on in production only
  });
}
export type Auth=ReturnType<typeof createAuth>;
