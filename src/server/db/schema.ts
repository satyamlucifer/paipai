import { bigint, boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';

// Better Auth's tables (better-auth 1.7 core schema plus database rate limits). Property names must match its fields.
export const user=pgTable('user',{
  id:text('id').primaryKey(),name:text('name').notNull(),email:text('email').notNull().unique(),
  emailVerified:boolean('email_verified').notNull().default(false),image:text('image'),
  createdAt:timestamp('created_at').notNull().defaultNow(),updatedAt:timestamp('updated_at').notNull().defaultNow(),
});
export const session=pgTable('session',{
  id:text('id').primaryKey(),expiresAt:timestamp('expires_at').notNull(),token:text('token').notNull().unique(),
  createdAt:timestamp('created_at').notNull().defaultNow(),updatedAt:timestamp('updated_at').notNull(),
  ipAddress:text('ip_address'),userAgent:text('user_agent'),userId:text('user_id').notNull().references(()=>user.id,{onDelete:'cascade'}),
},t=>[index('session_user_idx').on(t.userId)]);
export const account=pgTable('account',{
  id:text('id').primaryKey(),accountId:text('account_id').notNull(),providerId:text('provider_id').notNull(),
  userId:text('user_id').notNull().references(()=>user.id,{onDelete:'cascade'}),
  accessToken:text('access_token'),refreshToken:text('refresh_token'),idToken:text('id_token'),
  accessTokenExpiresAt:timestamp('access_token_expires_at'),refreshTokenExpiresAt:timestamp('refresh_token_expires_at'),
  scope:text('scope'),password:text('password'),createdAt:timestamp('created_at').notNull().defaultNow(),updatedAt:timestamp('updated_at').notNull(),
},t=>[index('account_user_idx').on(t.userId)]);
export const verification=pgTable('verification',{
  id:text('id').primaryKey(),identifier:text('identifier').notNull(),value:text('value').notNull(),expiresAt:timestamp('expires_at').notNull(),
  createdAt:timestamp('created_at').notNull().defaultNow(),updatedAt:timestamp('updated_at').notNull().defaultNow(),
});
export const rateLimit=pgTable('rate_limit',{
  id:text('id').primaryKey(),key:text('key').notNull().unique(),count:integer('count').notNull(),lastRequest:bigint('last_request',{mode:'number'}).notNull(),
});

// Sync. One row per transaction or settings document; `data` is the app's own JSON, validated before it is stored.
// `deleted` rows are tombstones without data. `seq` comes from the user's sync_state counter, so a device that
// has pulled up to N has seen every committed change up to N.
export const records=pgTable('records',{
  userId:text('user_id').notNull().references(()=>user.id,{onDelete:'cascade'}),kind:text('kind').notNull(),id:text('id').notNull(),
  data:jsonb('data'),updatedAt:bigint('updated_at',{mode:'number'}).notNull(),deleted:boolean('deleted').notNull().default(false),
  seq:bigint('seq',{mode:'number'}).notNull(),
},t=>[primaryKey({columns:[t.userId,t.kind,t.id]}),index('records_user_seq_idx').on(t.userId,t.seq)]);
export const syncState=pgTable('sync_state',{
  userId:text('user_id').primaryKey().references(()=>user.id,{onDelete:'cascade'}),seq:bigint('seq',{mode:'number'}).notNull().default(0),
  windowStart:bigint('window_start',{mode:'number'}).notNull().default(0),windowCount:integer('window_count').notNull().default(0),
});

// Community payee directory. One vote per user per UPI ID: the category and tags of their latest payment to it.
// The UPI ID is stored only as a keyed hash; no amount, date, name or note is kept here.
export const payeeVotes=pgTable('payee_votes',{
  payeeHash:text('payee_hash').notNull(),userId:text('user_id').notNull().references(()=>user.id,{onDelete:'cascade'}),
  category:text('category').notNull(),categoryGroup:text('category_group').notNull(),tags:jsonb('tags').$type<string[]>().notNull(),
  updatedAt:bigint('updated_at',{mode:'number'}).notNull(),
},t=>[primaryKey({columns:[t.payeeHash,t.userId]}),index('payee_votes_user_idx').on(t.userId)]);
/** Present while the user has opted in to sharing payee categories. Withdrawing deletes the row and every vote. */
export const communityConsent=pgTable('community_consent',{
  userId:text('user_id').primaryKey().references(()=>user.id,{onDelete:'cascade'}),grantedAt:bigint('granted_at',{mode:'number'}).notNull(),
});
