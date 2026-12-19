ALTER TABLE "order_items" ADD COLUMN "sale_type" text DEFAULT 'preorder' NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "ready_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "ready_jars" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "preorder_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "preorder_price_sen" integer;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "preorder_close" date;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "preorder_ready" date;