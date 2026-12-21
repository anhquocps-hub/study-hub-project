-- CreateTable
CREATE TABLE "subjects" (
    "id" TEXT NOT NULL,
    "university_id" TEXT NOT NULL,
    "code" TEXT,
    "name" TEXT NOT NULL,
    "name_key" TEXT NOT NULL,
    "credits" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "major_subjects" (
    "major_id" TEXT NOT NULL,
    "subject_id" TEXT NOT NULL,

    CONSTRAINT "major_subjects_pkey" PRIMARY KEY ("major_id","subject_id")
);

-- CreateTable
CREATE TABLE "user_subjects" (
    "user_id" TEXT NOT NULL,
    "subject_id" TEXT NOT NULL,

    CONSTRAINT "user_subjects_pkey" PRIMARY KEY ("user_id","subject_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "subjects_university_id_name_key_key" ON "subjects"("university_id", "name_key");

-- CreateIndex
CREATE INDEX "major_subjects_subject_id_idx" ON "major_subjects"("subject_id");

-- CreateIndex
CREATE INDEX "user_subjects_subject_id_idx" ON "user_subjects"("subject_id");

-- AddForeignKey
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "major_subjects" ADD CONSTRAINT "major_subjects_major_id_fkey" FOREIGN KEY ("major_id") REFERENCES "majors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "major_subjects" ADD CONSTRAINT "major_subjects_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_subjects" ADD CONSTRAINT "user_subjects_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_subjects" ADD CONSTRAINT "user_subjects_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
