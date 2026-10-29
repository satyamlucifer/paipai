import { server } from '@/server/runtime';

// Phone and web sync: push local changes, pull newer ones (src/server/sync.ts).
const handle=(request:Request)=>server().sync(request);
export const POST=handle,OPTIONS=handle;
