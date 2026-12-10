ALTER TABLE "StaffLoginAttempt" ADD COLUMN "sourceKey" TEXT;
CREATE INDEX "StaffLoginAttempt_email_sourceKey_createdAt_idx" ON "StaffLoginAttempt" (email, "sourceKey", "createdAt");
