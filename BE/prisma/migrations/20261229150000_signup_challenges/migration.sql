-- F14b: đăng ký chờ nhập mã gửi tới email trường. Nhập đúng mã thì tài khoản mới được tạo.
CREATE TABLE "signup_challenges" (
    "id" TEXT NOT NULL,
    "signup_token_hash" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "student_id" TEXT,
    "code_hash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "sent_at" TIMESTAMP(3)[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "signup_challenges_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "signup_challenges_signup_token_hash_key" ON "signup_challenges"("signup_token_hash");
CREATE INDEX "signup_challenges_email_idx" ON "signup_challenges"("email");
CREATE INDEX "signup_challenges_created_at_idx" ON "signup_challenges"("created_at");
