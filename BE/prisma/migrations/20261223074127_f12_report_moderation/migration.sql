-- CreateEnum
CREATE TYPE "ModerationAction" AS ENUM ('NONE', 'REMOVE_CONTENT', 'BAN_USER', 'CLOSE_SPACE');

-- AlterTable
ALTER TABLE "reports" ADD COLUMN     "action" "ModerationAction";

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_handled_by_id_fkey" FOREIGN KEY ("handled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
