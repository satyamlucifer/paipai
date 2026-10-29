import { server } from '@/server/runtime';

// Community suggestions for the UPI IDs on screen (src/server/community.ts).
const handle=(request:Request)=>server().lookup(request);
export const POST=handle,OPTIONS=handle;
