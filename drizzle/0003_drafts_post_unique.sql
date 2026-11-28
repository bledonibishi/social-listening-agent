DROP INDEX "drafts_post_id_idx";--> statement-breakpoint
ALTER TABLE "drafts" ADD CONSTRAINT "drafts_post_id_unique" UNIQUE("post_id");