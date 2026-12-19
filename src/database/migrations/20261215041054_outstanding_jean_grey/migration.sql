ALTER TABLE "shops" ADD COLUMN "sale_type" text DEFAULT 'preorder' NOT NULL;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "preorder_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "preorder_close" date;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "preorder_ready" date;--> statement-breakpoint
UPDATE "shops" s SET
  "sale_type" = CASE
    WHEN EXISTS (SELECT 1 FROM "products" p WHERE p."shop_id" = s."id" AND p."sale_type" = 'preorder') THEN 'preorder'
    WHEN EXISTS (SELECT 1 FROM "products" p WHERE p."shop_id" = s."id" AND p."sale_type" = 'readystock') THEN 'readystock'
    ELSE 'preorder'
  END,
  "preorder_enabled" = CASE
    WHEN EXISTS (SELECT 1 FROM "products" p WHERE p."shop_id" = s."id" AND p."sale_type" = 'preorder')
      THEN COALESCE((SELECT bool_or(p."preorder_enabled") FROM "products" p WHERE p."shop_id" = s."id" AND p."sale_type" = 'preorder'), true)
    ELSE true
  END,
  "preorder_close" = (SELECT MAX(p."preorder_close") FROM "products" p WHERE p."shop_id" = s."id" AND p."sale_type" = 'preorder'),
  "preorder_ready" = (SELECT MAX(p."preorder_ready") FROM "products" p WHERE p."shop_id" = s."id" AND p."sale_type" = 'preorder');