ALTER TABLE "order_items" ADD COLUMN "sale_type" text DEFAULT 'preorder' NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "sale_type" text DEFAULT 'preorder' NOT NULL;