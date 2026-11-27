CREATE TYPE "public"."send_channel" AS ENUM('reply', 'dm');--> statement-breakpoint
ALTER TABLE "drafts" ADD COLUMN "sent_via" "send_channel";