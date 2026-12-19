CREATE TABLE "claim_callback_outbox" (
	"claim_event_id" text PRIMARY KEY,
	"license_code" text NOT NULL,
	"claimed_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_status_code" integer,
	"last_error" text,
	"last_attempt_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_license_deliveries" (
	"delivery_id" text PRIMARY KEY,
	"event_type" text NOT NULL,
	"product_slug" text,
	"order_number" text,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_licenses" (
	"id" serial PRIMARY KEY,
	"code" text NOT NULL UNIQUE,
	"product_slug" text NOT NULL,
	"order_number" text,
	"order_amount_minor" integer DEFAULT 0 NOT NULL,
	"order_payment_method" text DEFAULT 'unknown' NOT NULL,
	"status" text DEFAULT 'unclaimed' NOT NULL,
	"claim_event_id" text UNIQUE,
	"claimed_at" timestamp with time zone,
	"claimed_by_user_id" integer,
	"delivery_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "merchant_subscriptions" ALTER COLUMN "ends_at" DROP NOT NULL;--> statement-breakpoint
CREATE INDEX "claim_callback_outbox_status_next_attempt_idx" ON "claim_callback_outbox" ("status","next_attempt_at");--> statement-breakpoint
CREATE INDEX "product_licenses_status_idx" ON "product_licenses" ("status");--> statement-breakpoint
CREATE INDEX "product_licenses_claimed_by_user_id_idx" ON "product_licenses" ("claimed_by_user_id");--> statement-breakpoint
ALTER TABLE "claim_callback_outbox" ADD CONSTRAINT "claim_callback_outbox_license_code_product_licenses_code_fkey" FOREIGN KEY ("license_code") REFERENCES "product_licenses"("code") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "product_licenses" ADD CONSTRAINT "product_licenses_claimed_by_user_id_users_id_fkey" FOREIGN KEY ("claimed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "product_licenses" ADD CONSTRAINT "product_licenses_Hzvvb45VC91x_fkey" FOREIGN KEY ("delivery_id") REFERENCES "product_license_deliveries"("delivery_id") ON DELETE SET NULL;