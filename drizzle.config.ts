import { loadEnvConfig } from '@next/env';
import { defineConfig } from 'drizzle-kit';

// npm run db:generate after changing the schema; npm run db:migrate applies drizzle/ to the database in .env.local.
// Migrations use the direct URL: the pooled one (PgBouncer, transaction mode) cannot run session-level statements.
loadEnvConfig(process.cwd());
export default defineConfig({dialect:'postgresql',schema:'./src/server/db/schema.ts',out:'./drizzle',
  dbCredentials:{url:process.env.DATABASE_URL_UNPOOLED??process.env.DATABASE_URL??''}});
