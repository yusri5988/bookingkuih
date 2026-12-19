DROP TABLE "email_verification_tokens";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "email_verified_at";--> statement-breakpoint
ALTER TABLE "shops" DROP COLUMN "banner_url";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "preorder_enabled";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "preorder_close";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "preorder_ready";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "sale_type";