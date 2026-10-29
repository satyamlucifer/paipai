import { z } from 'zod';

export const envSchema=z.object({
  DATABASE_URL:z.url().refine(v=>['postgres:','postgresql:'].includes(new URL(v).protocol)),
  BETTER_AUTH_SECRET:z.string().min(32),
  BETTER_AUTH_URL:z.url().refine(v=>{const u=new URL(v);return u.origin===v&&(u.protocol==='https:'||u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname));}),
  GOOGLE_CLIENT_ID:z.string().min(1),GOOGLE_CLIENT_SECRET:z.string().min(1),
});
export function runtimeEnv(){
  const parsed=envSchema.safeParse(process.env);
  if(!parsed.success)throw new Error(`Backend configuration missing or invalid: ${[...new Set(parsed.error.issues.map(i=>i.path[0]))].join(', ')}`);
  return parsed.data;
}
