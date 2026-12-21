CREATE TABLE "order_payments" (
	"id" serial PRIMARY KEY,
	"order_id" integer NOT NULL,
	"kind" text NOT NULL,
	"amount_sen" integer NOT NULL,
	"proof_url" text NOT NULL,
	"status" text DEFAULT 'pending_review' NOT NULL,
	"rejection_reason" text,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "order_payments_order_id_idx" ON "order_payments" ("order_id");--> statement-breakpoint
CREATE INDEX "order_payments_order_status_idx" ON "order_payments" ("order_id","status");--> statement-breakpoint
ALTER TABLE "order_payments" ADD CONSTRAINT "order_payments_order_id_orders_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE;