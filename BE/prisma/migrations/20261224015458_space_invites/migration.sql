-- CreateEnum
CREATE TYPE "SpaceJoinSource" AS ENUM ('OWNER', 'RECRUITMENT', 'INVITE', 'LINK');

-- CreateEnum
CREATE TYPE "SpaceInviteStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELED');

-- AlterTable
ALTER TABLE "space_members" ADD COLUMN     "joined_via" "SpaceJoinSource" NOT NULL DEFAULT 'RECRUITMENT';

-- CreateTable
CREATE TABLE "space_invites" (
    "id" TEXT NOT NULL,
    "space_id" TEXT NOT NULL,
    "inviter_id" TEXT NOT NULL,
    "invitee_id" TEXT NOT NULL,
    "status" "SpaceInviteStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" TIMESTAMP(3),

    CONSTRAINT "space_invites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "space_invite_links" (
    "id" TEXT NOT NULL,
    "space_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3),
    "max_uses" INTEGER,
    "uses" INTEGER NOT NULL DEFAULT 0,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "space_invite_links_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "space_invites_invitee_id_status_idx" ON "space_invites"("invitee_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "space_invites_space_id_invitee_id_key" ON "space_invites"("space_id", "invitee_id");

-- CreateIndex
CREATE UNIQUE INDEX "space_invite_links_code_key" ON "space_invite_links"("code");

-- CreateIndex
CREATE INDEX "space_invite_links_space_id_idx" ON "space_invite_links"("space_id");

-- AddForeignKey
ALTER TABLE "space_invites" ADD CONSTRAINT "space_invites_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "spaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "space_invites" ADD CONSTRAINT "space_invites_inviter_id_fkey" FOREIGN KEY ("inviter_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "space_invites" ADD CONSTRAINT "space_invites_invitee_id_fkey" FOREIGN KEY ("invitee_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "space_invite_links" ADD CONSTRAINT "space_invite_links_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "spaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "space_invite_links" ADD CONSTRAINT "space_invite_links_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
