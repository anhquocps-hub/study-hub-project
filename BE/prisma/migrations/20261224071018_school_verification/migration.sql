-- AlterTable
ALTER TABLE "universities" ADD COLUMN     "email_domains" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "school_verifications" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "university_id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "verified_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "school_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_email_challenges" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "university_id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_email_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "school_verifications_user_id_key" ON "school_verifications"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_verifications_email_key" ON "school_verifications"("email");

-- CreateIndex
CREATE INDEX "school_verifications_university_id_idx" ON "school_verifications"("university_id");

-- CreateIndex
CREATE INDEX "school_email_challenges_user_id_created_at_idx" ON "school_email_challenges"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "school_verifications" ADD CONSTRAINT "school_verifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_verifications" ADD CONSTRAINT "school_verifications_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_email_challenges" ADD CONSTRAINT "school_email_challenges_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
