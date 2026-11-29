-- Password reset invalidates previously issued JWTs issued before this
-- timestamp (see the jwt callback in src/auth.config.ts).
ALTER TABLE "User" ADD COLUMN "passwordChangedAt" TIMESTAMP(3);
