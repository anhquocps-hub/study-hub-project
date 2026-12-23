-- AlterTable
ALTER TABLE "comments" ADD COLUMN     "pinned_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "comments_post_id_pinned_at_idx" ON "comments"("post_id", "pinned_at");
