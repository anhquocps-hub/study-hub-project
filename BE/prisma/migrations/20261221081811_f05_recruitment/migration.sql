/*
  Warnings:

  - You are about to drop the column `level` on the `project_requirements` table. All the data in the column will be lost.
  - You are about to drop the column `subject` on the `study_group_details` table. All the data in the column will be lost.
  - Added the required column `subject_id` to the `study_group_details` table without a default value. This is not possible if the table is not empty.
  - Changed the type of `semester` on the `study_group_details` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- CreateEnum
CREATE TYPE "SkillLevel" AS ENUM ('BEGINNER', 'INTERMEDIATE', 'ADVANCED');

-- CreateEnum
CREATE TYPE "Semester" AS ENUM ('HK1', 'HK2', 'HE');

-- DropIndex
DROP INDEX "study_group_details_subject_academic_year_semester_idx";

-- AlterTable
ALTER TABLE "project_requirements" DROP COLUMN "level",
ADD COLUMN     "levels" "SkillLevel"[] DEFAULT ARRAY[]::"SkillLevel"[];

-- AlterTable
ALTER TABLE "study_group_details" DROP COLUMN "subject",
ADD COLUMN     "class_based" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "subject_id" TEXT NOT NULL,
DROP COLUMN "semester",
ADD COLUMN     "semester" "Semester" NOT NULL;

-- CreateTable
CREATE TABLE "project_seekings" (
    "post_id" TEXT NOT NULL,
    "skills" JSONB NOT NULL DEFAULT '[]',
    "desired_role" TEXT NOT NULL,
    "available_time" TEXT,

    CONSTRAINT "project_seekings_pkey" PRIMARY KEY ("post_id")
);

-- CreateIndex
CREATE INDEX "study_group_details_subject_id_academic_year_semester_idx" ON "study_group_details"("subject_id", "academic_year", "semester");

-- AddForeignKey
ALTER TABLE "recruitments" ADD CONSTRAINT "recruitments_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_group_details" ADD CONSTRAINT "study_group_details_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_seekings" ADD CONSTRAINT "project_seekings_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
