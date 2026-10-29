CREATE TABLE "community_consent" (
	"user_id" text PRIMARY KEY NOT NULL,
	"granted_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payee_votes" (
	"payee_hash" text NOT NULL,
	"user_id" text NOT NULL,
	"category" text NOT NULL,
	"category_group" text NOT NULL,
	"tags" jsonb NOT NULL,
	"updated_at" bigint NOT NULL,
	CONSTRAINT "payee_votes_payee_hash_user_id_pk" PRIMARY KEY("payee_hash","user_id")
);
--> statement-breakpoint
ALTER TABLE "community_consent" ADD CONSTRAINT "community_consent_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payee_votes" ADD CONSTRAINT "payee_votes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payee_votes_user_idx" ON "payee_votes" USING btree ("user_id");