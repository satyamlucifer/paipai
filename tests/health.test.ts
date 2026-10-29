import { expect, it } from 'vitest';
import { healthResponse } from '../src/server/health';
import { envSchema } from '../src/server/env';
it('never discloses database errors or credentials in public health responses',async()=>{
  const bad=await healthResponse(async()=>{throw new Error('postgres://user:password@host/private');});
  expect(bad.status).toBe(503);expect(await bad.json()).toEqual({service:'paipai',status:'unavailable'});
  const good=await healthResponse(async()=>{});expect(good.status).toBe(200);expect(good.headers.get('cache-control')).toBe('no-store');
});
it('validates an HTTPS production origin and postgres connection URL',()=>{
  const env={DATABASE_URL:'postgresql://user:pass@example.test/db',BETTER_AUTH_SECRET:'x'.repeat(32),BETTER_AUTH_URL:'https://paipai-web.vercel.app',GOOGLE_CLIENT_ID:'client',GOOGLE_CLIENT_SECRET:'secret'};
  expect(envSchema.safeParse(env).success).toBe(true);
  for(const url of ['https://example.test/app','https://example.test/','http://example.test'])expect(envSchema.safeParse({...env,BETTER_AUTH_URL:url}).success).toBe(false);
  expect(envSchema.safeParse({...env,BETTER_AUTH_URL:'http://localhost:3000'}).success).toBe(true);
});
