import { server } from '@/server/runtime';

// Better Auth: Google sign-in, session, sign-out and account deletion, with CORS for the phone app.
const handle=(request:Request)=>server().auth(request);
export const GET=handle,POST=handle,OPTIONS=handle;
