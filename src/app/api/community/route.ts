import { server } from '@/server/runtime';

// Community payee directory: GET whether you share, POST {share} to opt in or out (src/server/community.ts).
const handle=(request:Request)=>server().community(request);
export const GET=handle,POST=handle,OPTIONS=handle;
