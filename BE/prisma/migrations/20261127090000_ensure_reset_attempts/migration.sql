-- Existing databases baselined from the pre-OTP schema lack this column.
ALTER TABLE "password_reset_tokens" ADD COLUMN IF NOT EXISTS "attempts" INTEGER NOT NULL DEFAULT 0;
