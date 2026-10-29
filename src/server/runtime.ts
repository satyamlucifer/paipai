import { runtimeEnv } from './env';
import { createAuth } from './auth';
import { postgresDb } from './db';
import { createServer } from './server';

let instance:ReturnType<typeof createServer>|undefined;

/** Built on the first request, so `next build` needs no secrets. A missing setting fails here, by name. */
export function server(){
  if(instance)return instance;
  const env=runtimeEnv(),db=postgresDb(env.DATABASE_URL);
  return instance=createServer({db,secret:env.BETTER_AUTH_SECRET,auth:createAuth({db,baseURL:env.BETTER_AUTH_URL,secret:env.BETTER_AUTH_SECRET,
    google:{clientId:env.GOOGLE_CLIENT_ID,clientSecret:env.GOOGLE_CLIENT_SECRET}})});
}
