import { z } from 'zod';
import { createAuth } from './auth';
import { postgresDb } from './db';
import { createServer } from './server';

const envSchema=z.object({DATABASE_URL:z.string().min(1),BETTER_AUTH_SECRET:z.string().min(32),BETTER_AUTH_URL:z.url(),
  GOOGLE_CLIENT_ID:z.string().min(1),GOOGLE_CLIENT_SECRET:z.string().min(1)});
let instance:ReturnType<typeof createServer>|undefined;

/** Built on the first request, so `next build` needs no secrets. A missing setting fails here, by name. */
export function server(){
  if(instance)return instance;
  const env=envSchema.parse(process.env),db=postgresDb(env.DATABASE_URL);
  return instance=createServer({db,secret:env.BETTER_AUTH_SECRET,auth:createAuth({db,baseURL:env.BETTER_AUTH_URL,secret:env.BETTER_AUTH_SECRET,
    google:{clientId:env.GOOGLE_CLIENT_ID,clientSecret:env.GOOGLE_CLIENT_SECRET}})});
}
