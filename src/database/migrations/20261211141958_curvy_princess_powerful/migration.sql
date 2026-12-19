CREATE TABLE "campaign_products" (
	"id" serial PRIMARY KEY,
	"campaign_id" integer NOT NULL,
	"product_id" integer NOT NULL,
	"price_sen" integer,
	"capacity_jars" integer,
	"prepared_jars" integer DEFAULT 0 NOT NULL,
	"is_available" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campaigns" (
	"id" serial PRIMARY KEY,
	"shop_id" integer NOT NULL,
	"name" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "merchant_subscriptions" (
	"id" serial PRIMARY KEY,
	"shop_id" integer NOT NULL UNIQUE,
	"plan_id" integer,
	"status" text DEFAULT 'trial' NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "order_items" (
	"id" serial PRIMARY KEY,
	"order_id" integer NOT NULL,
	"product_id" integer,
	"campaign_product_id" integer,
	"product_name" text NOT NULL,
	"variant_name" text,
	"pieces_per_jar" integer NOT NULL,
	"unit_price_sen" integer NOT NULL,
	"quantity" integer NOT NULL,
	"line_total_sen" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" serial PRIMARY KEY,
	"shop_id" integer NOT NULL,
	"campaign_id" integer,
	"order_number" text NOT NULL UNIQUE,
	"tracking_token_hash" text NOT NULL UNIQUE,
	"customer_name" text NOT NULL,
	"customer_phone" text NOT NULL,
	"customer_email" text,
	"fulfillment_method" text NOT NULL,
	"delivery_address" text,
	"pickup_date" date,
	"pickup_slot" text,
	"delivery_fee_sen" integer DEFAULT 0 NOT NULL,
	"subtotal_sen" integer NOT NULL,
	"total_sen" integer NOT NULL,
	"amount_paid_sen" integer DEFAULT 0 NOT NULL,
	"payment_method" text NOT NULL,
	"payment_status" text DEFAULT 'unpaid' NOT NULL,
	"order_status" text DEFAULT 'received' NOT NULL,
	"source" text DEFAULT 'online' NOT NULL,
	"payment_proof_url" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" serial PRIMARY KEY,
	"shop_id" integer NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"category" text,
	"image_url" text,
	"price_sen" integer NOT NULL,
	"promo_price_sen" integer,
	"pieces_per_jar" integer NOT NULL,
	"max_order_qty" integer,
	"is_available" boolean DEFAULT true NOT NULL,
	"variants" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shops" (
	"id" serial PRIMARY KEY,
	"owner_user_id" integer NOT NULL UNIQUE,
	"name" text NOT NULL,
	"slug" text NOT NULL UNIQUE,
	"logo_url" text,
	"banner_url" text,
	"whatsapp_phone" text,
	"address" text,
	"bank_info" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"is_order_open" boolean DEFAULT true NOT NULL,
	"order_close_at" timestamp with time zone,
	"delivery_fee_sen" integer DEFAULT 0 NOT NULL,
	"payment_methods" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subscription_plans" (
	"id" serial PRIMARY KEY,
	"name" text NOT NULL,
	"description" text,
	"price_sen" integer NOT NULL,
	"duration_days" integer NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'merchant';--> statement-breakpoint
CREATE UNIQUE INDEX "campaign_products_campaign_product_unique" ON "campaign_products" ("campaign_id","product_id");--> statement-breakpoint
CREATE INDEX "campaign_products_campaign_id_idx" ON "campaign_products" ("campaign_id");--> statement-breakpoint
CREATE INDEX "campaign_products_product_id_idx" ON "campaign_products" ("product_id");--> statement-breakpoint
CREATE INDEX "campaigns_shop_id_idx" ON "campaigns" ("shop_id");--> statement-breakpoint
CREATE INDEX "merchant_subscriptions_shop_id_idx" ON "merchant_subscriptions" ("shop_id");--> statement-breakpoint
CREATE INDEX "order_items_order_id_idx" ON "order_items" ("order_id");--> statement-breakpoint
CREATE INDEX "order_items_product_id_idx" ON "order_items" ("product_id");--> statement-breakpoint
CREATE INDEX "order_items_campaign_product_idx" ON "order_items" ("campaign_product_id");--> statement-breakpoint
CREATE INDEX "orders_shop_created_idx" ON "orders" ("shop_id","created_at");--> statement-breakpoint
CREATE INDEX "orders_shop_phone_idx" ON "orders" ("shop_id","customer_phone");--> statement-breakpoint
CREATE INDEX "orders_campaign_id_idx" ON "orders" ("campaign_id");--> statement-breakpoint
CREATE INDEX "products_shop_id_idx" ON "products" ("shop_id");--> statement-breakpoint
CREATE INDEX "shops_owner_user_id_idx" ON "shops" ("owner_user_id");--> statement-breakpoint
ALTER TABLE "campaign_products" ADD CONSTRAINT "campaign_products_campaign_id_campaigns_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "campaign_products" ADD CONSTRAINT "campaign_products_product_id_products_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_shop_id_shops_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "merchant_subscriptions" ADD CONSTRAINT "merchant_subscriptions_shop_id_shops_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "merchant_subscriptions" ADD CONSTRAINT "merchant_subscriptions_plan_id_subscription_plans_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "subscription_plans"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_orders_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_id_products_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_campaign_product_id_campaign_products_id_fkey" FOREIGN KEY ("campaign_product_id") REFERENCES "campaign_products"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_shop_id_shops_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_campaign_id_campaigns_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_shop_id_shops_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "shops" ADD CONSTRAINT "shops_owner_user_id_users_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE CASCADE;