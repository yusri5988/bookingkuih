ALTER TABLE "products" ADD COLUMN "capacity_jars" integer;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "prepared_jars" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Preserve aggregate production progress and capacity when several campaigns used the same product.
UPDATE "products" AS p
SET "prepared_jars" = cp.prepared,
    "capacity_jars" = cp.capacity
FROM (
  SELECT "product_id", SUM("prepared_jars")::integer AS prepared,
         CASE WHEN COUNT("capacity_jars") = COUNT(*) THEN SUM("capacity_jars")::integer ELSE NULL END AS capacity
  FROM "campaign_products"
  GROUP BY "product_id"
) AS cp
WHERE p.id = cp.product_id;--> statement-breakpoint
ALTER TABLE "campaign_products" DROP CONSTRAINT "campaign_products_campaign_id_campaigns_id_fkey";--> statement-breakpoint
ALTER TABLE "order_items" DROP CONSTRAINT "order_items_campaign_product_id_campaign_products_id_fkey";--> statement-breakpoint
ALTER TABLE "orders" DROP CONSTRAINT "orders_campaign_id_campaigns_id_fkey";--> statement-breakpoint
DROP TABLE "campaign_products";--> statement-breakpoint
DROP TABLE "campaigns";--> statement-breakpoint
DROP INDEX "order_items_campaign_product_idx";--> statement-breakpoint
DROP INDEX "orders_campaign_id_idx";--> statement-breakpoint
ALTER TABLE "order_items" DROP COLUMN "campaign_product_id";--> statement-breakpoint
ALTER TABLE "orders" DROP COLUMN "campaign_id";
