import { attachDatabasePool } from '@vercel/functions';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { Pool } from 'pg';
import * as schema from './schema';

/** Any Drizzle Postgres database with PaiPai's schema: Neon in production, PGlite in tests. */
export type DB=PgDatabase<PgQueryResultHKT,typeof schema>;
/**
 * Neon's pooled URL (PgBouncer) through node-postgres, as Neon recommends on Vercel Fluid compute.
 * attachDatabasePool lets Vercel close idle connections before an instance suspends. Sync's transactions
 * still work: PgBouncer keeps one server connection for the length of a transaction.
 */
export function postgresDb(url:string):DB{
  // Neon's URLs say sslmode=require. Today pg treats that as verify-full; pin it so pg 9 keeps checking the certificate.
  const u=new URL(url);if(['prefer','require','verify-ca'].includes(u.searchParams.get('sslmode')||''))u.searchParams.set('sslmode','verify-full');
  const pool=new Pool({connectionString:u.toString(),max:5,idleTimeoutMillis:5000,connectionTimeoutMillis:8000,statement_timeout:8000,query_timeout:10000});
  attachDatabasePool(pool);
  return drizzle({client:pool,schema}) as unknown as DB;
}
